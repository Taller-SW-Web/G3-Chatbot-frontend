// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement, type ReactNode } from "react";
import { CartPage } from "@/modules/mod-cart/ui/CartPage";
import { useChatStore } from "@/shared/auth/chatStore";

const h = vi.hoisted(() => {
  const CONV_STORE = "0f9a1c2e-3b4d-4e5f-8a9b-0c1d2e3f4a5b";
  const CONV_PROP = "11111111-2222-4333-8444-555555555555";
  const CARRITO = {
    lineas: [
      {
        item_id: "l1",
        sku: "SKU-1",
        nombre: "Zapatilla",
        variante: "42 / Negro",
        cantidad: 1,
        precio: 100,
        disponible: true,
      },
    ],
    subtotal: 100,
    descuentos: [] as { nombre: string; monto: number }[],
    costoEnvio: null,
    total: 100,
    avisos: [],
    promociones_ok: true,
  };
  return {
    cartData: undefined as unknown,
    sinDatos: false,
    isPending: false,
    CONV_STORE,
    CONV_PROP,
    CARRITO,
    actualizar: vi.fn(),
    quitar: vi.fn(),
    vaciar: vi.fn(),
    agregar: vi.fn(),
    aplicarCupon: vi.fn(),
    quitarCupon: vi.fn(),
    push: vi.fn(),
  };
});

vi.mock("@/modules/mod-cart/application/actualizarCantidadCarritoUseCase", () => ({
  actualizarCantidadCarritoUseCase: h.actualizar,
}));
vi.mock("@/modules/mod-cart/application/quitarDelCarritoUseCase", () => ({
  quitarDelCarritoUseCase: h.quitar,
}));
vi.mock("@/modules/mod-cart/application/vaciarCarritoUseCase", () => ({
  vaciarCarritoUseCase: h.vaciar,
}));
vi.mock("@/modules/mod-cart/application/agregarProductoAlCarritoUseCase", () => ({
  agregarProductoAlCarritoUseCase: h.agregar,
}));
vi.mock("@/modules/mod-cart/application/aplicarCuponUseCase", () => ({
  aplicarCuponUseCase: h.aplicarCupon,
}));
vi.mock("@/modules/mod-cart/application/quitarCuponUseCase", () => ({
  quitarCuponUseCase: h.quitarCupon,
}));
vi.mock("@/shared/di/container", () => ({ container: { carrito: {} } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: h.push }) }));
// El GET resuelve la conversación del store; la página NO recibe la prop.
vi.mock("@/modules/mod-cart/application/useCarrito", () => ({
  useCarrito: () => ({
    query: { data: h.sinDatos ? undefined : (h.cartData ?? h.CARRITO), isPending: h.isPending ?? false, isError: false, refetch: vi.fn() },
    queryKey: ["carrito", "anonimo", "cliente"],
    conversacion: h.CONV_STORE,
    dueno: "anonimo",
  }),
}));

function renderCart(props: { conversacionId?: string; initialVacio?: boolean } = {}) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const Wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: qc }, children);
  return render(<CartPage {...props} />, { wrapper: Wrapper });
}

