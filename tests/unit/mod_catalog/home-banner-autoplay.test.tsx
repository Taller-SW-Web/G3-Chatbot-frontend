// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HomePage } from "@/modules/mod-catalog/ui/HomePage";

const h = vi.hoisted(() => ({
  buscar: vi.fn(),
  detalle: vi.fn(),
  disponibilidad: vi.fn(),
  promociones: vi.fn(),
}));

vi.mock("@/modules/mod-catalog/application/buscarProductosUseCase", () => ({ buscarProductosUseCase: h.buscar }));
vi.mock("@/modules/mod-catalog/application/verDetalleProductoUseCase", () => ({ verDetalleProductoUseCase: h.detalle }));
vi.mock("@/modules/mod-catalog/application/consultarDisponibilidadUseCase", () => ({ consultarDisponibilidadUseCase: h.disponibilidad }));
vi.mock("@/modules/mod-catalog/application/listarPromocionesUseCase", () => ({ listarPromocionesUseCase: h.promociones }));
vi.mock("@/shared/di/container", () => ({ container: { catalogo: {} } }));

const PROMOS = ["Cyber 10%", "Running week", "Fútbol 2x1"].map((name, i) => ({
  promotion_id: `promo-${i + 1}`,
  name,
  valid_from: "2026-11-01T05:00:00Z",
  valid_until: null,
}));

type OyenteMediaQuery = (event: MediaQueryListEvent) => void;

/** `matchMedia` no existe en jsdom: se simula el snapshot y sus cambios. */
function mockMatchMedia(matches: boolean) {
  const oyentes = new Set<OyenteMediaQuery>();
  const mql = {
    matches,
    media: "(prefers-reduced-motion: reduce)",
    onchange: null,
    addEventListener: (_tipo: string, oyente: OyenteMediaQuery) => { oyentes.add(oyente); },
    removeEventListener: (_tipo: string, oyente: OyenteMediaQuery) => { oyentes.delete(oyente); },
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  };
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: vi.fn(() => mql),
  });
  return { mql, oyentes };
}

function montar() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    createElement(
      QueryClientProvider,
      { client: queryClient },
      createElement(HomePage, {
        onAgregar: vi.fn(),
        onAbrirChat: vi.fn(),
        mensajeMaxCaracteres: 1000,
      })
    )
  );
}

async function montarConBanner() {
  montar();
  await screen.findByText("Cyber 10%");
  return {
    banner: screen.getByTestId("banner-carrusel"),
    promocionActual: () => screen.getByTestId("banner-promocion").textContent,
    pausar: () => screen.getByRole("button", { name: "Pausar avance automático del banner" }),
    reanudar: () => screen.getByRole("button", { name: "Reanudar avance automático del banner" }),
  };
}

function avanzar(ms: number) {
  act(() => { vi.advanceTimersByTime(ms); });
}

beforeEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
  mockMatchMedia(false);
  h.promociones.mockResolvedValue(PROMOS);
  h.buscar.mockResolvedValue({ items: [], total: 0 });
  h.detalle.mockResolvedValue({});
  h.disponibilidad.mockResolvedValue({ status: "DISPONIBLE" });
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("carrusel del banner de Home: avance automático (SPEC-05 Req. 2 / D1)", () => {
  it("avanza solo cada 6 s y vuelve al primero", async () => {
    const { promocionActual } = await montarConBanner();

    expect(promocionActual()).toBe("Cyber 10%");
    avanzar(4000);
    expect(promocionActual()).toBe("Cyber 10%");

    avanzar(2000);
    expect(promocionActual()).toBe("Running week");

    avanzar(6000);
    expect(promocionActual()).toBe("Fútbol 2x1");

    avanzar(6000);
    expect(promocionActual()).toBe("Cyber 10%");
  });

  it("se pausa con el puntero encima y se reanuda al salir", async () => {
    const { banner, promocionActual } = await montarConBanner();

    fireEvent.mouseEnter(banner);
    avanzar(12000);
    expect(promocionActual()).toBe("Cyber 10%");

    fireEvent.mouseLeave(banner);
    avanzar(6000);
    expect(promocionActual()).toBe("Running week");
  });

  it("se pausa con el foco de teclado dentro del banner y se reanuda al salir", async () => {
    const { promocionActual } = await montarConBanner();
    const indicador = screen.getByLabelText("Banner 2: Running week");

    act(() => { indicador.focus(); });
    avanzar(12000);
    expect(promocionActual()).toBe("Cyber 10%");

    act(() => { indicador.blur(); });
    avanzar(6000);
    expect(promocionActual()).toBe("Running week");
  });

  it("se pausa mientras el cliente toca el banner", async () => {
    const { banner, promocionActual } = await montarConBanner();

    fireEvent.touchStart(banner);
    avanzar(12000);
    expect(promocionActual()).toBe("Cyber 10%");

    fireEvent.touchEnd(banner);
    avanzar(6000);
    expect(promocionActual()).toBe("Running week");
  });

  it("el botón de pausa detiene el avance y reanudar lo retoma", async () => {
    const { promocionActual, pausar, reanudar } = await montarConBanner();

    const botonPausa = pausar();
    expect(botonPausa.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(botonPausa);

    const botonReanudar = reanudar();
    expect(botonReanudar.getAttribute("aria-pressed")).toBe("true");
    avanzar(12000);
    expect(promocionActual()).toBe("Cyber 10%");

    fireEvent.click(botonReanudar);
    expect(pausar().getAttribute("aria-pressed")).toBe("false");
    avanzar(6000);
    expect(promocionActual()).toBe("Running week");
  });

  it("mantiene la pausa elegida al volver a montar la home en la misma visita", async () => {
    await montarConBanner();
    fireEvent.click(screen.getByRole("button", { name: "Pausar avance automático del banner" }));

    cleanup();
    await montarConBanner();

    expect(screen.getByRole("button", { name: "Reanudar avance automático del banner" })).toBeDefined();
    avanzar(12000);
    expect(screen.getByTestId("banner-promocion").textContent).toBe("Cyber 10%");
  });

  it("no avanza con prefers-reduced-motion y conserva los indicadores manuales", async () => {
    mockMatchMedia(true);
    const { promocionActual } = await montarConBanner();

    avanzar(20000);
    expect(promocionActual()).toBe("Cyber 10%");
    expect(screen.getAllByRole("button", { name: /^Banner \d/ })).toHaveLength(3);
    expect(screen.queryByRole("button", { name: /avance automático del banner/ })).toBeNull();

    fireEvent.click(screen.getByLabelText("Banner 3: Fútbol 2x1"));
    expect(promocionActual()).toBe("Fútbol 2x1");
  });
});
