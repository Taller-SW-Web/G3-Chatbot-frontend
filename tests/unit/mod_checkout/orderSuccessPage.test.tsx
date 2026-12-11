// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement, type ReactNode } from "react";
import { OrderSuccessPage } from "@/modules/mod-checkout/ui/OrderSuccessPage";
import type { PedidoDetalleExito } from "@/modules/mod-checkout/domain/pedidoExito";
import { useChatStore } from "@/shared/auth/chatStore";
import { container } from "@/shared/di/container";

const navMock = vi.hoisted(() => ({ push: vi.fn(), query: "" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: navMock.push }),
  useSearchParams: () => new URLSearchParams(navMock.query),
}));

const detalleRemoto: PedidoDetalleExito = {
  pedidoId: "PED-REMOTO-1",
  estado: "PAGADO",
  estadoEtiqueta: "Pagado",
  total: 189.5,
  moneda: "PEN",
  items: [
    {
      productoId: "prod-1",
      sku: "SKU-CAS-1",
      descripcion: "Casaca Cortaviento",
      cantidad: 1,
      precioUnitario: 175,
    },
  ],
  envio: {
    destinatario: "Rosa Flores",
    direccion: "Calle Las Begonias 450",
    distrito: "San Isidro",
    costo: 14.5,
    plazoEstimadoDias: 1,
  },
  pago: { subtotal: 175, costoEnvio: 14.5, total: 189.5 },
};

function renderPage(cargarPedido?: (pedidoId: string) => Promise<PedidoDetalleExito>) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const envoltorio = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children);
  return render(createElement(OrderSuccessPage, { cargarPedido }), { wrapper: envoltorio });
}

