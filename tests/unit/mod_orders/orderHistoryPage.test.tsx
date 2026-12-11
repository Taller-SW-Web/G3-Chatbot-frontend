// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { OrderHistoryPage } from "@/modules/mod-orders/ui/OrderHistoryPage";
import { HistorialDevoluciones, HistorialReclamos } from "@/modules/mod-postventa/ui/HistorialPostventa";

const push = vi.hoisted(() => vi.fn());
const replace = vi.hoisted(() => vi.fn());
const listarPedidos = vi.hoisted(() => vi.fn());
const listarDevoluciones = vi.hoisted(() => vi.fn());
const listarReclamos = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace }) }));
vi.mock("@/shared/di/container", () => ({
  container: {
    pedidos: { listarPedidos },
    postventa: { listarDevoluciones, listarReclamos },
  },
}));

/** Mismo contrato que arma `app/pedidos/page.tsx`. */
function slots() {
  return { reembolso: <HistorialDevoluciones />, reclamos: <HistorialReclamos /> };
}

function renderPage(ui = <OrderHistoryPage slots={slots()} />) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

/** Borrador + "APLICAR" del filtro de fechas (#251). */
function aplicarRango(desde: string, hasta: string) {
  fireEvent.change(screen.getByLabelText("Desde"), { target: { value: desde } });
  fireEvent.change(screen.getByLabelText("Hasta"), { target: { value: hasta } });
  fireEvent.click(screen.getByRole("button", { name: "APLICAR" }));
}

beforeEach(() => {
  vi.clearAllMocks();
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
      {
        pedidoId: "PED-2026-00002",
        canal: "CHATBOT",
        estado: "ENTREGADO",
        estadoEtiqueta: "Entregado",
        total: 299.9,
        moneda: "PEN",
        fechaCreacion: "2026-11-02T10:00:00Z",
      },
      {
        pedidoId: "PED-2026-00003",
        canal: "CHATBOT",
        estado: "ANULADO",
        estadoEtiqueta: "Anulado",
        total: 89.9,
        moneda: "PEN",
        fechaCreacion: "2026-10-28T10:00:00Z",
      },
    ],
    total: 3,
    page: 1,
    pageSize: 20,
  });
  listarDevoluciones.mockResolvedValue({
    items: [
      {
        devolucionId: "DEV-2026-00045",
        pedidoId: "PED-2026-00002",
        tipo: "CAMBIO",
        estado: "SOLICITADA",
        motivo: "OTRO",
        fechaRegistro: "2026-11-10T10:00:00Z",
      },
    ],
    total: 1,
    page: 1,
    pageSize: 20,
  });
  listarReclamos.mockResolvedValue({
    items: [
      {
        reclamoId: "REC-2026-0118",
        codigoSeguimiento: "REC-2026-0118",
        pedidoId: "PED-2026-00002",
        tipo: "RECLAMO",
        motivo: "PRODUCTO_DEFECTUOSO_O_INCORRECTO",
        estado: "EN_PROCESO",
        fechaRegistro: "2026-11-10T10:00:00Z",
        fechaLimiteSLA: "2026-12-01T23:59:59Z",
      },
    ],
    total: 1,
    page: 1,
    pageSize: 20,
  });
});

afterEach(cleanup);

