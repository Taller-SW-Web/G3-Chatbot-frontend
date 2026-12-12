// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { createElement } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CheckoutPage } from "@/modules/mod-checkout/ui/CheckoutPage";
import { clearLastCheckoutDocument } from "@/modules/mod-checkout/application/lastCheckoutDocument";
import { useChatStore } from "@/shared/auth/chatStore";

const navMock = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: navMock.push,
    replace: navMock.replace,
  }),
}));

const mockApi = {
  listarCarrito: vi.fn(),
  listarDireccionesGuardadas: vi.fn(),
  obtenerUltimoDocumento: vi.fn(),
  iniciarCheckout: vi.fn(),
  pagarCheckout: vi.fn(),
  // SPEC-12: la dirección se cotiza contra Despacho antes de confirmar.
  cotizarEnvio: vi.fn(),
  // SPEC-04: el checkout pide verificar el celular cuando el backend lo bloquea.
  solicitarOtpCelular: vi.fn(),
  verificarOtpCelular: vi.fn(),
};

vi.mock("@/shared/di/container", () => ({
  container: {
    carrito: {
      listarCarrito: (...args: unknown[]) => mockApi.listarCarrito(...args),
    },
    envio: {
      cotizarEnvio: (...args: unknown[]) => mockApi.cotizarEnvio(...args),
    },
    checkout: {
      listarDireccionesGuardadas: (...args: unknown[]) => mockApi.listarDireccionesGuardadas(...args),
      obtenerUltimoDocumento: (...args: unknown[]) => mockApi.obtenerUltimoDocumento(...args),
      iniciarCheckout: (...args: unknown[]) => mockApi.iniciarCheckout(...args),
      pagarCheckout: (...args: unknown[]) => mockApi.pagarCheckout(...args),
    },
    auth: {
      solicitarOtpCelular: (...args: unknown[]) => mockApi.solicitarOtpCelular(...args),
      verificarOtpCelular: (...args: unknown[]) => mockApi.verificarOtpCelular(...args),
    },
  },
}));

function resetStore() {
  useChatStore.setState({
    cliente: {
      id: "cli-1",
      nombreCompleto: "Diego Comprador",
      correo: "diego@test.pe",
      celularVerificado: true,
    },
    carrito: {
      lineas: [
        {
          item_id: "linea-1",
          sku: "SKU-ZAP-1",
          cantidad: 1,
          producto: {
            sku: "SKU-ZAP-1",
            nombre: "Zapatilla Runner",
            precio: 120.0,
            categoria: "Calzado",
            talla: "42",
            color: "Negro",
          },
        },
      ],
      subtotal: 120.0,
      count: 1,
    },
    ultimoPedido: null,
  });

  navMock.push.mockClear();
  navMock.replace.mockClear();
  clearLastCheckoutDocument();
  mockApi.listarDireccionesGuardadas.mockReset();
  mockApi.listarDireccionesGuardadas.mockResolvedValue([]);
  mockApi.obtenerUltimoDocumento.mockReset();
  mockApi.obtenerUltimoDocumento.mockResolvedValue(null);
  mockApi.iniciarCheckout.mockReset();
  mockApi.listarCarrito.mockReset();
  mockApi.listarCarrito.mockResolvedValue({
    lineas: [{ item_id: "linea-1", sku: "SKU-ZAP-1", nombre: "Zapatilla Runner", variante: "42 / Negro", cantidad: 1, precio: 120, disponible: true }],
    subtotal: 120,
    descuentos: [],
    total: 120,
    avisos: [],
  });
  mockApi.pagarCheckout.mockReset();
  mockApi.solicitarOtpCelular.mockReset();
  mockApi.solicitarOtpCelular.mockResolvedValue({
    enviado: true,
    celularEnmascarado: "+51 9****4321",
    expiraEn: new Date(Date.now() + 300_000).toISOString(),
  });
  mockApi.verificarOtpCelular.mockReset();
  mockApi.verificarOtpCelular.mockResolvedValue({
    celularVerificado: true,
    celularEnmascarado: "+51 9****4321",
  });
  mockApi.cotizarEnvio.mockReset();
  mockApi.cotizarEnvio.mockResolvedValue({
    coberturaDisponible: true,
    costoEnvio: 12.5,
    moneda: "PEN",
    plazoEstimadoDias: 1,
    distrito: "Miraflores",
  });
}

function llenarDireccionValida() {
  llenarDireccionSinDocumento();
  fireEvent.change(screen.getByLabelText("Número de documento"), {
    target: { value: "12345678" },
  });
}

/** RN-CHK-03: con destinatario, dirección y distrito ya se puede cotizar. */
function llenarDireccionSinDocumento() {
  fireEvent.change(screen.getByLabelText("Nombre completo"), {
    target: { value: "Diego Comprador" },
  });
  fireEvent.change(screen.getByLabelText("Dirección exacta"), {
    target: { value: "Av. Las Palmeras 123" },
  });
  fireEvent.change(screen.getByLabelText("Distrito de entrega"), {
    target: { value: "Miraflores" },
  });
}

