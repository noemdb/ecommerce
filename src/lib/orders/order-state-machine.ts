import type { OrderStatus } from "@prisma/client";

export const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDIENTE: ["VERIFICANDO", "CONFIRMADA", "CANCELADA", "RECHAZADA"],
  VERIFICANDO: ["CONFIRMADA", "CANCELADA", "RECHAZADA"],
  CONFIRMADA: ["EN_PROCESO", "COMPLETADA", "CANCELADA", "RECHAZADA"],
  EN_PROCESO: ["COMPLETADA", "CANCELADA", "RECHAZADA"],
  COMPLETADA: [],
  CANCELADA: [],
  RECHAZADA: [],
};

export function getAllowedNextStatuses(current: OrderStatus): OrderStatus[] {
  return ALLOWED_ORDER_TRANSITIONS[current] ?? [];
}

export function canTransitionOrder(
  from: OrderStatus,
  to: OrderStatus
): boolean {
  return getAllowedNextStatuses(from).includes(to);
}

/**
 * Indica si la transición debe devolver el stock de productos físicos al inventario
 * y registrar un movimiento ENTRADA en el kardex.
 */
export function shouldRestockOnTransition(
  from: OrderStatus,
  to: OrderStatus
): boolean {
  const isCancelOrReject = to === "CANCELADA" || to === "RECHAZADA";
  const wasAlreadyRestocked = from === "CANCELADA" || from === "RECHAZADA";
  return isCancelOrReject && !wasAlreadyRestocked;
}
