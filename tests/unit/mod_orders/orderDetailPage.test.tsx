// @vitest-environment jsdom
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { OrderDetailPage } from "@/modules/mod-orders/ui/OrderDetailPage";

const push = vi.hoisted(() => vi.fn());
const back = vi.hoisted(() => vi.fn());
const params = vi.hoisted(() => ({ value: new URLSearchParams() }));
const obtenerPedido = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, back }),
  useSearchParams: () => params.value,
}));

vi.mock("@/shared/di/container", () => ({
  container: { pedidos: { obtenerPedido } },
}));

const PEDIDO = {
  pedidoId: "PED-2026-00002",
  canal: "CHATBOT",
  estado: "ENTREGADO",
  estadoEtiqueta: "Entregado",
  total: 312.4,
  moneda: "PEN",
  fechaCreacion: "2026-11-02T10:00:00Z",
  items: [
    {
      productoId: "P-100",
      sku: "ZAP-RUN-42-NEG",
      descripcion: "Zapatilla Run 42/Negro",
      cantidad: 2,
      precioUnitario: 149.95,
    },
  ],
  envio: {
    destinatario: "Ana Pérez",
    distrito: "Miraflores",
    direccion: "Av. Larco 1234, dpto. 502",
    costo: 12.5,
    plazoEstimadoDias: 1,
  },
  historial: [
    { estado: "PAGADO", etiqueta: "Pago confirmado", fecha: "2026-11-02T10:02:00Z", completado: true },
    { estado: "ENTREGADO", etiqueta: "Pedido recibido", fecha: "2026-11-03T15:40:00Z", completado: true },
  ],
};