describe("CartPage: mutaciones del carrito anónimo (SPEC-11)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.cartData = undefined;
    h.sinDatos = false;
    h.isPending = false;
    h.actualizar.mockResolvedValue(h.CARRITO);
    h.quitar.mockResolvedValue({ mensaje: "ok" });
    h.vaciar.mockResolvedValue({ mensaje: "ok" });
    h.agregar.mockResolvedValue({ ok: true });
    useChatStore.setState({ cliente: null, ultimaConversacionId: null });
  });

  afterEach(() => cleanup());

  it("pinta el estado vacío en el primer render cuando el servidor no ve carrito", () => {
    h.isPending = true;
    h.sinDatos = true;
    renderCart({ initialVacio: true });
    expect(screen.getByTestId("carrito-vacio")).toBeDefined();
    expect(screen.queryByRole("status", { name: "Cargando carrito" })).toBeNull();
  });

  it("mantiene el estado vacío del servidor cuando el GET confirma cero líneas", () => {
    h.cartData = { ...h.CARRITO, lineas: [], subtotal: 0, total: 0 };
    renderCart({ initialVacio: true });
    expect(screen.getByTestId("carrito-vacio")).toBeDefined();
    expect(screen.queryByTestId("linea-carrito")).toBeNull();
  });

  it("muestra el esqueleto de carga cuando el carrito está pendiente", () => {
    h.isPending = true;
    renderCart();
    expect(screen.getByRole("status", { name: "Cargando carrito" })).toBeDefined();
    expect(screen.getByText("Cargando carrito…")).toBeDefined();
    // El shell (CTA y totales) también pinta en servidor: no espera la hidratación.
    expect(screen.getByTestId("btn-ir-a-pagar").hasAttribute("disabled")).toBe(true);
  });

  it("sin prop, '+' usa la conversación que resolvió el GET", async () => {
    renderCart();
    fireEvent.click(
      screen.getByRole("button", { name: /Aumentar cantidad de Zapatilla/i })
    );
    await waitFor(() => expect(h.actualizar).toHaveBeenCalled());
    expect(h.actualizar).toHaveBeenCalledWith(expect.anything(), {
      itemId: "l1",
      cantidad: 2,
      conversacionId: h.CONV_STORE,
    });
  });

  it("sin prop, quitar y deshacer usan la misma conversación", async () => {
    renderCart();
    fireEvent.click(screen.getByRole("button", { name: /Quitar Zapatilla/i }));
    expect(await screen.findByText("Producto eliminado.")).toBeDefined();
    await waitFor(() =>
      expect(h.quitar).toHaveBeenCalledWith(expect.anything(), {
        itemId: "l1",
        conversacionId: h.CONV_STORE,
      })
    );
    fireEvent.click(await screen.findByTestId("btn-deshacer"));
    await waitFor(() =>
      expect(h.agregar).toHaveBeenCalledWith(expect.anything(), {
        sku: "SKU-1",
        cantidad: 1,
        conversacionId: h.CONV_STORE,
      })
    );
  });

  it("al llegar a 10 el '+' se ve inactivo y anuncia el tope sin mutar", () => {
    h.cartData = {
      ...h.CARRITO,
      lineas: [{ ...h.CARRITO.lineas[0], cantidad: 10 }],
      subtotal: 1000,
      total: 1000,
    };
    renderCart();

    const btn = screen.getByRole("button", { name: /Aumentar cantidad de Zapatilla/i });
    expect(btn.getAttribute("aria-disabled")).toBe("true");
    expect(btn.getAttribute("aria-describedby")).toBe("ayuda-maximo-unidades");
    expect(btn.className).toContain("cursor-not-allowed");
    expect(btn.className).toContain("border-text-disabled");
    expect(btn.className).toContain("text-text-secondary");
    expect(btn.className).not.toContain("disabled:opacity-60");

    const aviso = screen.getByTestId("aviso-tope");
    expect(aviso.getAttribute("role")).toBe("status");
    expect(aviso.getAttribute("aria-live")).toBe("polite");
    expect(aviso.textContent).toBe("El máximo por producto es 10 unidades.");

    fireEvent.click(btn);

    expect(aviso.textContent).toBe("Máximo 10 unidades por producto.");
    expect(h.actualizar).not.toHaveBeenCalled();
  });

  it("no muestra textos visibles con 'línea' en el carrito", () => {
    h.cartData = {
      ...h.CARRITO,
      lineas: [
        { ...h.CARRITO.lineas[0] },
        {
          ...h.CARRITO.lineas[0],
          item_id: "l2",
          sku: "SKU-2",
          nombre: "Medias",
          disponible: false,
          nota: "Agotado",
        },
      ],
    };
    renderCart();

    expect(screen.getByTestId("cart-page").textContent).not.toMatch(/línea/i);
  });

  it("con prop, la prop tiene prioridad sobre la conversación del store", async () => {
    renderCart({ conversacionId: h.CONV_PROP });
    fireEvent.click(
      screen.getByRole("button", { name: /Aumentar cantidad de Zapatilla/i })
    );
    await waitFor(() =>
      expect(h.actualizar).toHaveBeenCalledWith(expect.anything(), {
        itemId: "l1",
        cantidad: 2,
        conversacionId: h.CONV_PROP,
      })
    );
  });

  it("muestra la imagen real y vuelve al placeholder si falla", () => {
    h.cartData = { ...h.CARRITO, lineas: [{ ...h.CARRITO.lineas[0], imagen: "https://cdn.example.com/zapatilla.jpg" }] };
    renderCart();
    const imagen = screen.getByRole("img", { name: "Zapatilla" }) as HTMLImageElement;
    expect(imagen.src).toBe("https://cdn.example.com/zapatilla.jpg");
    expect(imagen.className).toContain("object-cover");
    fireEvent.error(imagen);
    expect(screen.getByRole("img", { name: "Zapatilla" }).tagName).toBe("DIV");
  });

  it("muestra el placeholder sin imagen", () => {
    h.cartData = { ...h.CARRITO, lineas: [{ ...h.CARRITO.lineas[0], imagen: null }] };
    renderCart();
    expect(screen.getByRole("img", { name: "Zapatilla" }).tagName).toBe("DIV");
  });
});


