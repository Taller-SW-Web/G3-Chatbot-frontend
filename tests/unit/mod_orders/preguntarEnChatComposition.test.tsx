// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PedidosContent } from "@/app/pedidos/PedidosContent";
import { SeguimientoContent } from "@/app/seguimiento/SeguimientoContent";
import { useChatStore } from "@/shared/auth/chatStore";

const h = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  params: new URLSearchParams("pedidoId=PED-2026-00891"),
  listarPedidos: vi.fn(),
  obtenerSeguimientoPedido: vi.fn(),
  listarDevoluciones: vi.fn(),
  listarReclamos: vi.fn(),
  crearConversacion: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: h.push, replace: h.replace }),
  useSearchParams: () => h.params,
}));

vi.mock("@/shared/di/container", () => ({
  container: {
    pedidos: {
      listarPedidos: h.listarPedidos,
      obtenerSeguimientoPedido: h.obtenerSeguimientoPedido,
    },
    postventa: {
      listarDevoluciones: h.listarDevoluciones,
      listarReclamos: h.listarReclamos,
    },
    chat: {
      crearConversacion: h.crearConversacion,
    },
  },
}));

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  vi.clearAllMocks();
  h.params = new URLSearchParams("pedidoId=PED-2026-00891");
  h.crearConversacion.mockResolvedValue({ conversacionId: "conv-240" });
  h.listarPedidos.mockResolvedValue({
    items: [
      {
        pedidoId: "PED-2026-00891",
        canal: "CHATBOT",
        estado: "EN_PREPARACION",
        estadoEtiqueta: "En preparación",
        total: 199.9,
        moneda: "PEN",
        fechaCreacion: "2026-11-10T10:00:00Z",
      },
    ],
    total: 1,
    page: 1,
    pageSize: 20,
  });
  h.obtenerSeguimientoPedido.mockResolvedValue({
    pedidoId: "PED-2026-00891",
    estado: "EN_CAMINO",
    estadoEtiqueta: "En camino",
    fechaProgramada: "2026-11-21",
    distrito: "Miraflores",
    hitos: [{ titulo: "En camino", fecha: "2026-11-20T14:30:00-05:00", completado: true }],
    recibidoPor: null,
    detalleDisponible: true,
    mensaje: null,
  });
  h.listarDevoluciones.mockResolvedValue({
    items: [
      {
        devolucionId: "DEV-2026-0042",
        pedidoId: "PED-2026-00891",
        tipo: "CAMBIO",
        estado: "SOLICITADA",
        motivo: "TALLA_INCORRECTA",
        fechaRegistro: "2026-11-20T10:00:00Z",
        estadoReembolso: null,
      },
    ],
    total: 1,
    page: 1,
    pageSize: 20,
  });
  h.listarReclamos.mockResolvedValue({
    items: [
      {
        reclamoId: "REC-2026-0118",
        codigoSeguimiento: "REC-2026-0118",
        pedidoId: "PED-2026-00891",
        tipo: "RECLAMO",
        motivo: "PRODUCTO_DEFECTUOSO",
        estado: "EN_PROCESO",
        fechaRegistro: "2026-11-20T10:00:00Z",
        fechaLimiteSLA: "2026-12-10",
      },
    ],
    total: 1,
    page: 1,
    pageSize: 20,
  });
  useChatStore.setState({ primerMensaje: null, primeraAccion: null });
});

afterEach(cleanup);