function renderPage(csatSlot?: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <OrderDetailPage csatSlot={csatSlot} />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  params.value = new URLSearchParams("pedidoId=PED-2026-00002");
  obtenerPedido.mockResolvedValue(PEDIDO);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("OrderDetailPage", () => {
  it("pide elegir un pedido cuando no hay pedidoId", () => {
    params.value = new URLSearchParams();
    renderPage(<p>Slot CSAT</p>);

    expect(screen.getByText("Detalle del pedido")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "IR A MIS PEDIDOS" }));
    expect(push).toHaveBeenCalledWith("/pedidos/proceso");
  });

  it("vuelve a la pestaña del historial con router.back() si el detalle vino de la lista", async () => {
    params.value = new URLSearchParams(
      "pedidoId=PED-2026-00002&volver=%2Fpedidos%2Fentregados"
    );
    vi.spyOn(window.history, "length", "get").mockReturnValue(2);
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: "Volver a mis pedidos" }));

    expect(back).toHaveBeenCalledTimes(1);
    expect(push).not.toHaveBeenCalled();
  });

  it("en un enlace directo vuelve al padre lógico y no sale de la app", async () => {
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: "Volver a mis pedidos" }));

    expect(back).not.toHaveBeenCalled();
    expect(push).toHaveBeenCalledWith("/pedidos/proceso");
  });

  it("respeta ?tab= cuando no hay ?volver= y cae en la pestaña por defecto si es inválida", async () => {
    params.value = new URLSearchParams("pedidoId=PED-2026-00002&tab=reclamos");
    const { unmount } = renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Volver a mis pedidos" }));
    expect(push).toHaveBeenLastCalledWith("/pedidos/reclamos");
    unmount();

    params.value = new URLSearchParams("pedidoId=PED-2026-00002&tab=inventada");
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Volver a mis pedidos" }));
    expect(push).toHaveBeenLastCalledWith("/pedidos/proceso");
  });

  it.each([
    "https://evil.example/pedidos/entregados",
    "//evil.example/pedidos/entregados",
    "javascript:alert(1)",
    "/pedidos/inventada",
    "/pedidos/entregados?x=1",
  ])("descarta un ?volver= no permitido (%s)", async (volver) => {
    params.value = new URLSearchParams({ pedidoId: "PED-2026-00002", volver });
    vi.spyOn(window.history, "length", "get").mockReturnValue(2);
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: "Volver a mis pedidos" }));

    expect(back).not.toHaveBeenCalled();
    expect(push).toHaveBeenCalledWith("/pedidos/proceso");
  });

  it("renderiza cabecera, items, envío e historial reales", async () => {
    renderPage();

    expect(await screen.findByText("Pedido PED-2026-00002")).toBeDefined();
    expect(screen.getByText("Entregado")).toBeDefined();
    expect(screen.getByText("Zapatilla Run 42/Negro")).toBeDefined();
    expect(screen.getByText(/Cant\. 2/)).toBeDefined();
    expect(screen.getByText("S/ 149.95")).toBeDefined();
    expect(screen.getByText("Miraflores")).toBeDefined();
    expect(screen.getByText("Av. Larco 1234, dpto. 502")).toBeDefined();
    expect(screen.getByText("1 día")).toBeDefined();
    expect(screen.getByText("Pago confirmado")).toBeDefined();
    expect(screen.getByText("Pedido recibido")).toBeDefined();
    // Las etiquetas son para el cliente; el enum interno de Ventas no se muestra (frontend#187).
    expect(screen.getByText("Pago confirmado")).toBeDefined();
    expect(screen.queryByText("PAGADO")).toBeNull();
    expect(obtenerPedido).toHaveBeenCalledWith("PED-2026-00002");
  });

  it("muestra el slot CSAT cuando el pedido está ENTREGADO y sin calificar", async () => {
    renderPage(<p>Slot CSAT</p>);

    expect(await screen.findByText("Pedido PED-2026-00002")).toBeDefined();
    expect(screen.getByText("Slot CSAT")).toBeDefined();
  });

  it("no muestra el slot CSAT si el pedido no está ENTREGADO", async () => {
    obtenerPedido.mockResolvedValue({
      ...PEDIDO,
      estado: "EN_PREPARACION",
      estadoEtiqueta: "En preparación",
      historial: [
        { estado: "PAGADO", etiqueta: "Pago confirmado", fecha: "2026-11-02T10:02:00Z", completado: true },
      ],
    });
    renderPage(<p>Slot CSAT</p>);

    expect(await screen.findByText("Pedido PED-2026-00002")).toBeDefined();
    expect(screen.queryByText("Slot CSAT")).toBeNull();
  });

  it("ofrece Crear reclamo en el detalle y abre el formulario con el pedido (frontend#254)", async () => {
    obtenerPedido.mockResolvedValue({ ...PEDIDO, estado: "PAGADO", estadoEtiqueta: "Pago confirmado" });
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: "CREAR RECLAMO" }));
    expect(push).toHaveBeenCalledWith("/reclamo?pedidoId=PED-2026-00002");
  });

  it("deshabilita Crear reclamo y explica el motivo para un pedido pendiente de pago", async () => {
    obtenerPedido.mockResolvedValue({ ...PEDIDO, estado: "CREADO", estadoEtiqueta: "Pendiente de pago" });
    renderPage();

    expect(await screen.findByText("Pedido PED-2026-00002")).toBeDefined();
    const boton = screen.getByRole("button", { name: "CREAR RECLAMO" }) as HTMLButtonElement;
    expect(boton.disabled).toBe(true);
    expect(
      screen.getByText("Podrás crear un reclamo cuando se confirme el pago del pedido.")
    ).toBeDefined();

    fireEvent.click(boton);
    expect(push).not.toHaveBeenCalled();
  });

  it("no muestra el slot CSAT cuando el cliente ya calificó la entrega", async () => {
    obtenerPedido.mockResolvedValue({ ...PEDIDO, csatEnviado: true });
    renderPage(<p>Slot CSAT</p>);

    expect(await screen.findByText("Pedido PED-2026-00002")).toBeDefined();
    expect(screen.queryByText("Slot CSAT")).toBeNull();
  });

  it("muestra el resumen de pago con subtotal, descuento, envío y total", async () => {
    obtenerPedido.mockResolvedValue({
      ...PEDIDO,
      total: 292.4,
      pago: { subtotal: 299.9, descuentoCupon: 20, costoEnvio: 12.5, total: 292.4 },
    });
    renderPage();

    expect(await screen.findByText("Pedido PED-2026-00002")).toBeDefined();
    const resumen = screen.getByRole("region", { name: "Resumen de pago" });
    expect(within(resumen).getByText("Resumen de pago")).toBeDefined();
    expect(within(resumen).getByText("Subtotal")).toBeDefined();
    expect(within(resumen).getByText("S/ 299.90")).toBeDefined();
    expect(within(resumen).getByText("Descuento")).toBeDefined();
    expect(within(resumen).getByText("- S/ 20.00")).toBeDefined();
    expect(within(resumen).getByText("Envío")).toBeDefined();
    expect(within(resumen).getByText("S/ 12.50")).toBeDefined();
    expect(within(resumen).getByText("Total")).toBeDefined();
    expect(within(resumen).getByText("S/ 292.40")).toBeDefined();
    // La cabecera conserva su total, que coincide con el de la nueva sección.
    expect(screen.getAllByText("S/ 292.40")).toHaveLength(2);
  });

  it("usa el verde AA en el descuento", async () => {
    obtenerPedido.mockResolvedValue({
      ...PEDIDO,
      total: 292.4,
      pago: { subtotal: 312.4, descuentoCupon: 20, total: 292.4 },
    });
    renderPage();

    expect(await screen.findByText("Pedido PED-2026-00002")).toBeDefined();
    const descuento = screen.getByText("- S/ 20.00");
    expect(descuento.className).toContain("text-success-strong");
    expect(descuento.className).not.toContain("text-success-default");
  });

  it("acepta el desglose serializado como string", async () => {
    obtenerPedido.mockResolvedValue({
      ...PEDIDO,
      total: 292.4,
      pago: { subtotal: "299.90", descuentoCupon: "20.00", costoEnvio: "12.50", total: "292.40" },
    });
    renderPage();

    expect(await screen.findByText("Pedido PED-2026-00002")).toBeDefined();
    const resumen = screen.getByRole("region", { name: "Resumen de pago" });
    expect(within(resumen).getByText("S/ 299.90")).toBeDefined();
    expect(within(resumen).getByText("- S/ 20.00")).toBeDefined();
    expect(within(resumen).getByText("S/ 12.50")).toBeDefined();
    expect(within(resumen).getByText("S/ 292.40")).toBeDefined();
  });

  it("no duplica el total de la cabecera cuando pago solo trae total", async () => {
    obtenerPedido.mockResolvedValue({
      ...PEDIDO,
      pago: { total: 312.4 },
    });
    renderPage();

    expect(await screen.findByText("Pedido PED-2026-00002")).toBeDefined();
    expect(screen.queryByRole("region", { name: "Resumen de pago" })).toBeNull();
    expect(screen.getAllByText("S/ 312.40")).toHaveLength(1);
  });

  it("muestra el desglose parcial sin inventar el total", async () => {
    obtenerPedido.mockResolvedValue({
      ...PEDIDO,
      pago: { subtotal: 312.4, descuentoCupon: 20 },
    });
    renderPage();

    expect(await screen.findByText("Pedido PED-2026-00002")).toBeDefined();
    const resumen = screen.getByRole("region", { name: "Resumen de pago" });
    expect(within(resumen).getByText("Subtotal")).toBeDefined();
    expect(within(resumen).getByText("Descuento")).toBeDefined();
    expect(within(resumen).queryByText("Total")).toBeNull();
    expect(within(resumen).queryByText("Envío")).toBeNull();
  });

  it("omite descuento y envío cuando vienen en cero", async () => {
    obtenerPedido.mockResolvedValue({
      ...PEDIDO,
      pago: { subtotal: 312.4, descuentoCupon: 0, costoEnvio: 0, total: 312.4 },
    });
    renderPage();

    expect(await screen.findByText("Pedido PED-2026-00002")).toBeDefined();
    const resumen = screen.getByRole("region", { name: "Resumen de pago" });
    expect(within(resumen).getByText("Subtotal")).toBeDefined();
    expect(within(resumen).getByText("Total")).toBeDefined();
    expect(within(resumen).queryByText("Descuento")).toBeNull();
    expect(within(resumen).queryByText("Envío")).toBeNull();
  });

  it("no muestra el resumen de pago cuando el pedido no trae pago", async () => {
    obtenerPedido.mockResolvedValue({ ...PEDIDO, pago: undefined });
    renderPage();

    expect(await screen.findByText("Pedido PED-2026-00002")).toBeDefined();
    expect(screen.queryByRole("region", { name: "Resumen de pago" })).toBeNull();
    expect(screen.getByText("S/ 312.40")).toBeDefined();
  });

  it("no inventa el bloque de envío cuando el pedido no lo trae", async () => {
    obtenerPedido.mockResolvedValue({ ...PEDIDO, envio: null });
    renderPage(<p>Slot CSAT</p>);

    expect(await screen.findByText("Pedido PED-2026-00002")).toBeDefined();
    expect(screen.queryByText("Envío")).toBeNull();
  });

  it("ofrece reintentar cuando la consulta falla por red", async () => {
    obtenerPedido.mockRejectedValue(new Error("network down"));
    renderPage();

    expect(await screen.findByText("No pudimos consultar el pedido")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "REINTENTAR" }));
    await waitFor(() => expect(obtenerPedido).toHaveBeenCalledTimes(2));
  });

  it("muestra motivo de anulación por falta de stock y aviso de reembolso cuando el pedido está ANULADO con motivo de stock", async () => {
    obtenerPedido.mockResolvedValue({
      ...PEDIDO,
      estado: "ANULADO",
      estadoEtiqueta: "Anulado",
      motivoAnulacion: "STOCK_NO_DISPONIBLE",
      reembolso: "Si corresponde un reembolso, se procesará al medio de pago original.",
      historial: [
        { estado: "CREADO", etiqueta: "Pendiente de pago", fecha: "2026-11-02T10:00:00Z", completado: true },
        { estado: "ANULADO", etiqueta: "Anulado", motivo: "STOCK_NO_DISPONIBLE", fecha: "2026-11-02T10:05:00Z", completado: true },
      ],
    });
    renderPage();

    expect(await screen.findByText("Pedido PED-2026-00002")).toBeDefined();
    expect(screen.getByText(/Anulado el/)).toBeDefined();
    expect(screen.getAllByText("Anulado por falta de stock").length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByText(/El pedido fue anulado debido a que no hay stock disponible/i)
    ).toBeDefined();
    expect(
      screen.getByText("Si corresponde un reembolso, se procesará al medio de pago original.")
    ).toBeDefined();
    expect(screen.getByText("Motivo: Falta de stock")).toBeDefined();
    expect(screen.queryByText("Pago confirmado")).toBeNull();
    expect(screen.queryByText(/Slot CSAT/)).toBeNull();
  });

  it("muestra fallback neutro 'Anulado' cuando el pedido está ANULADO sin motivo ni reembolso", async () => {
    obtenerPedido.mockResolvedValue({
      ...PEDIDO,
      estado: "ANULADO",
      estadoEtiqueta: "Anulado",
      historial: [
        { estado: "CREADO", etiqueta: "Pendiente de pago", fecha: "2026-11-02T10:00:00Z", completado: true },
        { estado: "ANULADO", etiqueta: "Anulado", fecha: "2026-11-02T10:05:00Z", completado: true },
      ],
    });
    renderPage();

    expect(await screen.findByText("Pedido PED-2026-00002")).toBeDefined();
    expect(screen.getByText("El pedido fue anulado.")).toBeDefined();
    expect(screen.queryByText("Anulado por falta de stock")).toBeNull();
    expect(screen.queryByText("Reembolso")).toBeNull();
  });

  it("renderiza esqueleto accesible de carga mientras consulta el pedido", () => {
    obtenerPedido.mockReturnValue(new Promise(() => {}));
    renderPage();

    const loading = screen.getByRole("status", { name: "Cargando detalle del pedido" });
    expect(loading).toBeDefined();
    expect(screen.getByText("Cargando pedido…")).toBeDefined();
  });

  it("muestra mensaje de lista de productos vacía", async () => {
    obtenerPedido.mockResolvedValue({ ...PEDIDO, items: [] });
    renderPage();

    expect(await screen.findByText("Este pedido no tiene productos registrados.")).toBeDefined();
  });
});
