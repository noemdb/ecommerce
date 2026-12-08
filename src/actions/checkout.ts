"use server";

import { prisma } from "@/lib/prisma";
import { checkoutItemsSchema, checkoutSchema } from "@/lib/validators/checkout";
import { revalidatePath } from "next/cache";
import { sendOrderPendingEmail } from "@/lib/email/index";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import type { ActionResult } from "@/types/actions";
import { nanoid } from "nanoid";

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

export async function createOrderAction(
  input: unknown,
  items: unknown
): Promise<ActionResult> {
  try {
    const ip = await getClientIp();
    const limit = await checkRateLimit("checkoutOrder", `ip:${ip}`);
    if (!limit.allowed) {
      return {
        success: false,
        error: "Has realizado demasiados pedidos en poco tiempo. Intenta nuevamente en unos minutos.",
      };
    }

    const parsed = checkoutSchema.safeParse(input);

    if (!parsed.success) {
      return {
        success: false,
        error: "Datos de formulario inválidos",
        fieldErrors: JSON.parse(
          JSON.stringify(parsed.error.flatten().fieldErrors)
        ),
      };
    }

    const parsedItems = checkoutItemsSchema.safeParse(items);

    if (!parsedItems.success) {
      return {
        success: false,
        error:
          parsedItems.error.issues[0]?.message ||
          "Los ítems del carrito no son válidos",
      };
    }

    // Consolidar ítems duplicados (mismo productId + variantId)
    const consolidatedMap = new Map<
      string,
      { productId: string; variantId: string | null; quantity: number }
    >();
    for (const item of parsedItems.data) {
      const key = `${item.productId}::${item.variantId ?? ""}`;
      const existing = consolidatedMap.get(key);
      if (existing) {
        existing.quantity += item.quantity;
      } else {
        consolidatedMap.set(key, {
          productId: item.productId,
          variantId: item.variantId,
          quantity: item.quantity,
        });
      }
    }
    const consolidatedItems = Array.from(consolidatedMap.values());

    const { name, email, phone, bankName, paymentReference, receiptUrl } =
      parsed.data;
    const orderNumber = `ORD-${Date.now()}-${nanoid(4).toUpperCase()}`;

    const productIds = Array.from(
      new Set(consolidatedItems.map((i) => i.productId))
    );
    const variantIds = Array.from(
      new Set(
        consolidatedItems
          .map((i) => i.variantId)
          .filter((v): v is string => Boolean(v))
      )
    );

    const order = await prisma.$transaction(async (tx) => {
      const [dbProducts, dbVariants] = await Promise.all([
        tx.product.findMany({
          where: { id: { in: productIds }, isActive: true },
          select: {
            id: true,
            name: true,
            sku: true,
            price: true,
            promoPrice: true,
            stock: true,
            type: true,
          },
        }),
        variantIds.length > 0
          ? tx.productVariant.findMany({
              where: { id: { in: variantIds } },
              select: {
                id: true,
                productId: true,
                name: true,
                value: true,
                sku: true,
                price: true,
                stock: true,
              },
            })
          : Promise.resolve([]),
      ]);

      const productMap = new Map(dbProducts.map((p) => [p.id, p]));
      const variantMap = new Map(dbVariants.map((v) => [v.id, v]));

      const resolvedItems: Array<{
        productId: string;
        variantId: string | null;
        name: string;
        sku: string;
        price: number;
        quantity: number;
      }> = [];

      let rawSubtotal = 0;

      for (const item of consolidatedItems) {
        const product = productMap.get(item.productId);
        if (!product) {
          throw new Error(
            "Uno de los productos del carrito ya no está disponible"
          );
        }

        let variant = null;
        if (item.variantId) {
          variant = variantMap.get(item.variantId) ?? null;
          if (!variant || variant.productId !== product.id) {
            throw new Error(
              `La variante seleccionada para "${product.name}" ya no es válida`
            );
          }
        }

        // Precio autoritativo desde base de datos
        const hasPromo =
          product.promoPrice != null &&
          product.promoPrice > 0 &&
          product.promoPrice < product.price;
        const unitPrice =
          variant && variant.price != null
            ? variant.price
            : hasPromo
              ? product.promoPrice!
              : product.price;

        // Descuento atómico de stock para productos físicos (evita stock negativo)
        if (product.type === "PRODUCT") {
          const updatedProduct = await tx.product.updateMany({
            where: { id: product.id, stock: { gte: item.quantity } },
            data: { stock: { decrement: item.quantity } },
          });
          if (updatedProduct.count === 0) {
            throw new Error(`Stock insuficiente para "${product.name}"`);
          }

          const stockBefore = product.stock;
          const stockAfter = stockBefore - item.quantity;
          product.stock = stockAfter;

          await tx.inventoryMovement.create({
            data: {
              productId: product.id,
              type: "SALIDA",
              quantity: item.quantity,
              stockBefore,
              stockAfter,
              reason: "Venta — Orden creada",
              reference: orderNumber,
            },
          });

          if (variant) {
            const updatedVariant = await tx.productVariant.updateMany({
              where: { id: variant.id, stock: { gte: item.quantity } },
              data: { stock: { decrement: item.quantity } },
            });
            if (updatedVariant.count === 0) {
              throw new Error(
                `Stock insuficiente para "${product.name}" (${variant.value})`
              );
            }
          }
        }

        rawSubtotal += unitPrice * item.quantity;

        resolvedItems.push({
          productId: product.id,
          variantId: variant ? variant.id : null,
          name: variant
            ? `${product.name} (${variant.name}: ${variant.value})`
            : product.name,
          sku: variant?.sku ?? product.sku,
          price: roundCurrency(unitPrice),
          quantity: item.quantity,
        });
      }

      const subtotal = roundCurrency(rawSubtotal);
      const total = subtotal;

      const customer = await tx.customer.upsert({
        where: { email },
        update: { name, phone },
        create: { name, email, phone, password: null, isEmailVerified: false },
      });

      return tx.order.create({
        data: {
          orderNumber,
          customerId: customer.id,
          customerName: name,
          customerEmail: email,
          customerPhone: phone,
          bankName,
          accountHolder: name,
          referenceNumber: paymentReference,
          transferAmount: total,
          transferDate: new Date(),
          voucherUrl: receiptUrl || null,
          subtotal,
          total,
          status: "PENDIENTE",
          items: {
            create: resolvedItems,
          },
          statusHistory: {
            create: { status: "PENDIENTE", note: "Orden creada por el cliente" },
          },
        },
      });
    });

    try {
      await sendOrderPendingEmail({
        orderId: order.id,
        customerEmail: email,
        customerName: name,
      });
    } catch (e: unknown) {
      console.error(
        "[CHECKOUT_ACTION] Email Error (non-fatal):",
        e instanceof Error ? e.message : e
      );
    }

    try {
      revalidatePath("/cuenta/pedidos");
      revalidatePath("/admin/ordenes");
    } catch {}

    return {
      success: true,
      data: { orderId: order.id },
    };
  } catch (error: unknown) {
    console.error("[CHECKOUT_ACTION_FATAL]:", error);
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Error inesperado al crear la orden",
    };
  }
}
