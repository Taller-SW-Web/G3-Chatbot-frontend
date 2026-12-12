// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { MessageBubble } from "@/modules/mod-chat/ui/MessageBubble";
import { useChatStore } from "@/shared/auth/chatStore";
import { mapProductDetail } from "@/modules/mod-catalog/domain/entities/CatalogoUI";
import type { Bloque } from "@/modules/mod-chat/domain/entities/Bloque";

const h = vi.hoisted(() => ({ push: vi.fn(), detalle: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: h.push }) }));
vi.mock("@/shared/di/container", () => ({ container: { catalogo: {} } }));
vi.mock("@/modules/mod-catalog/application/verDetalleProductoUseCase", () => ({
  verDetalleProductoUseCase: h.detalle,
}));

// Real backend shapes (production sample, backend main).
const PRODUCTO = {
  ref: 1,
  product_id: "prod-001",
  name: "Nike Revolution 7",
  brand: "brand-nike",
  image: "https://cdn.example.com/p/prod-001-1.jpg",
  price: "279.9",
  price_text: "S/ 279.90",
  short_description: "Zapatillas de running con amortiguación diaria",
  has_variants: true,
  single_sku: null,
  availability: "DISPONIBLE",
  variants: [
    { sku: "NIK-REV7-42-NEG", talla: "42", color: "negro" },
    { sku: "NIK-REV7-42-BLA", talla: "42", color: "blanco" },
  ],
};

const CARRUSEL = {
  id: "387146c2b2394d968a34bea6e681473e",
  tipo: "CARRUSEL_PRODUCTOS",
  datos: { productos: [PRODUCTO] },
} as unknown as Bloque;

const CARRUSEL_OFERTAS = {
  id: "ofertas-1",
  tipo: "CARRUSEL_PRODUCTOS",
  datos: {
    variant: "ofertas",
    productos: [{ ...PRODUCTO, regular_price: "349.90", offer_price: "279.90", savings_pct: 20 }],
  },
} as unknown as Bloque;

function bubble(bloques: Bloque[], onQuickAction?: (a: unknown) => void) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return render(
    <MessageBubble rol="bot" texto="" bloques={bloques} onQuickAction={onQuickAction} />,
    { wrapper }
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  useChatStore.setState({ cliente: null, authOpen: false, authVista: "login" });
});

