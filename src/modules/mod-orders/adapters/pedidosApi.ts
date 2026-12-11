"use client";

import { http } from "@/shared/api/http";
import { apiConfig } from "@/shared/config/apiConfig";
import type {
  PaginaPedidos,
  PedidoDetalle,
  PedidoPago,
  PedidosPort,
  ReenvioConfirmacion,
  SeguimientoPedido,
} from "@/modules/mod-orders/ports/pedidosPort";

const CAMPOS_PAGO = ["subtotal", "descuentoCupon", "costoEnvio", "total"] as const;

/** Monto válido del backend; nunca se inventa un 0 para un campo ausente. */
function monto(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
}

/**
 * Conserva el desglose de pago de G5. El contrato es aditivo: en pedidos
 * antiguos o de reemplazo `pago` puede faltar y los montos pueden ser null.
 */
export function normalizarPago(value: unknown): PedidoPago | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const raw = value as Record<string, unknown>;
  const pago: PedidoPago = {};
  for (const campo of CAMPOS_PAGO) {
    const montoCampo = monto(raw[campo]);
    if (montoCampo !== undefined) pago[campo] = montoCampo;
  }
  return Object.keys(pago).length > 0 ? pago : undefined;
}

/** Adapter REST de pedidos, seguimiento y reenvío de confirmación (SPEC-15..18). */
export const pedidosApi: PedidosPort = {
  async listarPedidos(input = {}): Promise<PaginaPedidos> {
    const { data } = await http.get("/pedidos", {
      params: {
        page: input.page ?? 1,
        pageSize: input.pageSize ?? 10,
        ...(input.estado ? { estado: input.estado } : {}),
      },
      timeout: apiConfig.timeouts.pedidos,
    });
    return data as PaginaPedidos;
  },
  async obtenerPedido(pedidoId: string): Promise<PedidoDetalle> {
    const { data } = await http.get(`/pedidos/${encodeURIComponent(pedidoId)}`, {
      timeout: apiConfig.timeouts.pedidos,
    });
    const detalle = data as PedidoDetalle;
    const pago = normalizarPago((data as { pago?: unknown }).pago);
    return pago ? { ...detalle, pago } : detalle;
  },
  async obtenerSeguimientoPedido(pedidoId: string): Promise<SeguimientoPedido> {
    const { data } = await http.get(`/pedidos/${encodeURIComponent(pedidoId)}/seguimiento`, {
      timeout: apiConfig.timeouts.pedidos,
    });
    return data as SeguimientoPedido;
  },
  // Real backend, no fallback: a fake "ok" would tell the customer the e-mail was resent.
  async reenviarConfirmacion(pedidoId, idempotencyKey) {
    const { data } = await http.post(
      `/pedidos/${encodeURIComponent(pedidoId)}/reenviar-confirmacion`,
      null,
      { headers: { "Idempotency-Key": idempotencyKey } }
    );
    return data as ReenvioConfirmacion;
  },
};
