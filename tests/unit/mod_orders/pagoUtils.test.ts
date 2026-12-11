import { describe, expect, it } from "vitest";
import { montoDePago, resolverResumenPago } from "@/modules/mod-orders/domain/utils/pagoUtils";

describe("montoDePago", () => {
  it("acepta números finitos no negativos", () => {
    expect(montoDePago(0)).toBe(0);
    expect(montoDePago(129.9)).toBe(129.9);
    expect(montoDePago(12)).toBe(12);
  });

  it("normaliza strings decimales de G5", () => {
    expect(montoDePago("129.90")).toBe(129.9);
    expect(montoDePago(" 20.00 ")).toBe(20);
    expect(montoDePago("0")).toBe(0);
  });

  it("descarta valores inválidos sin inventar ceros", () => {
    for (const valor of [
      "abc",
      "",
      "   ",
      "1,50",
      "12.3.4",
      "-5",
      "-5.00",
      "Infinity",
      "NaN",
      "1e3",
      null,
      undefined,
      true,
      {},
      [],
    ]) {
      expect(montoDePago(valor)).toBeUndefined();
    }
    expect(montoDePago(Number.NaN)).toBeUndefined();
    expect(montoDePago(Number.POSITIVE_INFINITY)).toBeUndefined();
    expect(montoDePago(-1)).toBeUndefined();
  });
});

describe("resolverResumenPago", () => {
  it("devuelve el desglose completo cuando existe", () => {
    expect(
      resolverResumenPago({
        subtotal: 299.9,
        descuentoCupon: 20,
        costoEnvio: 12.5,
        total: 292.4,
        metodoPago: "TARJETA_CREDITO",
      })
    ).toEqual({ subtotal: 299.9, descuento: 20, costoEnvio: 12.5, total: 292.4 });
  });

  it("acepta montos serializados como string", () => {
    expect(
      resolverResumenPago({ subtotal: "299.90", descuentoCupon: "20.00", total: "279.90" })
    ).toEqual({ subtotal: 299.9, descuento: 20, total: 279.9 });
  });

  it("no muestra descuento ni envío en cero", () => {
    expect(resolverResumenPago({ subtotal: 312.4, descuentoCupon: 0, costoEnvio: 0, total: 312.4 })).toEqual({
      subtotal: 312.4,
      total: 312.4,
    });
  });

  it("omite la sección cuando solo llega el total (ya está en la cabecera)", () => {
    expect(
      resolverResumenPago({ total: 129.9, moneda: "PEN", metodoPago: "TARJETA_CREDITO", estado: "CONFIRMADO" })
    ).toBeUndefined();
  });

  it("omite la sección cuando el desglose no trae ningún campo", () => {
    expect(resolverResumenPago(undefined)).toBeUndefined();
    expect(resolverResumenPago(null)).toBeUndefined();
    expect(resolverResumenPago({})).toBeUndefined();
    expect(resolverResumenPago({ moneda: "PEN", metodoPago: "TARJETA_CREDITO" })).toBeUndefined();
    expect(resolverResumenPago({ subtotal: "abc", descuentoCupon: -1, costoEnvio: null })).toBeUndefined();
    expect(resolverResumenPago("no-es-un-objeto")).toBeUndefined();
  });

  it("mantiene el desglose parcial aunque no venga el total", () => {
    expect(resolverResumenPago({ subtotal: 100, descuentoCupon: 10 })).toEqual({
      subtotal: 100,
      descuento: 10,
    });
    expect(resolverResumenPago({ costoEnvio: 12.5 })).toEqual({ costoEnvio: 12.5 });
  });
});
