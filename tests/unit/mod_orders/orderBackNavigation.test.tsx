// @vitest-environment jsdom
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { OrderHistoryPage } from "@/modules/mod-orders/ui/OrderHistoryPage";
import { OrderDetailPage } from "@/modules/mod-orders/ui/OrderDetailPage";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }));
const params = vi.hoisted(() => ({ value: new URLSearchParams() }));
const listarPedidos = vi.hoisted(() => vi.fn());
const obtenerPedido = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => router,
  useSearchParams: () => params.value,
}));

vi.mock("@/shared/di/container", () => ({
  container: { pedidos: { listarPedidos, obtenerPedido } },
}));

const RESUMEN = {
  pedidoId: "PED-2026-00002",
  canal: "CHATBOT",
  estado: "ENTREGADO",
  estadoEtiqueta: "Entregado",
  total: 299.9,
  moneda: "PEN",
  fechaCreacion: "2026-11-02T10:00:00Z",
};

const DETALLE = {
  ...RESUMEN,
  items: [],
  envio: null,
  historial: [
    {
      estado: "ENTREGADO",
      etiqueta: "Pedido recibido",
      fecha: "2026-11-03T15:40:00Z",
      completado: true,
    },
  ],
};

function renderWithQuery(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  vi.clearAllMocks();
  params.value = new URLSearchParams();
  listarPedidos.mockResolvedValue({
    items: [
      {
        pedidoId: "PED-2026-00001",
        canal: "CHATBOT",
        estado: "EN_PREPARACION",
        estadoEtiqueta: "En preparación",
        total: 129.9,
        moneda: "PEN",
        fechaCreacion: "2026-11-10T10:00:00Z",
      },
      RESUMEN,
    ],
    total: 2,
    page: 1,
    pageSize: 20,
  });
  obtenerPedido.mockResolvedValue(DETALLE);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Volver desde el detalle conserva la pestaña (#252)", () => {
  it("Finalizados → VER DETALLE → Volver regresa a /pedidos/entregados", async () => {
    const lista = renderWithQuery(<OrderHistoryPage initialTab="proceso" />);
    await waitFor(() => expect(screen.getByText("Pedido PED-2026-00001")).toBeDefined());

    fireEvent.click(screen.getByRole("button", { name: "Finalizados" }));
    expect(router.replace).toHaveBeenCalledWith("/pedidos/entregados", { scroll: false });
    await waitFor(() => expect(screen.getByText("Pedido PED-2026-00002")).toBeDefined());

    fireEvent.click(screen.getAllByText("VER DETALLE")[0]);

    const detalleUrl = router.push.mock.calls.at(-1)?.[0] as string;
    const destino = new URL(detalleUrl, "http://localhost");
    expect(destino.pathname).toBe("/pedido");
    expect(destino.searchParams.get("pedidoId")).toBe("PED-2026-00002");
    // La pestaña viaja en la URL del detalle: al volver atrás, el historial
    // del navegador ya apunta a /pedidos/entregados.
    expect(destino.searchParams.get("volver")).toBe("/pedidos/entregados");

    lista.unmount();
    router.push.mockClear();
    params.value = destino.searchParams;
    vi.spyOn(window.history, "length", "get").mockReturnValue(2);

    renderWithQuery(<OrderDetailPage />);
    expect(await screen.findByText("Pedido PED-2026-00002")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Volver a mis pedidos" }));

    expect(router.back).toHaveBeenCalledTimes(1);
    expect(router.push).not.toHaveBeenCalled();
  });
});
