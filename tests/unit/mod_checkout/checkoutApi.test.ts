// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

const peticiones = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  delete: vi.fn(),
}));

vi.mock("axios", () => {
  const isAxiosError = (e: unknown) =>
    Boolean((e as { response?: unknown } | null)?.response);
  return {
    default: {
      create: () => ({
        get: peticiones.get,
        post: peticiones.post,
        patch: peticiones.patch,
        delete: peticiones.delete,
        interceptors: {
          request: { use: () => {} },
          response: { use: () => {} },
        },
      }),
      isAxiosError,
    },
    isAxiosError,
  };
});

import { checkoutApi } from "@/modules/mod-checkout/adapters/checkoutApi";

describe("checkoutApi.obtenerUltimoDocumento (RN-CHK-02)", () => {
  beforeEach(() => {
    peticiones.get.mockReset();
  });

  it("devuelve el documento de la última compra completada", async () => {
    peticiones.get.mockResolvedValueOnce({ data: { tipo: "DNI", numero: "72458912" } });

    await expect(checkoutApi.obtenerUltimoDocumento?.()).resolves.toEqual({
      tipo: "DNI",
      numero: "72458912",
    });
    expect(peticiones.get).toHaveBeenCalledWith("/checkout/ultimo-documento");
  });

  it("trata el 404 como 'sin compra completada'", async () => {
    peticiones.get.mockRejectedValueOnce({ response: { status: 404 } });

    await expect(checkoutApi.obtenerUltimoDocumento?.()).resolves.toBeNull();
  });

  it("propaga otros errores para no ocultar una caída", async () => {
    peticiones.get.mockRejectedValueOnce({ response: { status: 503 } });

    await expect(checkoutApi.obtenerUltimoDocumento?.()).rejects.toEqual({
      response: { status: 503 },
    });
  });

  it("ignora una respuesta con un tipo de documento desconocido", async () => {
    peticiones.get.mockResolvedValueOnce({ data: { tipo: "OTRO", numero: "1" } });

    await expect(checkoutApi.obtenerUltimoDocumento?.()).resolves.toBeNull();
  });
});