describe("Composición de 'Preguntar en el chat' (RN-CNV-31)", () => {
  it("PedidosContent abre conversación con el mensaje de pedido, devolución y reclamo", async () => {
    const { unmount } = renderWithQuery(<PedidosContent />);

    fireEvent.click(
      await screen.findByRole("button", { name: /Preguntar en el chat.*PED-2026-00891/i })
    );
    await waitFor(() => expect(h.push).toHaveBeenCalledWith("/chat/conv-240"));
    expect(useChatStore.getState().primerMensaje).toBe(
      "Tengo una consulta sobre mi pedido PED-2026-00891"
    );

    // Real navigation unmounts the page; remount to simulate coming back to it.
    unmount();
    renderWithQuery(<PedidosContent />);
    fireEvent.click(await screen.findByText("Reembolso/Cambio"));
    fireEvent.click(
      await screen.findByRole("button", { name: /Preguntar en el chat.*DEV-2026-0042/i })
    );
    await waitFor(() =>
      expect(useChatStore.getState().primerMensaje).toBe(
        "Tengo una consulta sobre mi solicitud DEV-2026-0042"
      )
    );

    cleanup();
    renderWithQuery(<PedidosContent />);
    fireEvent.click(await screen.findByText("Reclamos"));
    fireEvent.click(
      await screen.findByRole("button", { name: /Preguntar en el chat.*REC-2026-0118/i })
    );
    await waitFor(() =>
      expect(useChatStore.getState().primerMensaje).toBe(
        "Tengo una consulta sobre mi reclamo REC-2026-0118"
      )
    );
  });

  it("PedidosContent muestra alerta si falla la creación de la conversación", async () => {
    h.crearConversacion.mockRejectedValueOnce(new Error("caído"));
    renderWithQuery(<PedidosContent />);

    fireEvent.click(
      await screen.findByRole("button", { name: /Preguntar en el chat.*PED-2026-00891/i })
    );
    const alerta = await screen.findByRole("alert");
    expect(alerta.textContent).toMatch(/No pudimos abrir el chat/i);
    expect(document.activeElement).toBe(alerta);
    expect(h.push).not.toHaveBeenCalled();
  });

  it("SeguimientoContent abre conversación con el mensaje de seguimiento y muestra error si falla", async () => {
    const { unmount } = renderWithQuery(<SeguimientoContent />);

    fireEvent.click(
      await screen.findByRole("button", { name: /Preguntar en el chat.*PED-2026-00891/i })
    );
    await waitFor(() => expect(h.push).toHaveBeenCalledWith("/chat/conv-240"));
    expect(useChatStore.getState().primerMensaje).toBe(
      "Tengo una consulta sobre el seguimiento de mi pedido PED-2026-00891"
    );
    unmount();

    h.crearConversacion.mockRejectedValueOnce(new Error("sin red"));
    renderWithQuery(<SeguimientoContent />);
    fireEvent.click(
      await screen.findByRole("button", { name: /Preguntar en el chat.*PED-2026-00891/i })
    );
    const alertaSeguimiento = await screen.findByRole("alert");
    expect(alertaSeguimiento.textContent).toMatch(/No pudimos abrir el chat/i);
    // El foco se mueve en un efecto posterior al render; esperarlo evita el
    // flake de CI cuando el runner tarda entre el render y el foco.
    await waitFor(() => expect(document.activeElement).toBe(alertaSeguimiento));
  });

  it("PedidosContent abre conversación con acción directa en estados vacíos (MIS_PEDIDOS, MIS_DEVOLUCIONES, MIS_RECLAMOS) (#253)", async () => {
    h.listarPedidos.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 });
    h.listarDevoluciones.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 });
    h.listarReclamos.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 });

    const first = renderWithQuery(<PedidosContent />);

    fireEvent.click(await screen.findByRole("button", { name: "CONSULTAR CON EL ASISTENTE" }));
    await waitFor(() => expect(h.push).toHaveBeenCalledWith("/chat/conv-240"));
    expect(useChatStore.getState().primeraAccion).toEqual({ tipo: "MIS_PEDIDOS" });
    expect(useChatStore.getState().primerMensaje).toBeNull();

    // Real navigation unmounts the page; remount to simulate coming back to it.
    first.unmount();
    const second = renderWithQuery(<PedidosContent />);
    fireEvent.click(screen.getByText("Reembolso/Cambio"));
    fireEvent.click(await screen.findByRole("button", { name: "CONSULTAR CON EL ASISTENTE" }));
    await waitFor(() =>
      expect(useChatStore.getState().primeraAccion).toEqual({ tipo: "MIS_DEVOLUCIONES" })
    );
    expect(useChatStore.getState().primerMensaje).toBeNull();

    second.unmount();
    renderWithQuery(<PedidosContent />);
    fireEvent.click(screen.getByText("Reclamos"));
    fireEvent.click(await screen.findByRole("button", { name: "CONSULTAR CON EL ASISTENTE" }));
    await waitFor(() =>
      expect(useChatStore.getState().primeraAccion).toEqual({ tipo: "MIS_RECLAMOS" })
    );
    expect(useChatStore.getState().primerMensaje).toBeNull();
    expect(h.push).toHaveBeenCalledTimes(3);
  });
});
