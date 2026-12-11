import { describe, expect, it } from "vitest";
import {
  RUTA_HISTORIAL_INICIAL,
  TABS_HISTORIAL,
  destinoVolverPedido,
  esTabHistorial,
  rutaHistorial,
  rutaHistorialPermitida,
  tabHistorialDeRuta,
} from "@/modules/mod-orders/ui/orderHistoryTabs";

describe("pestañas del historial en la URL", () => {
  it.each(TABS_HISTORIAL)("reconoce y enruta la pestaña %s", (tab) => {
    expect(esTabHistorial(tab)).toBe(true);
    expect(tabHistorialDeRuta(tab)).toBe(tab);
    expect(rutaHistorial(tab)).toBe(`/pedidos/${tab}`);
    expect(rutaHistorialPermitida(`/pedidos/${tab}`)).toBe(`/pedidos/${tab}`);
  });

  it("usa /pedidos/proceso como ruta canónica por defecto", () => {
    expect(RUTA_HISTORIAL_INICIAL).toBe("/pedidos/proceso");
    expect(rutaHistorial()).toBe("/pedidos/proceso");
  });

  it("marca como inválida cualquier pestaña desconocida o vacía", () => {
    expect(tabHistorialDeRuta("inventada")).toBeNull();
    expect(tabHistorialDeRuta("")).toBeNull();
    expect(tabHistorialDeRuta(null)).toBeNull();
    expect(tabHistorialDeRuta(undefined)).toBeNull();
    expect(esTabHistorial("Proceso")).toBe(false);
  });

  it("solo acepta rutas exactas de una pestaña conocida para volver", () => {
    expect(rutaHistorialPermitida("/pedidos/entregados")).toBe("/pedidos/entregados");
    expect(rutaHistorialPermitida("/pedidos")).toBeNull();
    expect(rutaHistorialPermitida("/pedidos/inventada")).toBeNull();
    expect(rutaHistorialPermitida("/pedidos/entregados?x=1")).toBeNull();
    expect(rutaHistorialPermitida("https://evil.example/pedidos/entregados")).toBeNull();
    expect(rutaHistorialPermitida("//evil.example/pedidos/entregados")).toBeNull();
    expect(rutaHistorialPermitida("javascript:alert(1)")).toBeNull();
  });

  it("resuelve el destino de Volver sin aceptar parámetros externos", () => {
    expect(
      destinoVolverPedido(new URLSearchParams({ volver: "/pedidos/entregados" }))
    ).toBe("/pedidos/entregados");
    expect(
      destinoVolverPedido(
        new URLSearchParams({ volver: "https://evil.example/pedidos/entregados" })
      )
    ).toBe("/pedidos/proceso");
    expect(
      destinoVolverPedido(new URLSearchParams({ volver: "/pedidos/inventada", tab: "reclamos" }))
    ).toBe("/pedidos/reclamos");
    expect(destinoVolverPedido(new URLSearchParams({ tab: "reembolso" }))).toBe(
      "/pedidos/reembolso"
    );
    expect(destinoVolverPedido(new URLSearchParams())).toBe("/pedidos/proceso");
  });
});
