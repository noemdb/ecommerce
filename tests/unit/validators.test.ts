import { describe, it, expect } from "vitest";
import { normalizePhone, phoneDigitsSchema } from "@/lib/validators/utils";
import { checkoutItemsSchema } from "@/lib/validators/checkout";

describe("phone normalization & validation", () => {
  it("strips all non-digit characters", () => {
    expect(normalizePhone("+58 (412) 123-4567")).toBe("584121234567");
    expect(normalizePhone("  0414.555.66.77 ")).toBe("04145556677");
  });

  it("accepts valid 7-15 digit phone numbers", () => {
    const res = phoneDigitsSchema.safeParse("+58 412-123-4567");
    expect(res.success).toBe(true);
    if (res.success) expect(res.data).toBe("584121234567");
  });

  it("rejects too-short phone strings that could abuse endsWith queries", () => {
    expect(phoneDigitsSchema.safeParse("1").success).toBe(false);
    expect(phoneDigitsSchema.safeParse("+58-123").success).toBe(false);
  });

  it("rejects phones longer than 15 digits", () => {
    expect(phoneDigitsSchema.safeParse("1234567890123456").success).toBe(false);
  });
});

describe("checkoutItemsSchema", () => {
  it("normalizes empty/undefined variantId strings to null and accepts valid items", () => {
    const res = checkoutItemsSchema.safeParse([
      { productId: "prod_1", variantId: "undefined", quantity: 2 },
      { productId: "prod_2", variantId: "var_1", quantity: "3" },
    ]);
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data[0].variantId).toBeNull();
      expect(res.data[1].variantId).toBe("var_1");
      expect(res.data[1].quantity).toBe(3);
    }
  });

  it("rejects empty arrays, zero/negative or non-integer quantities", () => {
    expect(checkoutItemsSchema.safeParse([]).success).toBe(false);
    expect(
      checkoutItemsSchema.safeParse([{ productId: "p1", quantity: 0 }]).success
    ).toBe(false);
    expect(
      checkoutItemsSchema.safeParse([{ productId: "p1", quantity: -2 }]).success
    ).toBe(false);
    expect(
      checkoutItemsSchema.safeParse([{ productId: "p1", quantity: 1.5 }])
        .success
    ).toBe(false);
  });
});