describe("CartPage untrusted discount presentation", () => {
  afterEach(() => { cleanup(); h.cartData = undefined; });
  it.each([{}, [null], [{ nombre: 42, monto: 24.9 }], [{ nombre: {}, monto: 24.9 }], [{ nombre: "Campaign", monto: null }]])("safely renders malformed discounts %j", (discounts) => {
    h.cartData = { ...h.CARRITO, descuentos: discounts };
    expect(() => renderCart()).not.toThrow();
    expect(screen.queryByText("S/ 0.00")).toBeNull();
    if (Array.isArray(discounts) && discounts[0]?.monto === 24.9) {
      expect(screen.getByText("Descuento")).toBeTruthy();
      expect(screen.getByText("S/ 24.90")).toBeTruthy();
    } else {
      expect(screen.getByText("No pudimos mostrar todos los descuentos.")).toBeTruthy();
    }
  });
  it("keeps a valid empty discount list distinct from malformed data", () => {
    h.cartData = { ...h.CARRITO, descuentos: [] };
    renderCart();
    expect(screen.queryByText("No pudimos mostrar todos los descuentos.")).toBeNull();
  });
});

describe("CartPage: cupón (SPEC-13)", () => {
  const CLIENTE = {
    id: "cli-1",
    nombreCompleto: "Ana Díaz",
    correo: "ana@test.pe",
    celularVerificado: true,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    h.cartData = undefined;
    h.CARRITO.descuentos = [];
    h.CARRITO.total = 100;
    useChatStore.setState({ cliente: CLIENTE, ultimaConversacionId: null });
  });

  afterEach(() => cleanup());

  function aplicar(codigo: string) {
    fireEvent.change(screen.getByLabelText("Código de cupón"), {
      target: { value: codigo },
    });
    fireEvent.click(screen.getByRole("button", { name: /APLICAR/ }));
  }

  it("omite la conversación guardada en las mutaciones de un cliente", async () => {
    h.actualizar.mockResolvedValue(h.CARRITO);
    h.quitar.mockResolvedValue({ mensaje: "ok" });
    h.vaciar.mockResolvedValue({ mensaje: "ok" });
    h.agregar.mockResolvedValue({ ok: true });
    renderCart({ conversacionId: h.CONV_PROP });
    fireEvent.click(screen.getByRole("button", { name: /Aumentar cantidad de Zapatilla/i }));
    await waitFor(() => expect(h.actualizar).toHaveBeenCalledWith(expect.anything(), {
      itemId: "l1", cantidad: 2, conversacionId: undefined,
    }));
    fireEvent.click(screen.getByRole("button", { name: /Quitar Zapatilla/i }));
    await waitFor(() => expect(h.quitar).toHaveBeenCalledWith(expect.anything(), {
      itemId: "l1", conversacionId: undefined,
    }));
    fireEvent.click(await screen.findByTestId("btn-deshacer"));
    await waitFor(() => expect(h.agregar).toHaveBeenCalledWith(expect.anything(), {
      sku: "SKU-1", cantidad: 1, conversacionId: undefined,
    }));
  });

  it("aplica el cupón y muestra el ahorro del servidor", async () => {
    h.aplicarCupon.mockResolvedValue({
      mensaje: "Cupón SPORT10 aplicado.",
      cupon: { codigo: "SPORT10", descuento: 10, moneda: "PEN" },
      carrito: {
        ...h.CARRITO,
        descuentos: [{ nombre: "Cupón SPORT10", monto: 10 }],
        total: 90,
      },
    });

    renderCart();
    aplicar("sport10");

    await waitFor(() =>
      expect(h.aplicarCupon).toHaveBeenCalledWith(expect.anything(), "sport10", false)
    );
  });

  it("muestra el motivo cuando Productos rechaza el cupón", async () => {
    h.aplicarCupon.mockRejectedValue({
      response: { status: 422, data: { code: "CUPON_INVALIDO", motivo: "EXPIRADO" } },
    });

    renderCart();
    aplicar("VIEJO10");

    expect(await screen.findByText("El cupón venció.")).toBeDefined();
  });

  it("pide confirmación antes de reemplazar otro cupón", async () => {
    h.aplicarCupon
      .mockRejectedValueOnce({
        response: {
          status: 409,
          data: { code: "REQUIERE_CONFIRMACION_REEMPLAZO", cuponActual: "SPORT10" },
        },
      })
      .mockResolvedValueOnce({
        mensaje: "Cupón RUN10 aplicado.",
        cupon: { codigo: "RUN10", descuento: 12, moneda: "PEN" },
        carrito: {
          ...h.CARRITO,
          descuentos: [{ nombre: "Cupón RUN10", monto: 12 }],
          total: 88,
        },
      });

    renderCart();
    aplicar("RUN10");

    expect(
      await screen.findByText(/Ya tienes el cupón SPORT10/i)
    ).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: /REEMPLAZAR/ }));

    await waitFor(() =>
      expect(h.aplicarCupon).toHaveBeenLastCalledWith(
        expect.anything(),
        "RUN10",
        true
      )
    );
  });

  it.each([{}, [null], [{ nombre: 42, monto: 10 }], [{ nombre: "Cupón SPORT10", monto: null }]])(
    "safely handles malformed discounts for signed-in users: %j", (descuentos) => {
      h.cartData = { ...h.CARRITO, descuentos };
      expect(() => renderCart()).not.toThrow();
      expect(screen.queryByRole("button", { name: /Quitar cupón/i })).toBeNull();
      h.cartData = undefined;
    }
  );

  it("shows a coupon with a numeric string amount", () => {
    h.cartData = { ...h.CARRITO, descuentos: [{ nombre: "Cupón SPORT10", monto: "10" }] };
    renderCart();
    expect(screen.getByText(/ahorras S\/ 10.00/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Quitar cupón/i })).toBeTruthy();
    h.cartData = undefined;
  });

  it("desglosa ofertas y cupón: la caja del cupón usa solo el monto del cupón", () => {
    h.cartData = {
      ...h.CARRITO,
      descuentos: [
        { nombre: "Ofertas", monto: 49.1, tipo: "PROMOCION" },
        { nombre: "Cupón CATALOGO10", monto: 17.99, tipo: "CUPON" },
      ],
    };
    renderCart();
    expect(screen.getByText("Ofertas")).toBeTruthy();
    expect(screen.getByText("Cupón CATALOGO10")).toBeTruthy();
    expect(screen.getByText(/ahorras S\/ 17.99/)).toBeTruthy();
    expect(screen.queryByText(/ahorras S\/ 67.09/)).toBeNull();
    h.cartData = undefined;
  });

  it("no toma una promoción como cupón aunque aparezca primero", () => {
    h.cartData = {
      ...h.CARRITO,
      descuentos: [{ nombre: "Ofertas", monto: 49.1, tipo: "PROMOCION" }],
    };
    renderCart();
    expect(screen.queryByRole("button", { name: /Quitar cupón/i })).toBeNull();
    h.cartData = undefined;
  });

  it("muestra el detalle del backend cuando el cupón es rechazado", async () => {
    const detail = "Tu compra no alcanza el monto mínimo de este cupón.";
    h.aplicarCupon.mockRejectedValue({
      response: { status: 422, data: { code: "CUPON_INVALIDO", motivo: "MONTO_MINIMO", detail } },
    });
    renderCart();
    aplicar("MINIMO");
    expect(await screen.findByText(detail)).toBeDefined();
  });

  it("quita el cupón cuando el carrito trae el descuento", async () => {
    h.CARRITO.descuentos = [{ nombre: "Cupón SPORT10", monto: 10 }];
    h.CARRITO.total = 90;
    h.quitarCupon.mockResolvedValue({
      mensaje: "Quitamos el cupón.",
      cupon: null,
      carrito: { ...h.CARRITO, descuentos: [], total: 100 },
    });

    renderCart();

    fireEvent.click(await screen.findByRole("button", { name: /Quitar cupón/i }));

    await waitFor(() => expect(h.quitarCupon).toHaveBeenCalled());
  });

  it("no muestra el cupón a un visitante anónimo", () => {
    useChatStore.setState({ cliente: null });

    renderCart();

    expect(screen.queryByTestId("cupon-carrito")).toBeNull();
  });
});