function llenarTarjetaValida() {
  fireEvent.change(screen.getByPlaceholderText("Nombre del titular de la tarjeta"), {
    target: { value: "Diego Comprador" },
  });
  fireEvent.change(screen.getByPlaceholderText(/Número de tarjeta/i), {
    target: { value: "4111 1111 1111 1111" },
  });
  fireEvent.change(screen.getByPlaceholderText("MM/AA"), {
    target: { value: "12/28" },
  });
  fireEvent.change(screen.getByPlaceholderText(/CVV/i), {
    target: { value: "123" },
  });
}

/** El checkout cotiza el envío con React Query (SPEC-12): necesita su provider. */
function renderCheckout() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    createElement(
      QueryClientProvider,
      { client: queryClient },
      createElement(CheckoutPage)
    )
  );
}

describe("CheckoutPage (SPEC-14, H4-F3)", () => {
  beforeEach(resetStore);
  afterEach(cleanup);

  it("renderiza paso 1 con el total del servidor", async () => {
    renderCheckout();

    expect(screen.getByText("Paso 1 de 2")).toBeDefined();
    expect(screen.getByText("Total a pagar:")).toBeDefined();
    expect(await screen.findByText("Continuar al pago · S/ 120.00")).toBeDefined();
    expect(screen.getByText("Completa la dirección y el documento para continuar.")).toBeDefined();
  });

  it("incluye el descuento del carrito del servidor y la cotización de envío", async () => {
    mockApi.listarCarrito.mockResolvedValueOnce({
      lineas: [{ item_id: "linea-1", sku: "SKU-ZAP-1", nombre: "Zapatilla Runner", cantidad: 1, precio: 229, disponible: true }],
      subtotal: 229,
      descuentos: [{ nombre: "Cupón", monto: 40 }],
      total: 189,
      avisos: [],
    });
    renderCheckout();
    expect(await screen.findByText("Continuar al pago · S/ 189.00")).toBeDefined();
    llenarDireccionValida();
    expect(await screen.findByText("Continuar al pago · S/ 201.50")).toBeDefined();
    expect(screen.getByText("S/ 201.50")).toBeDefined();
  });

  it("muestra el cupón aplicado en solo lectura con enlace Cambiar (SPEC-13 Req. 6)", async () => {
    mockApi.listarCarrito.mockResolvedValueOnce({
      lineas: [{ item_id: "linea-1", sku: "SKU-ZAP-1", nombre: "Zapatilla Runner", cantidad: 1, precio: 229, disponible: true }],
      subtotal: 229,
      descuentos: [{ nombre: "Cupón RUN10", monto: 30 }],
      total: 199,
      avisos: [],
    });
    renderCheckout();

    const cupon = await screen.findByTestId("cupon-checkout");
    expect(cupon.textContent).toContain("RUN10");
    expect(cupon.textContent).toContain("-S/ 30.00");
    const cambiar = screen.getByRole("link", { name: "Cambiar" });
    expect(cambiar.getAttribute("href")).toBe("/carrito");
    // No hay campo ni acción para aplicar/quitar el cupón desde el checkout.
    expect(screen.queryByRole("textbox", { name: /cupón/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /aplicar cupón/i })).toBeNull();
  });

  it("rotula el cupón con su código y solo su monto, sin duplicar 'Cupón'", async () => {
    mockApi.listarCarrito.mockResolvedValueOnce({
      lineas: [{ item_id: "linea-1", sku: "SKU-ZAP-1", nombre: "Zapatilla Runner", cantidad: 1, precio: 229, disponible: true }],
      subtotal: 229,
      descuentos: [
        { nombre: "Ofertas", monto: 49.1, tipo: "PROMOCION" },
        { nombre: "Cupón CATALOGO10", monto: 17.99, tipo: "CUPON" },
      ],
      total: 161.91,
      avisos: [],
    });
    renderCheckout();
    const cupon = await screen.findByTestId("cupon-checkout");
    expect(cupon.textContent).toContain("Cupón aplicado: CATALOGO10 · -S/ 17.99");
    expect(cupon.textContent).not.toContain("Cupón Cupón");
    expect(cupon.textContent).not.toContain("49.10");
  });

  it("no muestra el bloque de cupón cuando el carrito no trae uno aplicado", async () => {
    renderCheckout();
    await screen.findByText("Continuar al pago · S/ 120.00");
    expect(screen.queryByTestId("cupon-checkout")).toBeNull();
  });

  it("desactiva el avance y descarta la cotización si la dirección deja de ser válida", async () => {
    renderCheckout();
    llenarDireccionValida();
    const button = screen.getByRole("button", { name: /Continuar al pago/i });
    await waitFor(() => expect(button.hasAttribute("disabled")).toBe(false));

    fireEvent.change(screen.getByLabelText("Dirección exacta"), { target: { value: "" } });
    await waitFor(() => expect(button.hasAttribute("disabled")).toBe(true));
    expect(screen.getByText("Envío: se calcula al elegir la dirección")).toBeDefined();
    expect(screen.getByText("Completa la dirección y el documento para continuar.")).toBeDefined();
  });

  it("cotiza el envío con la dirección completa aunque falte el documento (RN-CHK-03)", async () => {
    renderCheckout();
    llenarDireccionSinDocumento();

    await waitFor(() =>
      expect(mockApi.cotizarEnvio).toHaveBeenCalledWith(
        expect.objectContaining({
          destinatario: "Diego Comprador",
          direccion: "Av. Las Palmeras 123",
          distrito: "Miraflores",
        })
      )
    );
    expect(await screen.findByText(/Envío a Miraflores: S\/ 12\.50/)).toBeDefined();

    const btn = screen.getByRole("button", { name: /Continuar al pago/i });
    await waitFor(() => expect(btn.hasAttribute("disabled")).toBe(true));
    expect(screen.getByText("Completa el documento del comprobante para continuar.")).toBeDefined();
    // El error del documento solo aparece cuando el campo fue tocado.
    expect(screen.queryByText("El DNI tiene 8 dígitos")).toBeNull();

    // El documento sigue condicionando "Continuar al pago".
    fireEvent.change(screen.getByLabelText("Número de documento"), { target: { value: "12345678" } });
    await waitFor(() => expect(btn.hasAttribute("disabled")).toBe(false));

    fireEvent.change(screen.getByLabelText("Número de documento"), { target: { value: "" } });
    await waitFor(() => expect(btn.hasAttribute("disabled")).toBe(true));
  });

  it("recotiza al cambiar de distrito (RN-CHK-09)", async () => {
    renderCheckout();
    llenarDireccionSinDocumento();
    await waitFor(() =>
      expect(mockApi.cotizarEnvio).toHaveBeenCalledWith(
        expect.objectContaining({ distrito: "Miraflores" })
      )
    );

    mockApi.cotizarEnvio.mockResolvedValueOnce({
      coberturaDisponible: true,
      costoEnvio: 15,
      moneda: "PEN",
      plazoEstimadoDias: 2,
      distrito: "Barranco",
    });
    fireEvent.change(screen.getByLabelText("Distrito de entrega"), {
      target: { value: "Barranco" },
    });

    await waitFor(() =>
      expect(mockApi.cotizarEnvio).toHaveBeenLastCalledWith(
        expect.objectContaining({ distrito: "Barranco" })
      )
    );
    expect(await screen.findByText(/Envío a Barranco: S\/ 15\.00/)).toBeDefined();
  });

  it("un distrito sin cobertura muestra el aviso de RN-CHK-06 y bloquea el pago", async () => {
    mockApi.cotizarEnvio.mockRejectedValueOnce({
      response: { status: 422, data: { code: "SIN_COBERTURA", distrito: "Barranco" } },
    });

    renderCheckout();
    llenarDireccionSinDocumento();
    fireEvent.change(screen.getByLabelText("Distrito de entrega"), {
      target: { value: "Barranco" },
    });

    const aviso = await screen.findByTestId("aviso-sin-cobertura");
    expect(aviso.textContent).toContain("Aún no llegamos a Barranco");
    expect(aviso.textContent).toContain("Prueba con otro distrito");
    expect(screen.queryByText(/No pudimos calcular el envío/)).toBeNull();
    expect(screen.queryByText(/Envío: se calcula al elegir la dirección/)).toBeNull();

    // Ni con un documento válido se habilita el pago.
    fireEvent.change(screen.getByLabelText("Número de documento"), { target: { value: "12345678" } });
    const btn = screen.getByRole("button", { name: /Continuar al pago/i });
    await waitFor(() => expect(btn.hasAttribute("disabled")).toBe(true));
    expect(mockApi.iniciarCheckout).not.toHaveBeenCalled();
  });

  it("una cotización sin cobertura (200) también avisa y bloquea el pago", async () => {
    mockApi.cotizarEnvio.mockResolvedValueOnce({
      coberturaDisponible: false,
      costoEnvio: 0,
      moneda: "PEN",
      plazoEstimadoDias: 0,
      distrito: "Barranco",
    });

    renderCheckout();
    llenarDireccionSinDocumento();
    fireEvent.change(screen.getByLabelText("Distrito de entrega"), {
      target: { value: "Barranco" },
    });

    expect((await screen.findByTestId("aviso-sin-cobertura")).textContent).toContain(
      "Aún no llegamos a Barranco"
    );
    fireEvent.change(screen.getByLabelText("Número de documento"), { target: { value: "12345678" } });
    const btn = screen.getByRole("button", { name: /Continuar al pago/i });
    await waitFor(() => expect(btn.hasAttribute("disabled")).toBe(true));
  });

  it("ofrece los 50 distritos del ubigeo en el selector (RN-CHK-03)", () => {
    renderCheckout();
    const select = screen.getByLabelText("Distrito de entrega") as HTMLSelectElement;
    expect(select.querySelectorAll("option")).toHaveLength(51);
    expect(screen.getByRole("option", { name: "Barranco" })).toBeDefined();
    expect(screen.getByRole("option", { name: "Ventanilla" })).toBeDefined();
  });

  it("permite reintentar si falla la consulta del total", async () => {
    mockApi.listarCarrito.mockRejectedValueOnce(new Error("Sin conexión"));
    renderCheckout();
    expect(await screen.findByText("Total no disponible")).toBeDefined();
    expect(screen.getByText(/No pudimos obtener el total del carrito/)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Continuar al pago · S/ 120.00")).toBeDefined();
  });

  it("inicia checkout en backend al confirmar dirección y avanza al paso 2", async () => {
    mockApi.iniciarCheckout.mockResolvedValueOnce({
      id: "chk-uuid-1",
      cartId: "cart-uuid-1",
      status: "PENDING_PAYMENT",
      total: 132.5,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      intentosRestantes: 3,
      summary: {},
    });

    renderCheckout();

    llenarDireccionValida();

    const submitBtn = screen.getByRole("button", { name: /Continuar al pago/i });
    await waitFor(() => {
      expect(submitBtn.hasAttribute("disabled")).toBe(false);
    });

    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mockApi.iniciarCheckout).toHaveBeenCalled();
      expect(mockApi.iniciarCheckout).toHaveBeenCalledWith(
        expect.objectContaining({
          direccion: expect.objectContaining({ distrito: "Miraflores" }),
          contacto: expect.objectContaining({ email: "diego@test.pe" }),
        }),
        expect.any(String)
      );
      // The server computes lines and amounts: none of them may be sent.
      const body = mockApi.iniciarCheckout.mock.calls[0][0];
      expect(Object.keys(body).sort()).toEqual(["contacto", "direccion"]);
      for (const k of ["lineas", "subtotal", "costoEnvio", "descuento", "total"]) {
        expect(body).not.toHaveProperty(k);
      }
      expect(screen.getByText("Paso 2 de 2")).toBeDefined();
      expect(screen.getByText(/Pago simulado – entorno académico/i)).toBeDefined();
      expect(screen.getByText(/Intentos 3\/3/i)).toBeDefined();
    });
  });

  it("omite contacto.email cuando el correo del cliente está vacío", async () => {
    useChatStore.setState((state) => ({ cliente: { ...state.cliente!, correo: "  " } }));
    mockApi.iniciarCheckout.mockResolvedValueOnce({
      id: "chk-uuid-1",
      total: 132.5,
      intentosRestantes: 3,
      summary: {},
    });

    renderCheckout();
    llenarDireccionValida();
    const submitBtn = screen.getByRole("button", { name: /Continuar al pago/i });
    await waitFor(() => expect(submitBtn.hasAttribute("disabled")).toBe(false));
    fireEvent.click(submitBtn);

    await waitFor(() => expect(mockApi.iniciarCheckout).toHaveBeenCalled());
    expect(mockApi.iniciarCheckout.mock.calls[0][0].contacto).not.toHaveProperty("email");
  });

  it("completa pago aprobado con tarjeta de prueba y redirige a /exito", async () => {
    mockApi.iniciarCheckout.mockResolvedValueOnce({
      id: "chk-uuid-1",
      cartId: "cart-uuid-1",
      status: "PENDING_PAYMENT",
      total: 132.5,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      intentosRestantes: 3,
      summary: {},
    });

    mockApi.pagarCheckout.mockResolvedValueOnce({
      id: "att-uuid-1",
      checkoutId: "chk-uuid-1",
      orderId: "PED-REAL-1",
      resultado: "APROBADO",
      marca: "VISA",
      ultimos4: "1111",
      monto: 132.5,
      idTransaccion: "SIM-12345",
    });

    renderCheckout();

    // Avanzar a paso 2
    llenarDireccionValida();

    const confirmarBtn = screen.getByRole("button", { name: /Continuar al pago/i });
    await waitFor(() => expect(confirmarBtn.hasAttribute("disabled")).toBe(false));
    fireEvent.click(confirmarBtn);

    await waitFor(() => expect(screen.getByText("Paso 2 de 2")).toBeDefined());

    // Llenar tarjeta
    fireEvent.change(screen.getByPlaceholderText("Nombre del titular de la tarjeta"), {
      target: { value: "Diego Comprador" },
    });
    fireEvent.change(screen.getByPlaceholderText(/Número de tarjeta/i), {
      target: { value: "4111 1111 1111 1111" },
    });
    fireEvent.change(screen.getByPlaceholderText("MM/AA"), {
      target: { value: "12/28" },
    });
    fireEvent.change(screen.getByPlaceholderText(/CVV/i), {
      target: { value: "123" },
    });

    const pagarBtn = screen.getByRole("button", { name: /PAGAR S\//i });
    await waitFor(() => expect(pagarBtn.hasAttribute("disabled")).toBe(false));

    fireEvent.click(pagarBtn);

    await waitFor(() => {
      expect(mockApi.pagarCheckout).toHaveBeenCalledWith(
        "chk-uuid-1",
        expect.objectContaining({
          numeroTarjeta: "4111111111111111",
          titular: "Diego Comprador",
          vencimiento: "12/28",
          cvv: "123",
        }),
        expect.any(String)
      );
      expect(navMock.push).toHaveBeenCalledWith("/exito?pedidoId=PED-REAL-1");
      expect(useChatStore.getState().ultimoPedido).not.toBeNull();
    });
  });

  it("muestra error y descuenta intentos al recibir 402 PAGO_RECHAZADO", async () => {
    mockApi.iniciarCheckout.mockResolvedValueOnce({
      id: "chk-uuid-2",
      cartId: "cart-uuid-2",
      status: "PENDING_PAYMENT",
      total: 132.5,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      intentosRestantes: 3,
      summary: {},
    });

    const rejectedError = {
      response: {
        status: 402,
        data: {
          code: "PAGO_RECHAZADO",
          motivo: "FONDOS_INSUFICIENTES",
          intentosRestantes: 2,
          detail: "Tu tarjeta fue rechazada por fondos insuficientes.",
        },
      },
    };
    mockApi.pagarCheckout.mockRejectedValueOnce(rejectedError);

    renderCheckout();

    // Paso 1 -> 2
    llenarDireccionValida();

    const confirmarBtn = screen.getByRole("button", { name: /Continuar al pago/i });
    await waitFor(() => expect(confirmarBtn.hasAttribute("disabled")).toBe(false));
    fireEvent.click(confirmarBtn);

    await waitFor(() => expect(screen.getByText("Paso 2 de 2")).toBeDefined());

    // Tarjeta con fondos insuficientes
    fireEvent.change(screen.getByPlaceholderText("Nombre del titular de la tarjeta"), {
      target: { value: "Diego Comprador" },
    });
    fireEvent.change(screen.getByPlaceholderText(/Número de tarjeta/i), {
      target: { value: "4000 0000 0000 0002" },
    });
    fireEvent.change(screen.getByPlaceholderText("MM/AA"), {
      target: { value: "12/28" },
    });
    fireEvent.change(screen.getByPlaceholderText(/CVV/i), {
      target: { value: "123" },
    });

    const pagarBtn = screen.getByRole("button", { name: /PAGAR S\//i });
    await waitFor(() => expect(pagarBtn.hasAttribute("disabled")).toBe(false));

    fireEvent.click(pagarBtn);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeDefined();
      expect(screen.getByText(/fondos insuficientes/i)).toBeDefined();
      expect(screen.getByText(/Intentos 2\/3/i)).toBeDefined();
    });
  });

  it("bloquea el avance y muestra error si iniciarCheckout falla en el servidor (PR #33 crítico 1)", async () => {
    mockApi.iniciarCheckout.mockRejectedValueOnce({
      response: {
        status: 500,
        data: { detail: "Error interno al crear sesión de checkout" },
      },
    });

    renderCheckout();

    llenarDireccionValida();

    const confirmarBtn = screen.getByRole("button", { name: /Continuar al pago/i });
    await waitFor(() => expect(confirmarBtn.hasAttribute("disabled")).toBe(false));
    fireEvent.click(confirmarBtn);

    await waitFor(() => {
      // Debe mantenerse en Paso 1 de 2
      expect(screen.getByText("Paso 1 de 2")).toBeDefined();
      // Debe mostrar el error en pantalla
      expect(screen.getByRole("alert")).toBeDefined();
      expect(screen.getByText(/Error interno al crear sesión de checkout/i)).toBeDefined();
      // No debe avanzar a paso 2
      expect(screen.queryByText("Paso 2 de 2")).toBeNull();
    });
  });

  it("muestra el summary del 409 CARRITO_DESACTUALIZADO y pide confirmar de nuevo", async () => {
    mockApi.iniciarCheckout.mockRejectedValueOnce({
      response: {
        status: 409,
        data: {
          code: "CARRITO_DESACTUALIZADO",
          summary: {
            lineas: [{ sku: "SKU-ZAP-1", cantidad: 1, precioUnitario: 110 }],
            subtotal: 110,
            descuento: 10,
            costoEnvio: 12.5,
            total: 112.5,
          },
        },
      },
    });

    renderCheckout();
    llenarDireccionValida();
    const btn = screen.getByRole("button", { name: /Continuar al pago/i });
    await waitFor(() => expect(btn.hasAttribute("disabled")).toBe(false));
    fireEvent.click(btn);

    await waitFor(() => {
      expect(screen.getByTestId("resumen-actualizado")).toBeDefined();
      expect(screen.getByText("Total: S/ 112.50")).toBeDefined();
      expect(screen.getByText(/confirma nuevamente/i)).toBeDefined();
      expect(screen.getByText("Paso 1 de 2")).toBeDefined();
    });
  });

  it("muestra mensaje ante 422 SIN_COBERTURA", async () => {
    mockApi.iniciarCheckout.mockRejectedValueOnce({
      response: { status: 422, data: { code: "SIN_COBERTURA" } },
    });

    renderCheckout();
    llenarDireccionValida();
    const btn = screen.getByRole("button", { name: /Continuar al pago/i });
    await waitFor(() => expect(btn.hasAttribute("disabled")).toBe(false));
    fireEvent.click(btn);

    await waitFor(() => expect(screen.getByText(/cobertura de envío/i)).toBeDefined());
  });

  it("reutiliza la Idempotency-Key al reintentar el mismo envío", async () => {
    mockApi.iniciarCheckout.mockRejectedValueOnce({ response: { status: 503, data: {} } });
    mockApi.iniciarCheckout.mockResolvedValueOnce({
      id: "chk-uuid-1",
      total: 132.5,
      intentosRestantes: 3,
      summary: {},
    });

    renderCheckout();
    llenarDireccionValida();
    const btn = screen.getByRole("button", { name: /Continuar al pago/i });
    await waitFor(() => expect(btn.hasAttribute("disabled")).toBe(false));
    fireEvent.click(btn);
    await waitFor(() => expect(screen.getByRole("alert")).toBeDefined());

    fireEvent.click(screen.getByRole("button", { name: /Continuar al pago/i }));
    await waitFor(() => expect(mockApi.iniciarCheckout).toHaveBeenCalledTimes(2));

    const [first, second] = mockApi.iniciarCheckout.mock.calls;
    expect(first[1]).toEqual(expect.any(String));
    expect(second[1]).toBe(first[1]);
  });

  it("muestra el detalle por línea del 409 CARRITO_DESACTUALIZADO y permite volver al carrito", async () => {
    mockApi.iniciarCheckout.mockRejectedValueOnce({
      response: {
        status: 409,
        data: {
          code: "CARRITO_DESACTUALIZADO",
          lineas: [
            { sku: "SKU-ZAP-1", nombre: "Zapatilla Runner", motivo: "AGOTADO" },
            { sku: "SKU-POLO-2", nombre: "Polo Inka", motivo: "STOCK_INSUFICIENTE" },
          ],
        },
      },
    });

    renderCheckout();
    llenarDireccionValida();
    const btn = screen.getByRole("button", { name: /Continuar al pago/i });
    await waitFor(() => expect(btn.hasAttribute("disabled")).toBe(false));
    fireEvent.click(btn);

    expect(await screen.findByTestId("detalle-stock")).toBeDefined();
    expect(screen.getByText("Zapatilla Runner se agotó mientras elegías")).toBeDefined();
    expect(screen.getByText("Polo Inka ya no tiene stock suficiente")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "VOLVER AL CARRITO" }));
    expect(navMock.push).toHaveBeenCalledWith("/carrito");
  });

  it("guarda accionPendiente y muestra el OTP ante 403 CELULAR_NO_VERIFICADO", async () => {
    mockApi.iniciarCheckout.mockRejectedValueOnce({
      response: { status: 403, data: { code: "CELULAR_NO_VERIFICADO" } },
    });
    mockApi.iniciarCheckout.mockResolvedValueOnce({
      id: "chk-otp",
      total: 132.5,
      intentosRestantes: 3,
      summary: {},
    });

    renderCheckout();
    llenarDireccionValida();
    const btn = screen.getByRole("button", { name: /Continuar al pago/i });
    await waitFor(() => expect(btn.hasAttribute("disabled")).toBe(false));
    fireEvent.click(btn);

    expect(await screen.findByTestId("checkout-otp-celular")).toBeDefined();
    expect(useChatStore.getState().accionPendiente).toBe("INICIAR_CHECKOUT");

    fireEvent.click(screen.getByRole("button", { name: "ENVIAR CÓDIGO" }));
    await screen.findByText("Ingresa el código de 6 dígitos");
    fireEvent.change(screen.getByLabelText("Código de verificación"), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "VERIFICAR" }));

    await waitFor(() => expect(mockApi.iniciarCheckout).toHaveBeenCalledTimes(2));
    expect(mockApi.verificarOtpCelular).toHaveBeenCalledWith("123456");
    expect(useChatStore.getState().accionPendiente).toBeNull();
    expect(screen.getByText("Paso 2 de 2")).toBeDefined();
  });

  it("muestra el correo verificado de la cuenta como contacto de compra", () => {
    renderCheckout();

    const contacto = screen.getByTestId("contacto-compra");
    expect(contacto.textContent).toContain("Contacto de compra");
    expect(contacto.textContent).toContain("diego@test.pe");
    expect(contacto.textContent).toContain("Verificado");
  });

  it("ante 403 CONTACTO_NO_VERIFICADO muestra el error y no abre el OTP del celular", async () => {
    mockApi.iniciarCheckout.mockRejectedValueOnce({
      response: { status: 403, data: { code: "CONTACTO_NO_VERIFICADO" } },
    });

    renderCheckout();
    llenarDireccionValida();
    const btn = screen.getByRole("button", { name: /Continuar al pago/i });
    await waitFor(() => expect(btn.hasAttribute("disabled")).toBe(false));
    fireEvent.click(btn);

    expect(
      await screen.findByText("No pudimos confirmar tu correo. Revisa tu cuenta o inténtalo de nuevo.")
    ).toBeDefined();
    expect(screen.queryByTestId("checkout-otp-celular")).toBeNull();
    expect(screen.getByText("Paso 1 de 2")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "IR A MI CUENTA" }));
    expect(navMock.push).toHaveBeenCalledWith("/cuenta");
  });

  it("ante 403 CONTACTO_NO_VERIFICADO con SEGURIDAD_NO_DISPONIBLE pide reintentar", async () => {
    mockApi.iniciarCheckout.mockRejectedValueOnce({
      response: {
        status: 403,
        data: { code: "CONTACTO_NO_VERIFICADO", motivo: "SEGURIDAD_NO_DISPONIBLE" },
      },
    });

    renderCheckout();
    llenarDireccionValida();
    const btn = screen.getByRole("button", { name: /Continuar al pago/i });
    await waitFor(() => expect(btn.hasAttribute("disabled")).toBe(false));
    fireEvent.click(btn);

    expect(
      await screen.findByText(
        "No pudimos confirmar tu contacto ahora. Inténtalo de nuevo en unos minutos."
      )
    ).toBeDefined();
    expect(screen.queryByTestId("checkout-otp-celular")).toBeNull();
  });

  it("ante 403 CONTACTO_NO_VERIFICADO sin teléfono pide agregarlo en Mi cuenta", async () => {
    mockApi.iniciarCheckout.mockRejectedValueOnce({
      response: {
        status: 403,
        data: { code: "CONTACTO_NO_VERIFICADO", motivo: "SIN_TELEFONO_ENTREGA" },
      },
    });

    renderCheckout();
    llenarDireccionValida();
    const btn = screen.getByRole("button", { name: /Continuar al pago/i });
    await waitFor(() => expect(btn.hasAttribute("disabled")).toBe(false));
    fireEvent.click(btn);

    expect(
      await screen.findByText(
        "Para entregar a domicilio necesitamos un teléfono en tu cuenta. Agrégalo en Mi cuenta y vuelve a intentar."
      )
    ).toBeDefined();
    expect(screen.queryByTestId("checkout-otp-celular")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "IR A MI CUENTA" }));
    expect(navMock.push).toHaveBeenCalledWith("/cuenta");
  });

  it("resetea el aviso de contacto al reintentar y avanza al paso 2", async () => {
    mockApi.iniciarCheckout.mockRejectedValueOnce({
      response: { status: 403, data: { code: "CONTACTO_NO_VERIFICADO" } },
    });
    mockApi.iniciarCheckout.mockResolvedValueOnce({
      id: "chk-contacto-ok",
      total: 132.5,
      intentosRestantes: 3,
      summary: {},
    });

    renderCheckout();
    llenarDireccionValida();
    const btn = screen.getByRole("button", { name: /Continuar al pago/i });
    await waitFor(() => expect(btn.hasAttribute("disabled")).toBe(false));
    fireEvent.click(btn);

    await screen.findByRole("button", { name: "IR A MI CUENTA" });
    fireEvent.click(btn);

    await waitFor(() => expect(screen.getByText("Paso 2 de 2")).toBeDefined());
    expect(screen.queryByRole("button", { name: "IR A MI CUENTA" })).toBeNull();
  });

  it("envía guardarDireccion solo cuando el cliente marca la casilla", async () => {
    mockApi.iniciarCheckout.mockResolvedValueOnce({
      id: "chk-guardar",
      total: 132.5,
      intentosRestantes: 3,
      summary: {},
    });

    renderCheckout();
    fireEvent.click(screen.getByLabelText(/Guardar esta dirección/));
    llenarDireccionValida();
    const btn = screen.getByRole("button", { name: /Continuar al pago/i });
    await waitFor(() => expect(btn.hasAttribute("disabled")).toBe(false));
    fireEvent.click(btn);

    await waitFor(() => expect(mockApi.iniciarCheckout).toHaveBeenCalled());
    expect(mockApi.iniciarCheckout.mock.calls[0][0]).toMatchObject({ guardarDireccion: true });
  });

  it("pago sin orderId muestra error y no navega a /exito", async () => {
    mockApi.iniciarCheckout.mockResolvedValueOnce({
      id: "chk-sin-order-id",
      total: 132.5,
      intentosRestantes: 3,
      summary: {},
    });
    mockApi.pagarCheckout.mockResolvedValueOnce({
      id: "pay-1",
      checkoutId: "chk-sin-order-id",
      resultado: "APROBADO",
      monto: 132.5,
      marca: "Visa",
      ultimos4: "4242",
      // sin orderId
    });

    renderCheckout();
    llenarDireccionValida();
    const btn = screen.getByRole("button", { name: /Continuar al pago/i });
    await waitFor(() => expect(btn.hasAttribute("disabled")).toBe(false));
    fireEvent.click(btn);

    await screen.findByText("Paso 2 de 2");
    llenarTarjetaValida();

    const btnPagar = screen.getByRole("button", { name: /PAGAR/i });
    await waitFor(() => expect(btnPagar.hasAttribute("disabled")).toBe(false));
    fireEvent.click(btnPagar);

    expect(
      await screen.findByText("No se pudo obtener el identificador del pedido confirmado.")
    ).toBeDefined();
    expect(navMock.push.mock.calls.some(([ruta]) => String(ruta).startsWith("/exito"))).toBe(false);
  });

  it("timer agotado o 410: 'Volver a intentar' crea nuevo checkout y reinicia", async () => {
    mockApi.iniciarCheckout.mockResolvedValueOnce({
      id: "chk-vencido",
      total: 132.5,
      intentosRestantes: 3,
      summary: {},
    });
    mockApi.pagarCheckout.mockRejectedValueOnce({
      response: { status: 410, data: { code: "CHECKOUT_EXPIRADO" } },
    });
    mockApi.iniciarCheckout.mockResolvedValueOnce({
      id: "chk-nuevo",
      total: 132.5,
      intentosRestantes: 3,
      summary: {},
    });

    renderCheckout();
    llenarDireccionValida();
    const btn = screen.getByRole("button", { name: /Continuar al pago/i });
    await waitFor(() => expect(btn.hasAttribute("disabled")).toBe(false));
    fireEvent.click(btn);

    await screen.findByText("Paso 2 de 2");
    llenarTarjetaValida();

    const btnPagar = screen.getByRole("button", { name: /PAGAR/i });
    await waitFor(() => expect(btnPagar.hasAttribute("disabled")).toBe(false));
    fireEvent.click(btnPagar);

    expect(
      await screen.findByText("El checkout ha vencido hace más de 15 minutos. Tu carrito sigue guardado.")
    ).toBeDefined();

    const btnReintentar = screen.getByTestId("btn-reintentar-checkout");
    fireEvent.click(btnReintentar);

    await waitFor(() => expect(mockApi.iniciarCheckout).toHaveBeenCalledTimes(2));
    expect(screen.queryByTestId("btn-reintentar-checkout")).toBeNull();
  });

  it("permite modificar dirección desde el paso 2 y volver al paso 1", async () => {
    mockApi.iniciarCheckout.mockResolvedValueOnce({
      id: "chk-uuid-mod",
      cartId: "cart-uuid-1",
      status: "PENDING_PAYMENT",
      total: 132.5,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      intentosRestantes: 3,
      summary: {},
    });

    renderCheckout();
    llenarDireccionValida();
    const btn = screen.getByRole("button", { name: /Continuar al pago/i });
    await waitFor(() => expect(btn.hasAttribute("disabled")).toBe(false));
    fireEvent.click(btn);

    await screen.findByText("Paso 2 de 2");
    const volverBtn = screen.getByRole("button", { name: "VOLVER" });
    fireEvent.click(volverBtn);

    expect(await screen.findByRole("button", { name: /Continuar al pago/i })).toBeDefined();
    expect(screen.getByText("Paso 1 de 2")).toBeDefined();
  });

  it("prellena la dirección guardada desde GET /direcciones y el último documento en la segunda compra (#248)", async () => {
    mockApi.iniciarCheckout.mockResolvedValueOnce({
      id: "chk-uuid-1ra",
      cartId: "cart-uuid-1",
      status: "PENDING_PAYMENT",
      total: 132.5,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      intentosRestantes: 3,
      summary: {},
    });

    const first = renderCheckout();
    llenarDireccionValida();
    const btn1 = screen.getByRole("button", { name: /Continuar al pago/i });
    await waitFor(() => expect(btn1.hasAttribute("disabled")).toBe(false));
    fireEvent.click(btn1);
    await screen.findByText("Paso 2 de 2");
    first.unmount();

    // Segunda compra: el backend devuelve la dirección guardada
    mockApi.listarDireccionesGuardadas.mockResolvedValueOnce([
      {
        id: "dir-saved-1",
        etiqueta: "Casa",
        destinatario: "Diego Comprador",
        direccion: "Av. Larco 1234, dpto. 502",
        distrito: "Miraflores",
        referencia: "Frente al parque",
        predeterminada: true,
      },
    ]);

    renderCheckout();

    await waitFor(() => {
      expect((screen.getByLabelText("Dirección exacta") as HTMLInputElement).value).toBe(
        "Av. Larco 1234, dpto. 502"
      );
      expect((screen.getByLabelText("Distrito de entrega") as HTMLSelectElement).value).toBe("Miraflores");
      expect((screen.getByLabelText("Número de documento") as HTMLInputElement).value).toBe("12345678");
    });
    expect(screen.getByTestId("aviso-direccion-guardada")).toBeDefined();
    expect(screen.queryByText("Dirección exacta requerida")).toBeNull();
    expect(screen.queryByText("El DNI tiene 8 dígitos")).toBeNull();
  });

  it("mantiene el formulario vacío sin bloquear la compra si falla GET /direcciones (#248)", async () => {
    mockApi.listarDireccionesGuardadas.mockRejectedValueOnce(new Error("Seguridad 503"));

    renderCheckout();

    expect(await screen.findByText("Continuar al pago · S/ 120.00")).toBeDefined();
    expect((screen.getByLabelText("Dirección exacta") as HTMLInputElement).value).toBe("");
    expect(screen.queryByTestId("aviso-direccion-guardada")).toBeNull();
    expect(screen.queryByText("Dirección exacta requerida")).toBeNull();

    llenarDireccionValida();
    const btn = screen.getByRole("button", { name: /Continuar al pago/i });
    await waitFor(() => expect(btn.hasAttribute("disabled")).toBe(false));
  });

  it("prellena el documento de la última compra completada tras recargar (RN-CHK-02)", async () => {
    mockApi.obtenerUltimoDocumento.mockResolvedValueOnce({ tipo: "DNI", numero: "72458912" });

    renderCheckout();

    await waitFor(() => {
      expect((screen.getByLabelText("Número de documento") as HTMLInputElement).value).toBe(
        "72458912"
      );
    });
    expect((screen.getByLabelText("Tipo de documento") as HTMLSelectElement).value).toBe("DNI");
  });
});