describe("chat blocks with the backend contract", () => {
  it("renders CARRUSEL_PRODUCTOS from datos.productos using price_text", () => {
    bubble([CARRUSEL], vi.fn());
    expect(screen.getByTestId("bloque-carrusel-productos")).toBeTruthy();
    expect(screen.getByText("Nike Revolution 7")).toBeTruthy();
    expect(screen.getByText("S/ 279.90")).toBeTruthy();
    // Nombre accesible del detalle: la tarjeta entera es un solo botón.
    expect(screen.getByRole("button", { name: "Ver detalle de Nike Revolution 7" })).toBeTruthy();
  });

  it("adds a variant product by product_id and opens its detail by product_id", () => {
    const onAction = vi.fn();
    bubble([CARRUSEL], onAction);
    fireEvent.click(screen.getByRole("button", { name: "Agregar Nike Revolution 7" }));
    expect(onAction).toHaveBeenLastCalledWith(
      expect.objectContaining({
        id: "AGREGAR_AL_CARRITO",
        payload: { product_id: "prod-001" },
      })
    );
    fireEvent.click(screen.getByText("Nike Revolution 7"));
    expect(onAction).toHaveBeenLastCalledWith(
      expect.objectContaining({
        id: "VER_DETALLE_PRODUCTO",
        payload: { product_id: "prod-001" },
      })
    );
  });

  it("adds a single-SKU product with its product context for cross-sell", () => {
    const onAction = vi.fn();
    const unico = {
      ...CARRUSEL,
      datos: { productos: [{ ...PRODUCTO, has_variants: false, single_sku: "SKU-UNICO" }] },
    } as unknown as Bloque;
    bubble([unico], onAction);
    fireEvent.click(screen.getByRole("button", { name: "Agregar Nike Revolution 7" }));
    expect(onAction).toHaveBeenCalledWith(
      expect.objectContaining({ id: "AGREGAR_AL_CARRITO", payload: { sku: "SKU-UNICO", product_id: "prod-001" } })
    );
  });

  it("renders DETALLE_PRODUCTO from datos.producto", () => {
    const detalle = {
      id: "d1",
      tipo: "DETALLE_PRODUCTO",
      datos: { producto: PRODUCTO },
    } as unknown as Bloque;
    bubble([detalle]);
    expect(screen.getByTestId("bloque-detalle-producto")).toBeTruthy();
    expect(screen.getByText("Nike Revolution 7")).toBeTruthy();
    expect(screen.getByText("S/ 279.90")).toBeTruthy();
  });

  it("ignores carousel and detail blocks without a datos payload", () => {
    const rotos = [
      { id: "a", tipo: "CARRUSEL_PRODUCTOS" },
      { id: "b", tipo: "DETALLE_PRODUCTO", datos: {} },
    ] as unknown as Bloque[];
    bubble(rotos);
    expect(screen.queryByTestId("bloque-carrusel-productos")).toBeNull();
    expect(screen.queryByTestId("bloque-detalle-producto")).toBeNull();
  });

  it("offers AGREGAR AL CARRITO in the chat product sheet before complements (#296)", () => {
    const onAction = vi.fn();
    bubble([{ id: "d", tipo: "DETALLE_PRODUCTO", datos: { producto: PRODUCTO } } as unknown as Bloque], onAction);
    const boton = within(screen.getByTestId("bloque-detalle-producto")).getByRole("button", { name: "AGREGAR AL CARRITO" });
    fireEvent.click(boton);
    // With variants the backend answers with SELECTOR_VARIANTE (SPEC-09).
    expect(onAction).toHaveBeenCalledWith(
      expect.objectContaining({ id: "AGREGAR_AL_CARRITO", payload: { product_id: "prod-001" } })
    );
  });

  it("sends the single SKU of a product without variants", () => {
    const onAction = vi.fn();
    const simple = { ...PRODUCTO, has_variants: false, single_sku: "BAL-01", variants: [] };
    bubble([{ id: "d", tipo: "DETALLE_PRODUCTO", datos: { producto: simple } } as unknown as Bloque], onAction);
    fireEvent.click(screen.getByRole("button", { name: "AGREGAR AL CARRITO" }));
    expect(onAction).toHaveBeenCalledWith(
      expect.objectContaining({ payload: { sku: "BAL-01", product_id: "prod-001" } })
    );
  });

  it.each([
    ["sold out", { availability: "AGOTADO" }],
    ["without price", { price: null, price_text: "Precio no disponible" }],
  ])("hides the sheet CTA when the product cannot be added (%s)", (_caso, cambio) => {
    bubble([{ id: "d", tipo: "DETALLE_PRODUCTO", datos: { producto: { ...PRODUCTO, ...cambio } } } as unknown as Bloque], vi.fn());
    expect(screen.queryByRole("button", { name: "AGREGAR AL CARRITO" })).toBeNull();
  });

  it("shows loading and confirmation in the sheet CTA (#296)", () => {
    const onAction = vi.fn();
    const client = new QueryClient();
    const detalle = { id: "d", tipo: "DETALLE_PRODUCTO", datos: { producto: PRODUCTO } } as unknown as Bloque;
    const view = (busy: boolean, failed = false) => (
      <QueryClientProvider client={client}>
        <MessageBubble
          rol="bot"
          texto=""
          actionsBusy={busy}
          actionFailed={failed}
          onQuickAction={onAction}
          bloques={[detalle]}
        />
      </QueryClientProvider>
    );
    const { rerender } = render(view(false));
    fireEvent.click(screen.getByRole("button", { name: "AGREGAR AL CARRITO" }));
    expect(onAction).toHaveBeenCalledWith(
      expect.objectContaining({ id: "AGREGAR_AL_CARRITO", origen: "detalle" })
    );

    rerender(view(true));
    expect(screen.getByTestId("btn-agregar-detalle").textContent).toContain("AGREGANDO…");
    expect(screen.getByTestId("btn-agregar-detalle").matches(":disabled")).toBe(true);

    rerender(view(false));
    const confirmado = screen.getByTestId("btn-agregar-detalle");
    expect(confirmado.textContent).toContain("AGREGADO AL CARRITO");
    expect(confirmado.matches(":disabled")).toBe(true);
  });

  it("re-enables the sheet CTA when the add fails (#296)", () => {
    const client = new QueryClient();
    const detalle = { id: "d", tipo: "DETALLE_PRODUCTO", datos: { producto: PRODUCTO } } as unknown as Bloque;
    const view = (busy: boolean, failed = false) => (
      <QueryClientProvider client={client}>
        <MessageBubble rol="bot" texto="" actionsBusy={busy} actionFailed={failed}
          onQuickAction={vi.fn()} bloques={[detalle]} />
      </QueryClientProvider>
    );
    const { rerender } = render(view(false));
    fireEvent.click(screen.getByRole("button", { name: "AGREGAR AL CARRITO" }));
    rerender(view(true));
    rerender(view(false, true));
    expect(screen.getByTestId("btn-agregar-detalle").textContent).toContain("AGREGAR AL CARRITO");
    expect(screen.getByTestId("btn-agregar-detalle").matches(":disabled")).toBe(false);
  });

  it("shows the sheet CTA for INDETERMINADO stock and hides it without a SKU (#296)", () => {
    bubble([{ id: "ind", tipo: "DETALLE_PRODUCTO", datos: { producto: { ...PRODUCTO, availability: "INDETERMINADO" } } } as unknown as Bloque], vi.fn());
    expect(screen.getByRole("button", { name: "AGREGAR AL CARRITO" })).toBeTruthy();
    cleanup();
    bubble([{ id: "sin-sku", tipo: "DETALLE_PRODUCTO", datos: { producto: { ...PRODUCTO, has_variants: false, single_sku: null, variants: [] } } } as unknown as Bloque], vi.fn());
    expect(screen.queryByRole("button", { name: "AGREGAR AL CARRITO" })).toBeNull();
  });

  it("keeps the sheet CTA before complements and tags each add origin (#296)", () => {
    const onAction = vi.fn();
    bubble([
      { id: "d", tipo: "DETALLE_PRODUCTO", datos: { producto: PRODUCTO } } as unknown as Bloque,
      CARRUSEL,
    ], onAction);
    const detalle = screen.getByTestId("bloque-detalle-producto");
    const carrusel = screen.getByTestId("bloque-carrusel-productos");
    expect(detalle.compareDocumentPosition(carrusel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(within(detalle).getByRole("button", { name: "AGREGAR AL CARRITO" }));
    expect(onAction).toHaveBeenLastCalledWith(expect.objectContaining({ origen: "detalle" }));
    fireEvent.click(within(carrusel).getByRole("button", { name: "Agregar Nike Revolution 7" }));
    expect(onAction).toHaveBeenLastCalledWith(expect.objectContaining({ origen: "carrusel" }));
  });

  it("disables the sheet CTA while another chat action is running", () => {
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <MessageBubble rol="bot" texto="" actionsBusy onQuickAction={vi.fn()}
          bloques={[{ id: "d", tipo: "DETALLE_PRODUCTO", datos: { producto: PRODUCTO } } as unknown as Bloque]} />
      </QueryClientProvider>
    );
    expect((screen.getByRole("button", { name: "AGREGAR AL CARRITO" }) as HTMLButtonElement).disabled).toBe(true);
  });

  const CARRITO = {
    id: "c1",
    tipo: "CARRITO",
    datos: {
      lineas: [
        {
          item_id: "l1",
          sku: "NIK-REV7-42-NEG",
          nombre: "Nike Revolution 7",
          variante: "42 / negro",
          cantidad: 2,
          precio: 279.9,
          disponible: true,
          imagen: null,
        },
      ],
      subtotal: 559.8,
      descuentos: [],
      costoEnvio: null,
      envio: "se calcula al elegir la dirección",
      total: 559.8,
      avisos: ["Precio actualizado"],
      promociones_ok: true,
    },
  } as unknown as Bloque;

  it("renders CARRITO and routes its buttons", () => {
    bubble([CARRITO]);
    expect(screen.getByTestId("bloque-carrito")).toBeTruthy();
    expect(screen.getByText("Precio actualizado")).toBeTruthy();
    fireEvent.click(screen.getByTestId("btn-ver-carrito"));
    expect(h.push).toHaveBeenCalledWith("/carrito");
  });

  it("asks anonymous users to sign in before paying", () => {
    bubble([CARRITO]);
    fireEvent.click(screen.getByTestId("btn-pagar"));
    expect(useChatStore.getState().authOpen).toBe(true);
    expect(useChatStore.getState().accionPendiente).toBe("/checkout");
    expect(h.push).not.toHaveBeenCalled();
  });

  it("shows selector product context and loading state", async () => {
    h.detalle.mockResolvedValue(mapProductDetail(PRODUCTO));
    const selector = { id: "s-new", tipo: "SELECTOR_VARIANTE", datos: { product_id: "prod-001", name: "Producto", image: "https://cdn.example.com/item.jpg", faltantes: ["color"], seleccion: { talla: "42" } } } as Bloque;
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const onAction = vi.fn();
    const view = (busy: boolean, failed = false) => <QueryClientProvider client={client}><MessageBubble rol="bot" texto="" bloques={[selector]} onQuickAction={onAction} actionsBusy={busy} actionFailed={failed} /></QueryClientProvider>;
    const { rerender } = render(view(false));
    expect(await screen.findByRole("img", { name: "Producto" })).toBeTruthy();
    expect(screen.getByText("Producto")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "negro" }));
    expect(onAction).toHaveBeenCalledTimes(1);
    rerender(view(true));
    expect(screen.getByTestId("selector-agregando").textContent).toContain("Agregando al carrito…");
    expect(screen.queryByTestId("selector-agregado")).toBeNull();
    expect(screen.getByRole("button", { name: "negro" }).matches(":disabled")).toBe(true);
    // Success: the selector stays locked so the product cannot be added twice.
    rerender(view(false));
    expect(screen.queryByTestId("selector-agregando")).toBeNull();
    expect(screen.getByTestId("selector-agregado").textContent).toContain("Agregado al carrito");
    expect(screen.getByRole("button", { name: "negro" }).matches(":disabled")).toBe(true);
    // A later chat turn must not turn the confirmation back into a fake spinner.
    rerender(view(true));
    expect(screen.queryByTestId("selector-agregando")).toBeNull();
    expect(screen.getByTestId("selector-agregado").textContent).toContain("Agregado al carrito");
    rerender(view(false));
    fireEvent.click(screen.getByRole("button", { name: "negro" }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it("re-enables a submitted selector only when the action failed", async () => {
    h.detalle.mockResolvedValue(mapProductDetail(PRODUCTO));
    const selector = { id: "s-fail", tipo: "SELECTOR_VARIANTE", datos: { product_id: "prod-001", name: "Producto", faltantes: ["color"], seleccion: { talla: "42" } } } as Bloque;
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const onAction = vi.fn();
    const view = (busy: boolean, failed = false) => <QueryClientProvider client={client}><MessageBubble rol="bot" texto="" bloques={[selector]} onQuickAction={onAction} actionsBusy={busy} actionFailed={failed} /></QueryClientProvider>;
    const { rerender } = render(view(false));
    fireEvent.click(await screen.findByRole("button", { name: "negro" }));
    rerender(view(true));
    rerender(view(false, true));
    expect(screen.queryByTestId("selector-agregado")).toBeNull();
    expect(screen.getByRole("button", { name: "negro" }).matches(":disabled")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "negro" }));
    expect(onAction).toHaveBeenCalledTimes(2);
  });

  it("keeps old selector payloads working with a detail name and image", async () => {
    h.detalle.mockResolvedValue(mapProductDetail(PRODUCTO));
    bubble([{ id: "old", tipo: "SELECTOR_VARIANTE", datos: { product_id: "prod-001", faltantes: ["color"] } } as Bloque], vi.fn());
    expect(await screen.findByText("Nike Revolution 7")).toBeTruthy();
    expect(screen.getByRole("img", { name: "Nike Revolution 7" }).getAttribute("src")).toBe(PRODUCTO.image);
  });

  it("shows loading only for the selector that submitted", async () => {
    h.detalle.mockResolvedValue(mapProductDetail(PRODUCTO));
    const makeSelector = (id: string) => ({ id, tipo: "SELECTOR_VARIANTE", datos: { product_id: "prod-001", faltantes: ["color"], seleccion: { talla: "42" } } }) as Bloque;
    const selectors = [makeSelector("first"), makeSelector("second")];
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const view = (busy: boolean) => <QueryClientProvider client={client}><MessageBubble rol="bot" texto="" bloques={selectors} onQuickAction={vi.fn()} actionsBusy={busy} /></QueryClientProvider>;
    const { rerender } = render(view(false));
    await screen.findAllByRole("button", { name: "negro" });
    const blocks = screen.getAllByTestId("bloque-selector-variante");
    fireEvent.click(within(blocks[0]).getByRole("button", { name: "negro" }));
    rerender(view(true));
    expect(within(blocks[0]).getByText("Agregando al carrito…")).toBeTruthy();
    expect(within(blocks[1]).queryByText("Agregando al carrito…")).toBeNull();
  });

  it("does not render an image if neither payload nor detail supplies one", async () => {
    h.detalle.mockResolvedValue(mapProductDetail({ ...PRODUCTO, image: null }));
    bubble([{ id: "no-image", tipo: "SELECTOR_VARIANTE", datos: { product_id: "prod-001", faltantes: ["color"] } } as Bloque], vi.fn());
    expect(await screen.findByText("Nike Revolution 7")).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("renders SELECTOR_VARIANTE options and sends the add action once complete", async () => {
    h.detalle.mockResolvedValue(mapProductDetail(PRODUCTO));
    const onAction = vi.fn();
    const selector = {
      id: "s1",
      tipo: "SELECTOR_VARIANTE",
      datos: { product_id: "prod-001", faltantes: ["talla", "color"] },
    } as unknown as Bloque;
    bubble([selector], onAction);
    await waitFor(() => expect(screen.getByRole("button", { name: "42" })).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "42" }));
    expect(onAction).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "negro" }));
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onAction).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "AGREGAR_AL_CARRITO",
        payload: { product_id: "prod-001", talla: "42", color: "negro" },
      })
    );
    fireEvent.click(screen.getByRole("button", { name: "blanco" }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it("keeps the requested quantity when the selector completes the add (#382)", async () => {
    h.detalle.mockResolvedValue(mapProductDetail(PRODUCTO));
    const onAction = vi.fn();
    const selector = {
      id: "s-qty",
      tipo: "SELECTOR_VARIANTE",
      datos: { product_id: "prod-001", name: "Producto", faltantes: ["talla", "color"], cantidad: 2 },
    } as unknown as Bloque;
    bubble([selector], onAction);
    expect(await screen.findByText(/2 unidades/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "42" }));
    fireEvent.click(screen.getByRole("button", { name: "negro" }));
    expect(onAction).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "AGREGAR_AL_CARRITO",
        payload: { product_id: "prod-001", talla: "42", color: "negro", cantidad: 2 },
      })
    );
  });

  it.each([0, 11, 1.5, "2", null])("ignores an invalid selector quantity (%s) and adds 1", async (cantidad) => {
    h.detalle.mockResolvedValue(mapProductDetail(PRODUCTO));
    const onAction = vi.fn();
    const selector = {
      id: "s-bad-qty",
      tipo: "SELECTOR_VARIANTE",
      datos: { product_id: "prod-001", faltantes: ["color"], seleccion: { talla: "42" }, cantidad },
    } as unknown as Bloque;
    bubble([selector], onAction);
    fireEvent.click(await screen.findByRole("button", { name: "negro" }));
    expect(onAction).toHaveBeenCalledWith(
      expect.objectContaining({ payload: { product_id: "prod-001", talla: "42", color: "negro" } })
    );
    expect(screen.queryByText(/unidades/)).toBeNull();
  });

  it("seeds SELECTOR_VARIANTE with the known talla and only asks for the color", async () => {
    h.detalle.mockResolvedValue(mapProductDetail(PRODUCTO));
    const onAction = vi.fn();
    const selector = {
      id: "s2",
      tipo: "SELECTOR_VARIANTE",
      datos: { product_id: "prod-001", faltantes: ["color"], seleccion: { talla: "42" } },
    } as unknown as Bloque;
    bubble([selector], onAction);
    await waitFor(() => expect(screen.getByRole("button", { name: "negro" })).toBeTruthy());
    expect(screen.queryByRole("group", { name: "Talla" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "negro" }));
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onAction).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "AGREGAR_AL_CARRITO",
        payload: { product_id: "prod-001", talla: "42", color: "negro" },
      })
    );
  });

  it("SELECTOR_VARIANTE permite agregar con un INDETERMINADO contractual válido", async () => {
    h.detalle.mockResolvedValue(mapProductDetail({ ...PRODUCTO, availability: "INDETERMINADO" }));
    const onAction = vi.fn();
    bubble([{ id: "s-indeterminado", tipo: "SELECTOR_VARIANTE", datos: { product_id: "prod-001", faltantes: ["color"], seleccion: { talla: "42" } } } as Bloque], onAction);
    fireEvent.click(await screen.findByRole("button", { name: "negro" }));
    expect(onAction).toHaveBeenCalledWith(expect.objectContaining({ id: "AGREGAR_AL_CARRITO", payload: { product_id: "prod-001", talla: "42", color: "negro" } }));
  });

  it("opens the sign-up tab from FORMULARIO REGISTRO", () => {
    const formulario = { id: "f1", tipo: "FORMULARIO", formulario: "REGISTRO" } as unknown as Bloque;
    bubble([formulario]);
    fireEvent.click(screen.getByRole("button", { name: "CREAR CUENTA" }));
    expect(useChatStore.getState().authOpen).toBe(true);
    expect(useChatStore.getState().authVista).toBe("registro");
  });

  it("pinta FORMULARIO LOGIN con el modal global y no inventa bloques sin datos", () => {
    const otros = [
      { id: "f2", tipo: "FORMULARIO", formulario: "LOGIN" },
      { id: "x", tipo: "LISTA_PEDIDOS" },
    ] as unknown as Bloque[];
    const { container } = bubble(otros);
    expect(screen.getByTestId("bloque-formulario-login")).toBeTruthy();
    expect(screen.queryByTestId("bloque-lista-pedidos")).toBeNull();
    expect(container.querySelectorAll("[data-testid^='bloque-']").length).toBe(1);
  });
  describe("ofertas sin campañas (#298)", () => {
    const vacia = { tipo: "LISTA_PROMOCIONES", datos: { promociones: [] } } as unknown as Bloque;

    it("oculta 'No hay promociones vigentes' cuando el mensaje trae productos en oferta", () => {
      bubble([vacia, CARRUSEL_OFERTAS], vi.fn());
      expect(screen.queryByText(/No hay promociones vigentes/)).toBeNull();
      expect(screen.queryByTestId("lista-promociones")).toBeNull();
      expect(screen.getByText("Nike Revolution 7")).toBeTruthy();
      expect(screen.getByText(/20% de ahorro/)).toBeTruthy();
    });

    it("mantiene el aviso si el carrusel no es de ofertas", () => {
      bubble([vacia, CARRUSEL], vi.fn());
      expect(screen.getByText(/No hay promociones vigentes/)).toBeTruthy();
    });

    it("mantiene el estado vacío cuando no hay campañas ni productos", () => {
      const sinProductos = { tipo: "CARRUSEL_PRODUCTOS", datos: { productos: [] } } as unknown as Bloque;
      bubble([vacia, sinProductos], vi.fn());
      expect(screen.getByText(/No hay promociones vigentes/)).toBeTruthy();
    });

    it("conserva el aviso de promociones no consultadas aunque haya productos", () => {
      const caida = { tipo: "LISTA_PROMOCIONES", datos: { promociones: [], unavailable: true } } as unknown as Bloque;
      bubble([caida, CARRUSEL], vi.fn());
      expect(screen.getByText(/No pudimos consultar las promociones/)).toBeTruthy();
    });

    it("muestra las campañas vigentes junto a los productos", () => {
      const conCampana = {
        tipo: "LISTA_PROMOCIONES",
        datos: { promociones: [{ promotion_id: "p1", name: "Cyber Running", valid_from: "2026-12-01T05:00:00Z", valid_until: null }] },
      } as unknown as Bloque;
      bubble([conCampana, CARRUSEL], vi.fn());
      expect(screen.getByText("Cyber Running")).toBeTruthy();
    });
  });
});