describe("CartPage: precio final y regular por línea (#258)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.cartData = undefined;
    h.CARRITO.descuentos = [];
    h.CARRITO.total = 100;
    useChatStore.setState({ cliente: null, ultimaConversacionId: null });
  });

  afterEach(() => {
    cleanup();
    h.cartData = undefined;
  });

  function linea(extra: Record<string, unknown> = {}) {
    return { ...h.CARRITO.lineas[0], ...extra };
  }

  it("muestra el precio final, el regular tachado y el ahorro en una oferta", () => {
    h.cartData = {
      ...h.CARRITO,
      lineas: [linea({ precio: 80, precio_regular: 100, precio_final: 80, ahorro_pct: 20 })],
      subtotal: 80,
      total: 80,
    };

    renderCart();

    const fila = screen.getByTestId("linea-carrito");
    const regular = fila.querySelector("s");
    expect(regular?.textContent).toBe("S/ 100.00");
    expect(within(fila).getByText("Precio regular")).toBeTruthy();
    expect(within(fila).getByText("S/ 80.00")).toBeTruthy();
    expect(within(fila).getByText("20% de ahorro")).toBeTruthy();
    expect(within(fila).getByText("S/ 100.00").tagName).toBe("S");
  });

  it("sin oferta no tacha el precio ni muestra el badge de ahorro", () => {
    h.cartData = {
      ...h.CARRITO,
      lineas: [linea({ precio: 100, precio_regular: 100, precio_final: 100, ahorro_pct: 0 })],
    };

    renderCart();

    const fila = screen.getByTestId("linea-carrito");
    expect(fila.querySelector("s")).toBeNull();
    expect(within(fila).queryByText(/de ahorro/)).toBeNull();
    expect(within(fila).getByText("S/ 100.00")).toBeTruthy();
  });

  it("con un payload antiguo sin campos nuevos cae a precio", () => {
    h.cartData = {
      ...h.CARRITO,
      lineas: [linea({ precio: 100, precio_regular: undefined, precio_final: undefined })],
    };

    renderCart();

    const fila = screen.getByTestId("linea-carrito");
    expect(fila.querySelector("s")).toBeNull();
    expect(within(fila).queryByText(/de ahorro/)).toBeNull();
    expect(within(fila).getByText("S/ 100.00")).toBeTruthy();
  });

  it("con la oferta vencida no tacha el precio ni anuncia ahorro", () => {
    h.cartData = {
      ...h.CARRITO,
      lineas: [
        linea({
          precio: 80,
          precio_regular: 100,
          precio_final: 80,
          ahorro_pct: 20,
          oferta_hasta: "2020-01-01T00:00:00Z",
        }),
      ],
      subtotal: 100,
      total: 100,
    };

    renderCart();

    const fila = screen.getByTestId("linea-carrito");
    expect(fila.querySelector("s")).toBeNull();
    expect(within(fila).queryByText(/de ahorro/)).toBeNull();
    expect(within(fila).queryByText(/^Hasta el/)).toBeNull();
    expect(within(fila).getByText("S/ 80.00")).toBeTruthy();
  });

  it("sin ahorro_pct mantiene el regular tachado y omite el badge", () => {
    h.cartData = {
      ...h.CARRITO,
      lineas: [linea({ precio: 80, precio_regular: 100, precio_final: 80, ahorro_pct: undefined })],
      subtotal: 80,
      total: 80,
    };

    renderCart();

    const fila = screen.getByTestId("linea-carrito");
    expect(fila.querySelector("s")?.textContent).toBe("S/ 100.00");
    expect(within(fila).queryByText(/de ahorro/)).toBeNull();
    expect(within(fila).getByText("S/ 80.00")).toBeTruthy();
  });

  it("con precio_final inválido cae al precio de la línea", () => {
    h.cartData = {
      ...h.CARRITO,
      lineas: [linea({ precio: 100, precio_regular: null, precio_final: "n/a" })],
    };

    renderCart();

    const fila = screen.getByTestId("linea-carrito");
    expect(fila.querySelector("s")).toBeNull();
    expect(within(fila).getByText("S/ 100.00")).toBeTruthy();
  });
});

