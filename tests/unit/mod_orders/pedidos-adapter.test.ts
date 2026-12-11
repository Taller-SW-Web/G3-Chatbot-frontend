/** Adapter de pedidos: detalle y listado contra el contrato del BFF (SPEC-17). */
import { beforeEach, describe, expect, it, vi } from "vitest";

const peticiones = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock("axios", () => ({
  default: {
    create: () => ({
      get: peticiones.get,
      interceptors: {
        request: { use: () => {} },
        response: { use: () => {} },
      },
    }),
    isAxiosError: (e: unknown) => Boolean((e as { response?: unknown } | null)?.response),
  },
}));

import { pedidosApi } from "@/modules/mod-orders/adapters/pedidosApi";

beforeEach(() => {
  peticiones.get.mockReset();
});

describe("pedidosApi", () => {
  it("obtiene el detalle con el id codificado", async () => {
    peticiones.get.mockResolvedValueOnce({ data: { pedidoId: "PED/1" } });

    const detalle = await pedidosApi.obtenerPedido("PED/1");

    expect(peticiones.get).toHaveBeenCalledWith("/pedidos/PED%2F1", { timeout: 60000 });
    expect(detalle).toEqual({ pedidoId: "PED/1" });
  });

  it("conserva el desglose de pago del detalle", async () => {
    peticiones.get.mockResolvedValueOnce({
      data: {
        pedidoId: "PED-2026-00002",
        total: 292.4,
        pago: {
          subtotal: 299.9,
          descuentoCupon: 20,
          costoEnvio: 12.5,
          total: 292.4,
          metodoPago: "TARJETA_CREDITO",
        },
      },
    });

    const detalle = await pedidosApi.obtenerPedido("PED-2026-00002");

    expect(detalle.pago).toEqual({
      subtotal: 299.9,
      descuentoCupon: 20,
      costoEnvio: 12.5,
      total: 292.4,
    });
  });

  it("normaliza los montos que G5 serializa como string", async () => {
    peticiones.get.mockResolvedValueOnce({
      data: {
        pedidoId: "PED-2026-00004",
        total: "292.40",
        pago: { subtotal: "299.90", descuentoCupon: "20.00", costoEnvio: "12.50", total: "292.40" },
      },
    });

    const detalle = await pedidosApi.obtenerPedido("PED-2026-00004");

    expect(detalle.pago).toEqual({
      subtotal: 299.9,
      descuentoCupon: 20,
      costoEnvio: 12.5,
      total: 292.4,
    });
  });

  it("descarta los montos inválidos y no inventa ceros", async () => {
    peticiones.get.mockResolvedValueOnce({
      data: {
        pedidoId: "PED-2026-00005",
        pago: { subtotal: "abc", descuentoCupon: -5, costoEnvio: null, total: "129.90" },
      },
    });

    const detalle = await pedidosApi.obtenerPedido("PED-2026-00005");

    // Solo sobrevive el total real; la UI no pinta la sección con ese único campo.
    expect(detalle.pago).toEqual({ total: 129.9 });
  });

  it("no inventa montos cuando el detalle no trae pago", async () => {
    peticiones.get.mockResolvedValueOnce({ data: { pedidoId: "PED-2026-00003" } });

    const detalle = await pedidosApi.obtenerPedido("PED-2026-00003");

    expect(detalle.pago).toBeUndefined();
  });

  it("omite el bloque de pago cuando no hay ningún monto válido", async () => {
    peticiones.get.mockResolvedValueOnce({
      data: {
        pedidoId: "PED-2026-00006",
        pago: { total: null, moneda: "PEN", metodoPago: "TARJETA_CREDITO", estado: "CONFIRMADO" },
      },
    });

    const detalle = await pedidosApi.obtenerPedido("PED-2026-00006");

    expect(detalle.pago).toBeUndefined();
  });

  it("usa el timeout de 60 s al listar pedidos", async () => {
    peticiones.get.mockResolvedValueOnce({ data: { items: [], total: 0, page: 1, pageSize: 20 } });

    await pedidosApi.listarPedidos({ page: 1, pageSize: 20 });

    expect(peticiones.get).toHaveBeenCalledWith("/pedidos", {
      params: { page: 1, pageSize: 20 },
      timeout: 60000,
    });
  });

  it("reenvía desde y hasta en YYYY-MM-DD sin transformación (RN-SGT-15)", async () => {
    peticiones.get.mockResolvedValueOnce({ data: { items: [], total: 0, page: 1, pageSize: 20 } });

    await pedidosApi.listarPedidos({
      page: 1,
      pageSize: 20,
      desde: "2026-01-01",
      hasta: "2026-12-31",
    });

    expect(peticiones.get).toHaveBeenCalledWith("/pedidos", {
      params: {
        page: 1,
        pageSize: 20,
        desde: "2026-01-01",
        hasta: "2026-12-31",
      },
      timeout: 60000,
    });
  });

  it("omite el límite de fecha que no se envía", async () => {
    peticiones.get.mockResolvedValueOnce({ data: { items: [], total: 0, page: 1, pageSize: 20 } });

    await pedidosApi.listarPedidos({ page: 1, pageSize: 20, desde: "2026-01-01" });

    expect(peticiones.get).toHaveBeenCalledWith("/pedidos", {
      params: { page: 1, pageSize: 20, desde: "2026-01-01" },
      timeout: 60000,
    });
  });
});