describe("OrderSuccessPage: confirmación real sin datos demo (SPEC-16, SPEC-24)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    navMock.query = "";
    useChatStore.setState({
      cliente: null,
      ultimoPedido: null,
      accessToken: null,
    });
  });

  afterEach(cleanup);

  it("en incógnito sin pedido no muestra ID, total ni tarjeta, ni dispara valoración", () => {
    renderPage();

    expect(screen.getByTestId("pedido-no-encontrado")).toBeDefined();
    expect(screen.getByText("No se encontró información del pedido")).toBeDefined();
    expect(screen.queryByText(/PED-2026-00891/)).toBeNull();
    expect(screen.queryByText(/cliente\.demo@correo\.com/)).toBeNull();
    expect(screen.queryByText(/Total pagado/)).toBeNull();
    expect(screen.queryByTestId("rating-popup")).toBeNull();
    expect(screen.queryByText(/¡PEDIDO CONFIRMADO!/)).toBeNull();
  });

  it("con pedido confirmado real muestra orderId, total, tarjeta y habilita calificación", () => {
    useChatStore.setState({
      cliente: {
        id: "cli-1",
        nombreCompleto: "Rosa Flores",
        correo: "rosa@test.pe",
        celularVerificado: true,
      },
      ultimoPedido: {
        orderId: "PED-REAL-12345",
        nuevoEstado: "PAGADO",
        plazoEstimadoDias: 1,
        total: 189.5,
        subtotal: 175.0,
        costoEnvio: 14.5,
        lineas: [
          {
            nombre: "Casaca Cortaviento",
            cantidad: 1,
            precio: 175.0,
          },
        ],
        direccion: "Calle Las Begonias 450",
        distrito: "San Isidro",
        nombre: "Rosa Flores",
        tarjetaMarca: "Mastercard",
        tarjetaLast4: "5678",
        correoEnmascarado: "r***@test.pe",
      } as never,
    });

    renderPage();

    expect(screen.getByText("¡PEDIDO CONFIRMADO!")).toBeDefined();
    expect(screen.getByText(/PED-REAL-12345/)).toBeDefined();
    expect(screen.getByText(/Entrega estimada en 1 día hábil\./)).toBeDefined();
    expect(screen.getByText("S/ 189.50")).toBeDefined();
    expect(screen.getByText("Mastercard •••• 5678")).toBeDefined();
    expect(screen.getByText("Calle Las Begonias 450 · San Isidro")).toBeDefined();
    expect(screen.getByText(/Te enviaremos la confirmación a r\*\*\*@test\.pe/)).toBeDefined();
    expect(screen.queryByText(/PED-2026-00891/)).toBeNull();
    expect(screen.queryByText(/cliente\.demo@correo\.com/)).toBeNull();
  });

  it("con pago en proceso muestra 'PAGO RECIBIDO' antes del ACK (SPEC-14 :166,173)", () => {
    useChatStore.setState({
      cliente: { id: "cli-1", nombreCompleto: "Rosa", correo: "rosa@test.pe" },
      ultimoPedido: {
        orderId: "PED-PROC-999",
        estado: "PAGO_EN_PROCESO",
        plazoEstimadoDias: 2,
        total: 100,
        subtotal: 100,
        costoEnvio: 0,
        lineas: [{ nombre: "P1", cantidad: 1, precio: 100 }],
        tarjetaMarca: "Visa",
        tarjetaLast4: "1234",
      } as never,
    });

    renderPage();

    expect(screen.getByText("PAGO RECIBIDO")).toBeDefined();
    expect(screen.getByText(/Pago recibido\. Estamos confirmando tu pedido\.\.\./)).toBeDefined();
    expect(screen.getByText(/Entrega estimada en 2 días hábiles\./)).toBeDefined();
    expect(screen.queryByText(/¡PEDIDO CONFIRMADO!/)).toBeNull();
  });

  it("en incógnito permite volver a mis pedidos o seguir comprando con botones de ancho completo", () => {
    renderPage();

    const container = screen.getByTestId("pedido-no-encontrado");
    expect(container.className).toContain("items-center");

    const verPedidosBtn = screen.getByRole("button", { name: "VER MIS PEDIDOS" });
    const seguirComprandoBtn = screen.getByRole("button", { name: "SEGUIR COMPRANDO" });

    for (const btn of [verPedidosBtn, seguirComprandoBtn]) {
      expect(btn.className).toContain("wf-btn");
      expect(btn.className).toContain("w-full");
      expect(btn.className).toContain("whitespace-nowrap");
      expect(btn.className).not.toContain("max-w-xs");
    }

    expect(verPedidosBtn.className).toContain("bg-action-primary");
    expect(seguirComprandoBtn.className).toContain("bg-white");
    expect(seguirComprandoBtn.className).toContain("border-border-default");

    fireEvent.click(verPedidosBtn);
    expect(navMock.push).toHaveBeenCalledWith("/pedidos");

    fireEvent.click(seguirComprandoBtn);
    expect(navMock.push).toHaveBeenCalledWith("/");
  });

  it("con pedido permite ver estado, seguir comprando o calificar compra", () => {
    useChatStore.setState({
      cliente: { id: "cli-1", nombreCompleto: "Rosa", correo: "rosa@test.pe" },
      ultimoPedido: {
        orderId: "PED-1",
        total: 100,
        subtotal: 100,
        costoEnvio: 0,
        lineas: [{ nombre: "P1", cantidad: 1, precio: 100 }],
        tarjetaMarca: "Visa",
        tarjetaLast4: "1234",
      },
    });

    renderPage();

    fireEvent.click(screen.getByRole("button", { name: "VER ESTADO DEL PEDIDO" }));
    expect(navMock.push).toHaveBeenCalledWith("/pedido?pedidoId=PED-1");

    fireEvent.click(screen.getByRole("button", { name: "SEGUIR COMPRANDO" }));
    expect(navMock.push).toHaveBeenCalledWith("/");

    fireEvent.click(screen.getByText("Calificar mi compra"));
    expect(screen.getByText("Califica tu compra")).toBeDefined();
  });

  it("al recargar con pedidoId recupera el detalle del servidor y reconstruye el resumen", async () => {
    navMock.query = "pedidoId=PED-REMOTO-1";
    useChatStore.setState({
      cliente: { id: "cli-1", nombreCompleto: "Rosa Flores", correo: "rosa@test.pe" },
      accessToken: "jwt-de-prueba",
      ultimoPedido: null,
    });
    const cargarPedido = vi.fn().mockResolvedValue(detalleRemoto);

    renderPage(cargarPedido);

    expect(screen.getByTestId("pedido-cargando")).toBeDefined();

    await waitFor(() => expect(screen.getByText("¡PEDIDO CONFIRMADO!")).toBeDefined());
    expect(cargarPedido).toHaveBeenCalledTimes(1);
    expect(cargarPedido).toHaveBeenCalledWith("PED-REMOTO-1");
    expect(screen.getByText(/Pedido PED-REMOTO-1/)).toBeDefined();
    expect(screen.getByText("S/ 175.00")).toBeDefined();
    expect(screen.getByText("Calle Las Begonias 450 · San Isidro")).toBeDefined();
    expect(screen.getByText("Rosa Flores")).toBeDefined();
    expect(screen.getByText(/Entrega estimada en 1 día hábil\./)).toBeDefined();
    // El detalle del pedido no expone tarjeta: no se inventa.
    expect(screen.queryByText(/••••/)).toBeNull();
  });

  it("usa ultimoPedido en memoria cuando coincide con el pedidoId de la URL", () => {
    navMock.query = "pedidoId=PED-MEM-1";
    useChatStore.setState({
      cliente: { id: "cli-1", nombreCompleto: "Rosa", correo: "rosa@test.pe" },
      accessToken: "jwt-de-prueba",
      ultimoPedido: {
        orderId: "PED-MEM-1",
        nuevoEstado: "PAGADO",
        total: 120,
        subtotal: 120,
        costoEnvio: 0,
        lineas: [{ nombre: "P1", cantidad: 1, precio: 120 }],
        direccion: "Av. Siempre Viva 742",
        distrito: "Miraflores",
        nombre: "Rosa",
        tarjetaMarca: "Visa",
        tarjetaLast4: "4242",
      },
    });
    const cargarPedido = vi.fn().mockResolvedValue(detalleRemoto);

    renderPage(cargarPedido);

    expect(screen.getByText(/Pedido PED-MEM-1/)).toBeDefined();
    expect(screen.getAllByText("S/ 120.00").length).toBeGreaterThan(0);
    expect(cargarPedido).not.toHaveBeenCalled();
  });

  it("un pedidoId ajeno o inexistente muestra el estado vacío sin filtrar datos", async () => {
    navMock.query = "pedidoId=PED-AJENO-9";
    useChatStore.setState({
      cliente: { id: "cli-1", nombreCompleto: "Rosa", correo: "rosa@test.pe" },
      accessToken: "jwt-de-prueba",
      ultimoPedido: null,
    });
    const cargarPedido = vi.fn().mockRejectedValue({
      response: { status: 404, data: { code: "RECURSO_NO_ENCONTRADO" } },
    });

    renderPage(cargarPedido);

    await waitFor(() => expect(screen.getByText("No encontré ese pedido en tu cuenta")).toBeDefined());
    expect(screen.getByText("El pedido no existe o no pertenece a tu cuenta.")).toBeDefined();
    expect(screen.getByRole("button", { name: "IR A MIS PEDIDOS" })).toBeDefined();
    expect(screen.queryByText(/PED-AJENO-9/)).toBeNull();
    expect(screen.queryByText(/Total pagado/)).toBeNull();
    expect(cargarPedido).toHaveBeenCalledWith("PED-AJENO-9");
  });

  it("sin sesión no consulta el pedido y muestra el estado vacío", () => {
    navMock.query = "pedidoId=PED-SIN-SESION";
    useChatStore.setState({ ultimoPedido: null, accessToken: null });
    const cargarPedido = vi.fn().mockResolvedValue(detalleRemoto);

    renderPage(cargarPedido);

    expect(screen.getByTestId("pedido-no-encontrado")).toBeDefined();
    expect(cargarPedido).not.toHaveBeenCalled();
  });

  it("la recarga no repite el checkout ni el pago (RN-CHK-19)", async () => {
    navMock.query = "pedidoId=PED-REMOTO-1";
    useChatStore.setState({
      cliente: { id: "cli-1", nombreCompleto: "Rosa", correo: "rosa@test.pe" },
      accessToken: "jwt-de-prueba",
      ultimoPedido: null,
    });
    const iniciar = vi.spyOn(container.checkout, "iniciarCheckout");
    const pagar = vi.spyOn(container.checkout, "pagarCheckout");
    const cargarPedido = vi.fn().mockResolvedValue(detalleRemoto);

    renderPage(cargarPedido);
    await waitFor(() => expect(screen.getByText("¡PEDIDO CONFIRMADO!")).toBeDefined());

    expect(iniciar).not.toHaveBeenCalled();
    expect(pagar).not.toHaveBeenCalled();
    iniciar.mockRestore();
    pagar.mockRestore();
  });
});
