"use client";

import { http } from "@/shared/api/http";
import { newIdempotencyKey } from "@/shared/api/idempotency";
import { apiConfig } from "@/shared/config/apiConfig";
import { isAxiosError } from "axios";
import type { UltimoDocumentoCheckout } from "@/modules/mod-checkout/application/lastCheckoutDocument";
import type {
  CheckoutPort,
  CheckoutSesionData,
  CrearCheckoutInput,
  DireccionGuardadaDTO,
  ProcesarPagoInput,
  ResultadoPago,
} from "@/modules/mod-checkout/ports/checkoutPort";

const TIPOS_DOCUMENTO = ["DNI", "RUC", "CE", "PASAPORTE"] as const;

/** Adapter REST de checkout y pago simulado (SPEC-12, SPEC-14). */
export const checkoutApi: CheckoutPort = {
  async obtenerUltimoDocumento(): Promise<UltimoDocumentoCheckout | null> {
    try {
      const { data } = await http.get("/checkout/ultimo-documento");
      const tipo = (data as { tipo?: unknown } | null)?.tipo;
      const numero = (data as { numero?: unknown } | null)?.numero;
      if (typeof tipo !== "string" || typeof numero !== "string") return null;
      if (!TIPOS_DOCUMENTO.includes(tipo as (typeof TIPOS_DOCUMENTO)[number])) return null;
      return { tipo: tipo as UltimoDocumentoCheckout["tipo"], numero };
    } catch (error) {
      // Sin compra completada el backend responde 404: es un estado válido.
      if (isAxiosError(error) && error.response?.status === 404) return null;
      throw error;
    }
  },
  async listarDireccionesGuardadas(): Promise<DireccionGuardadaDTO[]> {
    const { data } = await http.get("/direcciones", {
      timeout: apiConfig.timeouts.catalogo,
    });
    const raw = (data as { direcciones?: unknown } | null)?.direcciones;
    return Array.isArray(raw) ? (raw as DireccionGuardadaDTO[]) : [];
  },
  async iniciarCheckout(input: CrearCheckoutInput, idempotencyKey?: string): Promise<CheckoutSesionData> {
    // The caller keeps the key stable across retries of the same attempt.
    const key = idempotencyKey || newIdempotencyKey();
    const { data } = await http.post("/checkout", input, {
      headers: { "Idempotency-Key": key },
    });
    return data as CheckoutSesionData;
  },
  async obtenerCheckout(checkoutId: string): Promise<CheckoutSesionData> {
    const { data } = await http.get(`/checkout/${encodeURIComponent(checkoutId)}`);
    return data as CheckoutSesionData;
  },
  async pagarCheckout(checkoutId: string, input: ProcesarPagoInput, idempotencyKey?: string): Promise<ResultadoPago> {
    const key = idempotencyKey || newIdempotencyKey();
    const { data } = await http.post(`/checkout/${encodeURIComponent(checkoutId)}/pago`, input, {
      headers: { "Idempotency-Key": key },
      timeout: apiConfig.timeouts.pago,
    });
    return data as ResultadoPago;
  },
  async calificarCompra(pedidoId: string, estrellas: 1 | 2 | 3 | 4 | 5, comentario?: string): Promise<void> {
    await http.post(
      `/pedidos/${encodeURIComponent(pedidoId)}/valoracion-compra`,
      { estrellas, ...(comentario ? { comentario } : {}) },
      { headers: { "Idempotency-Key": newIdempotencyKey() } }
    );
  },
};
