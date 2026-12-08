import { describe, it, expect, vi, beforeEach } from "vitest";

const checkRateLimitMock = vi.fn();
const sendOrderPendingEmailMock = vi.fn();
const revalidatePathMock = vi.fn();

const txMock = {
  product: {
    findMany: vi.fn(),
    updateMany: vi.fn(),
  },
  productVariant: {
    findMany: vi.fn(),
    updateMany: vi.fn(),
  },
  inventoryMovement: {
    create: vi.fn(),
  },
  customer: {
    upsert: vi.fn(),
  },
  order: {
    create: vi.fn(),
  },
};

vi.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: vi.fn(async (cb: (tx: typeof txMock) => Promise<unknown>) =>
      cb(txMock)
    ),
  },
}));

vi.mock("@/lib/security/rate-limit", () => ({
  getClientIp: vi.fn().mockResolvedValue("127.0.0.1"),
  checkRateLimit: (...args: unknown[]) => checkRateLimitMock(...args),
}));

vi.mock("@/lib/email/index", () => ({
  sendOrderPendingEmail: (...args: unknown[]) =>
    sendOrderPendingEmailMock(...args),
}));

vi.mock("next/cache", () => ({
  revalidatePath: (...args: unknown[]) => revalidatePathMock(...args),
}));

const validInput = {
  name: "Ana Pérez",
  email: "ana@example.com",
  phone: "+58 412-123-4567",
  bankName: "Banesco",
  paymentReference: "REF987654",
  receiptUrl: "https://utfs.io/f/test-receipt.png",
};

describe("createOrderAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    checkRateLimitMock.mockResolvedValue({ allowed: true });
    txMock.customer.upsert.mockResolvedValue({ id: "cust_1" });
    txMock.order.create.mockImplementation(
      async ({ data }: { data: { total: number } }) => ({
        id: "ord_1",
        total: data.total,
      })
    );
  });

  it("recalculates prices from DB (promoPrice & regular price), consolidates duplicates, and writes SALIDA kardex", async () => {
    txMock.product.findMany.mockResolvedValueOnce([
      {
        id: "prod_1",
        name: "Taza Premium",
        sku: "TAZ-01",
        price: 50,
        promoPrice: 35,
        stock: 10,
        type: "PRODUCT",
      },
      {
        id: "prod_srv",
        name: "Curso Barismo",
        sku: "CUR-01",
        price: 100,
        promoPrice: null,
        stock: 0,
        type: "SERVICE",
      },
    ]);
    txMock.product.updateMany.mockResolvedValue({ count: 1 });

    const { createOrderAction } = await import("@/actions/checkout");

    // Cliente intenta manipular precios a 0.01 y envía prod_1 duplicado
    const result = await createOrderAction(validInput, [
      { productId: "prod_1", variantId: null, quantity: 1, price: 0.01 },
      { productId: "prod_1", variantId: null, quantity: 2, price: 0.01 },
      { productId: "prod_srv", variantId: null, quantity: 1, price: 0.01 },
    ]);

    expect(result.success).toBe(true);
    expect(result.data).toEqual({ orderId: "ord_1" });

    // Total real: (3 * 35 promoPrice) + (1 * 100) = 205
    const createdOrderCall = txMock.order.create.mock.calls[0][0];
    expect(createdOrderCall.data.total).toBe(205);
    expect(createdOrderCall.data.subtotal).toBe(205);

    // Solo el producto físico descuenta stock y genera kardex SALIDA
    expect(txMock.product.updateMany).toHaveBeenCalledTimes(1);
    expect(txMock.product.updateMany).toHaveBeenCalledWith({
      where: { id: "prod_1", stock: { gte: 3 } },
      data: { stock: { decrement: 3 } },
    });
    expect(txMock.inventoryMovement.create).toHaveBeenCalledTimes(1);
    expect(txMock.inventoryMovement.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          productId: "prod_1",
          type: "SALIDA",
          quantity: 3,
          stockBefore: 10,
          stockAfter: 7,
        }),
      })
    );
  });

  it("aborts cleanly when stock is insufficient", async () => {
    txMock.product.findMany.mockResolvedValueOnce([
      {
        id: "prod_1",
        name: "Taza Premium",
        sku: "TAZ-01",
        price: 50,
        promoPrice: null,
        stock: 1,
        type: "PRODUCT",
      },
    ]);
    txMock.product.updateMany.mockResolvedValueOnce({ count: 0 });

    const { createOrderAction } = await import("@/actions/checkout");
    const result = await createOrderAction(validInput, [
      { productId: "prod_1", quantity: 5 },
    ]);

    expect(result.success).toBe(false);
    expect(result.error).toContain("Stock insuficiente");
    expect(txMock.order.create).not.toHaveBeenCalled();
  });

  it("blocks request when rate limit is exceeded", async () => {
    checkRateLimitMock.mockResolvedValueOnce({ allowed: false });

    const { createOrderAction } = await import("@/actions/checkout");
    const result = await createOrderAction(validInput, [
      { productId: "prod_1", quantity: 1 },
    ]);

    expect(result.success).toBe(false);
    expect(txMock.product.findMany).not.toHaveBeenCalled();
  });
});