describe("CartPage: ir a pagar sin celular verificado", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.cartData = undefined;
    h.CARRITO.descuentos = [];
    h.CARRITO.total = 100;
    useChatStore.setState({
      cliente: {
        id: "cli-1",
        nombreCompleto: "Ana Díaz",
        correo: "ana@test.pe",
        celularVerificado: false,
      },
      ultimaConversacionId: null,
    });
  });

  afterEach(cleanup);

  it("navega a /checkout sin exigir el celular", () => {
    renderCart();

    fireEvent.click(screen.getByTestId("btn-ir-a-pagar"));

    expect(h.push).toHaveBeenCalledWith("/checkout");
    expect(h.push).not.toHaveBeenCalledWith("/cuenta");
  });

  it("sin cliente abre auth y recuerda el checkout", () => {
    useChatStore.setState({ cliente: null });
    renderCart();

    fireEvent.click(screen.getByTestId("btn-ir-a-pagar"));

    expect(h.push).not.toHaveBeenCalled();
    expect(useChatStore.getState().authOpen).toBe(true);
    expect(useChatStore.getState().accionPendiente).toBe("/checkout");
  });

  it("con promociones_ok=false el CTA está deshabilitado y no navega", () => {
    h.cartData = {
      ...h.CARRITO,
      promociones_ok: false,
    };
    renderCart();

    const btn = screen.getByTestId("btn-ir-a-pagar") as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(btn.getAttribute("aria-describedby")).toBe("motivo-bloqueo-pago");
    expect(screen.getByText("No pudimos calcular promociones en este momento.")).toBeDefined();

    fireEvent.click(btn);
    expect(h.push).not.toHaveBeenCalled();
  });

  it("con carrito vacío el CTA está deshabilitado y no navega", () => {
    h.cartData = {
      ...h.CARRITO,
      lineas: [],
      total: 0,
    };
    renderCart();

    const btn = screen.getByTestId("btn-ir-a-pagar") as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(btn.getAttribute("aria-describedby")).toBe("motivo-bloqueo-pago");
    expect(screen.getByText("Tu carrito está vacío.")).toBeDefined();

    fireEvent.click(btn);
    expect(h.push).not.toHaveBeenCalled();
  });

  it("con todos los productos no disponibles el CTA está deshabilitado y distingue estados", () => {
    h.cartData = {
      ...h.CARRITO,
      lineas: [
        {
          item_id: "l1",
          sku: "SKU-1",
          nombre: "Zapatilla",
          cantidad: 1,
          precio: 100,
          disponible: false,
          nota: "Agotado",
        },
      ],
    };
    renderCart();

    const btn = screen.getByTestId("btn-ir-a-pagar") as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(btn.getAttribute("aria-describedby")).toBe("motivo-bloqueo-pago");
    expect(screen.getByText("Los productos de tu carrito están agotados.")).toBeDefined();
    expect(screen.getByTestId("linea-no-disponible").textContent).toBe("Agotado");

    fireEvent.click(btn);
    expect(h.push).not.toHaveBeenCalled();
  });

  it("con caso mixto (una disponible + una no disponible) el CTA permite pagar", () => {
    h.cartData = {
      ...h.CARRITO,
      lineas: [
        {
          item_id: "l1",
          sku: "SKU-1",
          nombre: "Zapatilla disponible",
          cantidad: 1,
          precio: 100,
          disponible: true,
        },
        {
          item_id: "l2",
          sku: "SKU-2",
          nombre: "Medias agotadas",
          cantidad: 1,
          precio: 30,
          disponible: false,
          nota: "Inactivo",
        },
      ],
    };
    renderCart();

    const btn = screen.getByTestId("btn-ir-a-pagar") as HTMLButtonElement;
    expect(btn.disabled).toBe(false);
    expect(screen.getByText("Ya no disponible")).toBeDefined();
    expect(screen.getByText("Los productos no disponibles quedan excluidos del pago.")).toBeDefined();

    fireEvent.click(btn);
    expect(h.push).toHaveBeenCalledWith("/checkout");
  });
});