describe("OrderHistoryPage", () => {
  it("abre en 'En proceso' con los pedidos reales", async () => {
    renderPage();

    await waitFor(() => expect(screen.getByText("Pedido PED-2026-00001")).toBeDefined());
    expect(screen.getByText("En preparación")).toBeDefined();

    fireEvent.click(screen.getByText("VER SEGUIMIENTO"));
    expect(push).toHaveBeenCalledWith(
      "/seguimiento?pedidoId=PED-2026-00001&volver=%2Fpedidos%2Fproceso"
    );
  });

  it("abre el detalle del pedido desde la tarjeta", async () => {
    renderPage();

    await waitFor(() => expect(screen.getByText("Pedido PED-2026-00001")).toBeDefined());
    fireEvent.click(screen.getAllByText("VER DETALLE")[0]);
    expect(push).toHaveBeenCalledWith(
      "/pedido?pedidoId=PED-2026-00001&volver=%2Fpedidos%2Fproceso"
    );
  });

  it("cambia de pestaña actualizando la URL sin scroll y sin apilar historial", async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText("Pedido PED-2026-00001")).toBeDefined());

    const finalizados = screen.getByRole("button", { name: "Finalizados" });
    expect(finalizados.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(finalizados);

    expect(replace).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledWith("/pedidos/entregados", { scroll: false });
    expect(push).not.toHaveBeenCalled();
    expect(finalizados.getAttribute("aria-pressed")).toBe("true");
    expect(
      screen.getByRole("button", { name: "En proceso" }).getAttribute("aria-pressed")
    ).toBe("false");
    await waitFor(() => expect(screen.getByText("Pedido PED-2026-00002")).toBeDefined());
  });

  it("dirige a la pestaña activa al abrir el detalle y el seguimiento", async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText("Pedido PED-2026-00001")).toBeDefined());

    fireEvent.click(screen.getByRole("button", { name: "Finalizados" }));
    await waitFor(() => expect(screen.getByText("Pedido PED-2026-00002")).toBeDefined());

    fireEvent.click(screen.getAllByText("VER DETALLE")[0]);
    expect(push).toHaveBeenLastCalledWith(
      "/pedido?pedidoId=PED-2026-00002&volver=%2Fpedidos%2Fentregados"
    );

    fireEvent.click(screen.getAllByText("VER SEGUIMIENTO")[0]);
    expect(push).toHaveBeenLastCalledWith(
      "/seguimiento?pedidoId=PED-2026-00002&volver=%2Fpedidos%2Fentregados"
    );
  });

  it("en 'Finalizados' no muestra el CSAT en la lista y permite abrir reclamo o devolución", async () => {
    renderPage();
    fireEvent.click(screen.getByText("Finalizados"));

    await waitFor(() => expect(screen.getByText("Pedido PED-2026-00002")).toBeDefined());
    expect(screen.getByText("Pedido PED-2026-00003")).toBeDefined();
    expect(screen.queryByText("Califica tu entrega")).toBeNull();
    expect(screen.queryByLabelText("Calificar entrega del pedido PED-2026-00002")).toBeNull();
    expect(screen.queryByRole("radio", { name: "Bien" })).toBeNull();

    fireEvent.click(screen.getByText("REPORTAR PROBLEMA"));
    expect(push).toHaveBeenCalledWith("/reclamo?pedidoId=PED-2026-00002");
    fireEvent.click(screen.getByText(/SOLICITAR CAMBIO O DEVOLUCI/));
    expect(push).toHaveBeenCalledWith("/devolucion?pedidoId=PED-2026-00002");
  });

  it("lista devoluciones y reclamos reales", async () => {
    renderPage();

    fireEvent.click(screen.getByText(/Reembolso\/ ?Cambio/));
    await waitFor(() => expect(screen.getByText(/DEV-2026-00045/)).toBeDefined());

    fireEvent.click(screen.getByText("Reclamos"));
    await waitFor(() => expect(screen.getByText(/REC-2026-0118/)).toBeDefined());
  });

  it("respeta la pestaña inicial", async () => {
    renderPage(<OrderHistoryPage initialTab="reclamos" slots={slots()} />);
    await waitFor(() => expect(screen.getByText(/REC-2026-0118/)).toBeDefined());
    expect(screen.queryByText("Pedido PED-2026-00001")).toBeNull();
  });

  it("sincroniza la pestaña activa cuando la ruta entrega otra inicial", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { rerender } = render(
      <QueryClientProvider client={client}>
        <OrderHistoryPage initialTab="proceso" slots={slots()} />
      </QueryClientProvider>
    );
    await waitFor(() => expect(screen.getByText("Pedido PED-2026-00001")).toBeDefined());
    expect(
      screen.getByRole("button", { name: "En proceso" }).getAttribute("aria-pressed")
    ).toBe("true");

    rerender(
      <QueryClientProvider client={client}>
        <OrderHistoryPage initialTab="entregados" slots={slots()} />
      </QueryClientProvider>
    );

    expect(screen.getByRole("button", { name: "Finalizados" }).getAttribute("aria-pressed")).toBe(
      "true"
    );
    await waitFor(() => expect(screen.getByText("Pedido PED-2026-00002")).toBeDefined());
  });

  it("no consulta postventa cuando el slot no está inyectado", async () => {
    renderPage(<OrderHistoryPage initialTab="reembolso" />);
    expect(screen.queryByText(/DEV-2026-00045/)).toBeNull();
    expect(listarDevoluciones).not.toHaveBeenCalled();
    expect(listarReclamos).not.toHaveBeenCalled();
  });

  it("muestra el estado vacío centrado y dispara MIS_PEDIDOS al pulsar 'Consultar con el asistente' (#253)", async () => {
    const onConsultarAsistente = vi.fn();
    listarPedidos.mockResolvedValueOnce({ items: [], total: 0, page: 1, pageSize: 20 });
    renderPage(
      <OrderHistoryPage slots={slots()} onConsultarAsistente={onConsultarAsistente} />
    );

    await waitFor(() => expect(screen.getByText("NO TIENES PEDIDOS EN PROCESO")).toBeDefined());
    expect(screen.getByText(/Aún no tienes pedidos en esta pestaña/)).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "CONSULTAR CON EL ASISTENTE" }));
    expect(onConsultarAsistente).toHaveBeenCalledWith("MIS_PEDIDOS");
    expect(push).not.toHaveBeenCalled();
  });

  it("en estado vacío de pedidos mantiene fallback a '/' sin callback y deshabilita si chatOcupado", async () => {
    listarPedidos.mockResolvedValueOnce({ items: [], total: 0, page: 1, pageSize: 20 });
    const { unmount } = renderPage();

    await waitFor(() => expect(screen.getByText("NO TIENES PEDIDOS EN PROCESO")).toBeDefined());
    fireEvent.click(screen.getByRole("button", { name: "CONSULTAR CON EL ASISTENTE" }));
    expect(push).toHaveBeenCalledWith("/");
    unmount();

    listarPedidos.mockResolvedValueOnce({ items: [], total: 0, page: 1, pageSize: 20 });
    renderPage(
      <OrderHistoryPage slots={slots()} onConsultarAsistente={vi.fn()} chatOcupado />
    );
    await waitFor(() => expect(screen.getByText("NO TIENES PEDIDOS EN PROCESO")).toBeDefined());
    expect(
      (screen.getByRole("button", { name: "CONSULTAR CON EL ASISTENTE" }) as HTMLButtonElement).disabled
    ).toBe(true);
  });

  it("en 'Finalizados' muestra pedidos con estado ANULADO con su etiqueta sin inventar reembolso (SPEC-17 :121)", async () => {
    renderPage();
    fireEvent.click(screen.getByText("Finalizados"));

    await waitFor(() => expect(screen.getByText("Pedido PED-2026-00003")).toBeDefined());
    expect(screen.getAllByText("Anulado").length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/Si corresponde un reembolso/)).toBeNull();
  });

  it("muestra estado de error y permite reintentar la consulta de pedidos", async () => {
    listarPedidos.mockRejectedValueOnce(new Error("network failure"));
    renderPage();

    await waitFor(() =>
      expect(screen.getByText("No puedo consultar tus pedidos en este momento.")).toBeDefined()
    );
    const retryBtn = screen.getByRole("button", { name: "REINTENTAR" });
    expect(retryBtn).toBeDefined();

    fireEvent.click(retryBtn);
    await waitFor(() => expect(listarPedidos).toHaveBeenCalledTimes(2));
  });

  it("con 25 pedidos muestra 20 y 'Ver más' trae la página 2 (frontend#187)", async () => {
    const pedido = (n: number) => ({
      pedidoId: `PED-2026-${String(n).padStart(5, "0")}`,
      canal: "CHATBOT",
      estado: "EN_PREPARACION",
      estadoEtiqueta: "En preparación",
      total: 10,
      moneda: "PEN",
      fechaCreacion: "2026-11-10T10:00:00Z",
    });
    listarPedidos.mockReset();
    listarPedidos
      .mockResolvedValueOnce({ items: Array.from({ length: 20 }, (_, i) => pedido(i + 1)), total: 25, page: 1, pageSize: 20 })
      .mockResolvedValueOnce({ items: Array.from({ length: 5 }, (_, i) => pedido(i + 21)), total: 25, page: 2, pageSize: 20 });
    renderPage();

    expect(await screen.findByText("Pedido PED-2026-00020")).toBeDefined();
    expect(screen.queryByText("Pedido PED-2026-00021")).toBeNull();
    expect(screen.queryByText("NO TIENES PEDIDOS EN PROCESO")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "VER MÁS" }));

    expect(await screen.findByText("Pedido PED-2026-00025")).toBeDefined();
    expect(listarPedidos).toHaveBeenLastCalledWith({ page: 2, pageSize: 20 });
    expect(screen.queryByRole("button", { name: "VER MÁS" })).toBeNull();
  });

  it("en tarjetas de pedido abre el chat con el mensaje contextual de RN-CNV-31", async () => {
    const onPreguntarEnChat = vi.fn();
    renderPage(<OrderHistoryPage slots={slots()} onPreguntarEnChat={onPreguntarEnChat} />);

    await waitFor(() => expect(screen.getByText("Pedido PED-2026-00001")).toBeDefined());
    fireEvent.click(
      screen.getByRole("button", { name: /Preguntar en el chat.*PED-2026-00001/i })
    );
    expect(onPreguntarEnChat).toHaveBeenCalledWith(
      "Tengo una consulta sobre mi pedido PED-2026-00001"
    );

    fireEvent.click(screen.getByText("Finalizados"));
    await waitFor(() => expect(screen.getByText("Pedido PED-2026-00002")).toBeDefined());
    fireEvent.click(
      screen.getByRole("button", { name: /Preguntar en el chat.*PED-2026-00002/i })
    );
    expect(onPreguntarEnChat).toHaveBeenLastCalledWith(
      "Tengo una consulta sobre mi pedido PED-2026-00002"
    );
  });

  it("no muestra 'Preguntar en el chat' cuando no recibe callback y lo deshabilita si chatOcupado", async () => {
    const { unmount } = renderPage();
    await waitFor(() => expect(screen.getByText("Pedido PED-2026-00001")).toBeDefined());
    expect(screen.queryByRole("button", { name: /Preguntar en el chat/i })).toBeNull();
    unmount();

    renderPage(
      <OrderHistoryPage slots={slots()} onPreguntarEnChat={vi.fn()} chatOcupado />
    );
    await waitFor(() => expect(screen.getByText("Pedido PED-2026-00001")).toBeDefined());
    expect(
      (screen.getByRole("button", { name: /Preguntar en el chat.*PED-2026-00001/i }) as HTMLButtonElement).disabled
    ).toBe(true);
  });

  it("aplica desde/hasta y reinicia la paginación en la página 1 (#251)", async () => {
    const pedido = (n: number) => ({
      pedidoId: `PED-2026-${String(n).padStart(5, "0")}`,
      canal: "CHATBOT",
      estado: "EN_PREPARACION",
      estadoEtiqueta: "En preparación",
      total: 10,
      moneda: "PEN",
      fechaCreacion: "2026-11-10T10:00:00Z",
    });
    listarPedidos.mockReset();
    listarPedidos
      .mockResolvedValueOnce({ items: Array.from({ length: 20 }, (_, i) => pedido(i + 1)), total: 25, page: 1, pageSize: 20 })
      .mockResolvedValueOnce({ items: Array.from({ length: 5 }, (_, i) => pedido(i + 21)), total: 25, page: 2, pageSize: 20 })
      .mockResolvedValueOnce({ items: [pedido(1)], total: 1, page: 1, pageSize: 20 });
    renderPage();

    expect(await screen.findByText("Pedido PED-2026-00020")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "VER MÁS" }));
    expect(await screen.findByText("Pedido PED-2026-00025")).toBeDefined();
    expect(listarPedidos).toHaveBeenLastCalledWith({ page: 2, pageSize: 20 });

    aplicarRango("2026-01-01", "2026-01-31");

    await waitFor(() =>
      expect(listarPedidos).toHaveBeenLastCalledWith({
        page: 1,
        pageSize: 20,
        desde: "2026-01-01",
        hasta: "2026-01-31",
      })
    );
    expect(screen.queryByText("Pedido PED-2026-00025")).toBeNull();
  });

  it("bloquea un rango invertido y no llama a Ventas (#251)", async () => {
    renderPage();
    await waitFor(() => expect(listarPedidos).toHaveBeenCalledTimes(1));

    aplicarRango("2026-12-31", "2026-01-01");

    const alerta = await screen.findByRole("alert");
    expect(alerta.textContent).toBe("La fecha «Desde» no puede ser posterior a «Hasta».");
    expect((screen.getByLabelText("Desde") as HTMLInputElement).getAttribute("aria-invalid")).toBe("true");
    expect((screen.getByLabelText("Hasta") as HTMLInputElement).getAttribute("aria-invalid")).toBe("true");
    // El rango inválido no cambia la queryKey: no hay una segunda petición.
    expect(listarPedidos).toHaveBeenCalledTimes(1);
  });

  it("limpiar el filtro vuelve al listado completo (#251)", async () => {
    renderPage();
    await waitFor(() => expect(listarPedidos).toHaveBeenCalledTimes(1));

    aplicarRango("2026-01-01", "2026-01-31");
    await waitFor(() =>
      expect(listarPedidos).toHaveBeenLastCalledWith({
        page: 1,
        pageSize: 20,
        desde: "2026-01-01",
        hasta: "2026-01-31",
      })
    );

    fireEvent.click(screen.getByRole("button", { name: "LIMPIAR" }));

    await waitFor(() => expect(listarPedidos).toHaveBeenLastCalledWith({ page: 1, pageSize: 20 }));
    expect((screen.getByLabelText("Desde") as HTMLInputElement).value).toBe("");
    expect((screen.getByLabelText("Hasta") as HTMLInputElement).value).toBe("");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("solo muestra el filtro de fechas en las pestañas de pedidos (#251)", async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText("Pedido PED-2026-00001")).toBeDefined());
    expect(screen.getByLabelText("Desde")).toBeDefined();

    fireEvent.click(screen.getByText(/Reembolso\/ ?Cambio/));
    expect(screen.queryByLabelText("Desde")).toBeNull();
    expect(screen.queryByLabelText("Hasta")).toBeNull();

    fireEvent.click(screen.getByText("Reclamos"));
    expect(screen.queryByLabelText("Desde")).toBeNull();

    fireEvent.click(screen.getByText("En proceso"));
    expect(screen.getByLabelText("Desde")).toBeDefined();
  });

  it("conserva el filtro entre pestañas de pedidos y lo limpia al salir (#251)", async () => {
    renderPage();
    await waitFor(() => expect(listarPedidos).toHaveBeenCalledTimes(1));

    aplicarRango("2026-01-01", "2026-01-31");
    await waitFor(() =>
      expect(listarPedidos).toHaveBeenLastCalledWith({
        page: 1,
        pageSize: 20,
        desde: "2026-01-01",
        hasta: "2026-01-31",
      })
    );

    fireEvent.click(screen.getByText("Finalizados"));
    expect((screen.getByLabelText("Desde") as HTMLInputElement).value).toBe("2026-01-01");
    // Misma queryKey: cambiar de pestaña de pedidos no vuelve a consultar.
    expect(listarPedidos).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByText(/Reembolso\/ ?Cambio/));
    fireEvent.click(screen.getByText("En proceso"));

    expect((screen.getByLabelText("Desde") as HTMLInputElement).value).toBe("");
    await waitFor(() => expect(listarPedidos).toHaveBeenLastCalledWith({ page: 1, pageSize: 20 }));
  });

  it("con un rango sin resultados ofrece limpiar el filtro (#251)", async () => {
    listarPedidos.mockReset();
    listarPedidos
      .mockResolvedValueOnce({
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
        ],
        total: 1,
        page: 1,
        pageSize: 20,
      })
      .mockResolvedValueOnce({ items: [], total: 0, page: 1, pageSize: 20 })
      .mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 });
    renderPage();

    await waitFor(() => expect(screen.getByText("Pedido PED-2026-00001")).toBeDefined());
    aplicarRango("2020-01-01", "2020-01-31");

    await waitFor(() => expect(screen.getByText("SIN PEDIDOS EN ESE RANGO")).toBeDefined());
    expect(screen.queryByText("NO TIENES PEDIDOS EN PROCESO")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "LIMPIAR FILTRO" }));
    expect((screen.getByLabelText("Desde") as HTMLInputElement).value).toBe("");
  });
});
