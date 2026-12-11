"use client";

import { http } from "@/shared/api/http";
import { apiConfig } from "@/shared/config/apiConfig";
import { montoDePago } from "@/modules/mod-orders/domain/utils/pagoUtils";
import type {
  PaginaPedidos,
  PedidoDetalle,
  PedidoPago,
  PedidosPort,
  ReenvioConfirmacion,
  SeguimientoPedido,
} from "@/modules/mod-orders/ports/pedidosPort";

const CAMPOS_PAGO = ["subtotal", "descuentoCupon", "costoEnvio", "total"] as const;

/**
 * Conserva el desglose de pago de G5. El contrato es aditivo: en pedidos
 * antiguos o de reemplazo `pago` puede faltar y los montos pueden ser null.
 * G5 serializa `Decimal` como string; `montoDePago` lo normaliza y descarta
 * los valores inválidos sin inventar ceros.
 */
export function normalizarPago(value: unknown): PedidoPago | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const raw = value as Record<string, unknown>;
  const pago: PedidoPago = {};
  for (const campo of CAMPOS_PAGO) {
    const montoCampo = montoDePago(raw[campo]);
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
        // SPEC-17 Req. 1: `desde`/`hasta` son `YYYY-MM-DD` y se reenvían sin transformación.
        ...(input.desde ? { desde: input.desde } : {}),
        ...(input.hasta ? { hasta: input.hasta } : {}),
      },
      timeout: apiConfig.timeouts.pedidos,
    });
    return data as PaginaPedidos;
  },
  async obtenerPedido(pedidoId: string): Promise<PedidoDetalle> {
    const { data } = await http.get(`/pedidos/${encodeURIComponent(pedidoId)}`, {
      timeout: apiConfig.timeouts.pedidos,
    });
    const { pago: pagoRaw, ...detalle } = data as PedidoDetalle;
    const pago = normalizarPago(pagoRaw);
    // Si el backend no manda un desglose válido, no se conserva el objeto crudo.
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
