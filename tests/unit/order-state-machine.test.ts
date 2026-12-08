import { describe, it, expect } from "vitest";
import {
  canTransitionOrder,
  getAllowedNextStatuses,
  shouldRestockOnTransition,
} from "@/lib/orders/order-state-machine";

describe("order-state-machine", () => {
  it("allows valid forward transitions", () => {
    expect(canTransitionOrder("PENDIENTE", "VERIFICANDO")).toBe(true);
    expect(canTransitionOrder("PENDIENTE", "CONFIRMADA")).toBe(true);
    expect(canTransitionOrder("VERIFICANDO", "CONFIRMADA")).toBe(true);
    expect(canTransitionOrder("CONFIRMADA", "EN_PROCESO")).toBe(true);
    expect(canTransitionOrder("CONFIRMADA", "COMPLETADA")).toBe(true);
    expect(canTransitionOrder("EN_PROCESO", "COMPLETADA")).toBe(true);
  });

  it("blocks invalid backward or terminal transitions", () => {
    expect(canTransitionOrder("COMPLETADA", "PENDIENTE")).toBe(false);
    expect(canTransitionOrder("COMPLETADA", "CANCELADA")).toBe(false);
    expect(canTransitionOrder("CANCELADA", "CONFIRMADA")).toBe(false);
    expect(canTransitionOrder("RECHAZADA", "VERIFICANDO")).toBe(false);
    expect(canTransitionOrder("CONFIRMADA", "PENDIENTE")).toBe(false);
    expect(getAllowedNextStatuses("COMPLETADA")).toEqual([]);
    expect(getAllowedNextStatuses("CANCELADA")).toEqual([]);
    expect(getAllowedNextStatuses("RECHAZADA")).toEqual([]);
  });

  it("triggers restock only when entering CANCELADA or RECHAZADA from a non-restocked state", () => {
    expect(shouldRestockOnTransition("PENDIENTE", "CANCELADA")).toBe(true);
    expect(shouldRestockOnTransition("VERIFICANDO", "RECHAZADA")).toBe(true);
    expect(shouldRestockOnTransition("CONFIRMADA", "CANCELADA")).toBe(true);
    expect(shouldRestockOnTransition("PENDIENTE", "CONFIRMADA")).toBe(false);
    expect(shouldRestockOnTransition("CANCELADA", "RECHAZADA")).toBe(false);
    expect(shouldRestockOnTransition("RECHAZADA", "CANCELADA")).toBe(false);
  });
});
