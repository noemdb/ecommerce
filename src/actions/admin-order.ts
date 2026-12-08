"use server";

import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { auth } from "@/auth";
import { revalidatePath } from "next/cache";
import { autoEnrollCustomerToCourses } from "@/lib/lms/enrollment";
import { sendEnrollmentEmail } from "@/lib/lms/emails";
import {
  sendOrderConfirmedEmail,
  sendOrderRejectedEmail,
} from "@/lib/email/index";
import {
  canTransitionOrder,
  shouldRestockOnTransition,
} from "@/lib/orders/order-state-machine";
import type { ActionResult } from "@/types/actions";
import type { OrderStatus } from "@prisma/client";

const VALID_STATUSES: OrderStatus[] = [
  "PENDIENTE",
  "VERIFICANDO",
  "CONFIRMADA",
  "EN_PROCESO",
  "COMPLETADA",
  "CANCELADA",
  "RECHAZADA",
];

export async function updateOrderStatusAction(
  orderId: string,
  status: OrderStatus,
  note?: string
): Promise<ActionResult> {
  await requirePermission("orders:write");
  const session = await auth();

  if (!VALID_STATUSES.includes(status)) {
    return { success: false, error: "Estado inválido" };
  }

  try {
    const updatedOrder = await prisma.$transaction(async (tx) => {
      const current = await tx.order.findUnique({
        where: { id: orderId },
        include: {
          items: {
            include: {
              product: { select: { id: true, type: true, stock: true } },
            },
          },
        },
      });

      if (!current) {
        throw new Error("Orden no encontrada");
      }

      if (!canTransitionOrder(current.status, status)) {
        throw new Error(
          `Transición de estado no permitida: ${current.status} → ${status}`
        );
      }

      const updated = await tx.order.update({
        where: { id: orderId },
        data: {
          status,
          confirmedById:
            status === "CONFIRMADA" ? (session?.user?.id ?? undefined) : undefined,
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId,
          status,
          note: note || undefined,
          changedAt: new Date(),
        },
      });

      // Reposición automática de stock + kardex ENTRADA en cancelación o rechazo
      if (shouldRestockOnTransition(current.status, status)) {
        const restockReason =
          status === "CANCELADA"
            ? "Reposición por orden cancelada"
            : "Reposición por orden rechazada";

        for (const item of current.items) {
          if (item.product.type !== "PRODUCT") continue;

          const latestProduct = await tx.product.findUnique({
            where: { id: item.productId },
            select: { stock: true },
          });
          if (!latestProduct) continue;

          const stockBefore = latestProduct.stock;
          const stockAfter = stockBefore + item.quantity;

          await tx.product.update({
            where: { id: item.productId },
            data: { stock: { increment: item.quantity } },
          });

          if (item.variantId) {
            await tx.productVariant.update({
              where: { id: item.variantId },
              data: { stock: { increment: item.quantity } },
            });
          }

          await tx.inventoryMovement.create({
            data: {
              productId: item.productId,
              type: "ENTRADA",
              quantity: item.quantity,
              stockBefore,
              stockAfter,
              reason: restockReason,
              reference: current.orderNumber,
            },
          });
        }
      }

      return updated;
    });

    // Notificaciones de orden (no bloqueantes)
    if (status === "CONFIRMADA") {
      try {
        await sendOrderConfirmedEmail({
          orderId: updatedOrder.id,
          customerEmail: updatedOrder.customerEmail,
          customerName: updatedOrder.customerName,
        });
      } catch (err) {
        console.error("[updateOrderStatus] fallo email confirmación:", err);
      }
    } else if (status === "RECHAZADA") {
      try {
        await sendOrderRejectedEmail({
          orderId: updatedOrder.id,
          customerEmail: updatedOrder.customerEmail,
          customerName: updatedOrder.customerName,
          reason: note,
        });
      } catch (err) {
        console.error("[updateOrderStatus] fallo email rechazo:", err);
      }
    }

    // Matrícula automática LMS + email de bienvenida solo para nuevas matrículas
    if (status === "CONFIRMADA" || status === "COMPLETADA") {
      try {
        const enrollResult = await autoEnrollCustomerToCourses(orderId);
        for (const course of enrollResult.enrolledCourses) {
          try {
            await sendEnrollmentEmail(enrollResult.customerEmail, course.title, {
              customerName: enrollResult.customerName,
              courseSlug: course.slug,
            });
          } catch (mailErr) {
            console.error(
              "[updateOrderStatus] fallo email matrícula LMS:",
              mailErr
            );
          }
        }
      } catch (err) {
        console.error("[updateOrderStatus] fallo en matrícula automática:", err);
      }
    }

    revalidatePath(`/admin/ordenes/${orderId}`);
    revalidatePath("/admin/ordenes");
    revalidatePath("/admin/inventario");
    revalidatePath("/admin/productos");

    return { success: true, message: `Estado actualizado a: ${status}` };
  } catch (error) {
    console.error("[UPDATE_ORDER_STATUS_ERROR]", error);
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Error al actualizar el estado",
    };
  }
}
