// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ChatPage } from "@/modules/mod-chat/ui/ChatPage";
import type { Mensaje } from "@/modules/mod-chat/domain/entities/Mensaje";
import type { Bloque } from "@/modules/mod-chat/domain/entities/Bloque";
import { mapProductDetail } from "@/modules/mod-catalog/public";

const h = vi.hoisted(() => ({
  execute: vi.fn(),
  reload: vi.fn(),
  detalle: vi.fn(),
  disponibilidad: vi.fn(),
  chatState: { mensajes: [] as Mensaje[], estado: "listo" as string },
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/shared/di/container", () => ({ container: { chat: {}, catalogo: {} } }));
vi.mock("@/modules/mod-chat/application/ejecutarAccionChatUseCase", () => ({
  ejecutarAccionChatUseCase: h.execute,
}));
vi.mock("@/modules/mod-chat/application/useChat", () => ({
  useChat: () => ({
    mensajes: h.chatState.mensajes,
    borrador: null,
    estado: h.chatState.estado,
    error: null,
    incompleto: false,
    historialCargado: true,
    ultimoTexto: "",
    enviar: vi.fn(),
    reintentar: vi.fn(),
    recargar: vi.fn(),
    recargarSilencioso: h.reload,
  }),
}));
vi.mock("@/modules/mod-catalog/application/verDetalleProductoUseCase", () => ({
  verDetalleProductoUseCase: h.detalle,
}));
vi.mock("@/modules/mod-catalog/application/consultarDisponibilidadUseCase", () => ({
  consultarDisponibilidadUseCase: h.disponibilidad,
}));

const PRODUCTO = {
  ref: 1,
  product_id: "prod-001",
  name: "Nike Revolution 7",
  brand: "Nike",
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
  id: "carrusel-1",
  tipo: "CARRUSEL_PRODUCTOS",
  datos: { productos: [PRODUCTO] },
} as unknown as Bloque;

const MENSAJE_CARRUSEL: Mensaje = {
  id: "bot-carrusel",
  conversacionId: "fixture",
  rol: "bot",
  texto: "Te recomiendo estas zapatillas.",
  creadoEn: "2026-12-10T00:00:00Z",
  bloques: [CARRUSEL],
};

/** Acción rápida sin `product_id`: el `product_id` solo puede venir del resultado REST. */
const MENSAJE_ACCION_SIN_PRODUCTO: Mensaje = {
  id: "bot-accion-invalida",
  conversacionId: "fixture",
  rol: "bot",
  texto: "",
  creadoEn: "2026-12-10T00:00:00Z",
  bloques: [
    {
      id: "acciones-1",
      tipo: "ACCIONES_RAPIDAS",
      acciones: [{ id: "VER_DETALLE_PRODUCTO", etiqueta: "Ver detalle", payload: {} }],
    } as unknown as Bloque,
  ],
};

/** Respuesta REST del detalle: es la que fija el `product_id` del modal. */
function respuestaDetalle(producto: typeof PRODUCTO = PRODUCTO) {
  return {
    texto: `${producto.name}: ${producto.price_text}`,
    bloques: [
      { id: "detalle-1", tipo: "DETALLE_PRODUCTO", datos: { producto } },
    ] as Bloque[],
  };
}

function arbolChat(queryClient: QueryClient) {
  return (
    <QueryClientProvider client={queryClient}>
      <ChatPage conversationId="fixture" />
    </QueryClientProvider>
  );
}

function abrirChat(
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
) {
  return { ...render(arbolChat(queryClient)), queryClient };
}

/** Toca la tarjeta del carrusel y espera a que el detalle real termine de cargar. */
async function abrirDetalle() {
  fireEvent.click(
    await screen.findByRole("button", { name: "Ver detalle de Nike Revolution 7" })
  );
  await screen.findByRole("button", { name: "AGREGAR AL CARRITO" });
}

async function elegirVariante() {
  fireEvent.click(screen.getByRole("button", { name: "Color negro" }));
  fireEvent.click(screen.getByRole("button", { name: "42" }));
  const agregar = screen.getByRole("button", { name: "AGREGAR AL CARRITO" });
  await waitFor(() => expect((agregar as HTMLButtonElement).disabled).toBe(false));
  return agregar;
}

async function elegirTallaYColor() {
  const agregar = await elegirVariante();
  fireEvent.click(agregar);
}

beforeEach(() => {
  vi.clearAllMocks();
  h.chatState.estado = "listo";
  h.chatState.mensajes = [MENSAJE_CARRUSEL];
  h.reload.mockResolvedValue(undefined);
  h.execute.mockImplementation((_api: unknown, input: { accion: { tipo: string } }) => {
    if (input.accion.tipo === "VER_DETALLE_PRODUCTO") return Promise.resolve(respuestaDetalle());
    return Promise.resolve({ texto: "", bloques: [] as Bloque[] });
  });
  h.detalle.mockResolvedValue(mapProductDetail(PRODUCTO));
  h.disponibilidad.mockResolvedValue({ sku: "NIK-REV7-42-NEG", status: "DISPONIBLE" });
});

afterEach(cleanup);

it("abre el detalle al tocar una tarjeta y envía VER_DETALLE_PRODUCTO por REST", async () => {
  abrirChat();
  await abrirDetalle();

  const dialog = screen.getByRole("dialog", { name: "Detalle de producto" });
  expect(within(dialog).getByText("Nike Revolution 7")).toBeTruthy();
  expect(h.execute).toHaveBeenCalledWith({}, {
    conversacionId: "fixture",
    accion: { tipo: "VER_DETALLE_PRODUCTO", payload: { product_id: "prod-001" } },
  });
  // La acción se registró en el historial y el modal se abrió con el product_id del payload.
  expect(h.reload).toHaveBeenCalled();
  expect(h.detalle).toHaveBeenCalledWith({}, "prod-001");
});

it("abre el detalle con el product_id del bloque cuando la acción no lo trae", async () => {
  h.chatState.mensajes = [MENSAJE_ACCION_SIN_PRODUCTO];
  abrirChat();
  fireEvent.click(await screen.findByRole("button", { name: "Ver detalle" }));
  await screen.findByRole("button", { name: "AGREGAR AL CARRITO" });

  expect(h.execute).toHaveBeenCalledWith({}, {
    conversacionId: "fixture",
    accion: { tipo: "VER_DETALLE_PRODUCTO", payload: {} },
  });
  expect(h.detalle).toHaveBeenCalledWith({}, "prod-001");
});

it("muestra el error de la acción REST y no abre el detalle", async () => {
  h.execute.mockResolvedValue({
    texto: "",
    bloques: [
      { id: "error-1", tipo: "ERROR", code: "PRODUCTO_NO_DISPONIBLE", mensaje: "Sin stock" },
    ] as Bloque[],
  });
  abrirChat();
  fireEvent.click(
    await screen.findByRole("button", { name: "Ver detalle de Nike Revolution 7" })
  );

  expect(await screen.findByText("Producto no disponible.")).toBeTruthy();
  // El modal optimista (#295) se cierra cuando la acción REST lo rechaza.
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("abre el modal al instante con imagen, nombre y precio de la tarjeta (#295)", async () => {
  let responder!: (r: unknown) => void;
  h.execute.mockImplementation(() => new Promise((resolve) => { responder = resolve; }));
  h.detalle.mockReturnValue(new Promise(() => {}));
  abrirChat();
  fireEvent.click(
    await screen.findByRole("button", { name: "Ver detalle de Nike Revolution 7" })
  );

  // Antes de que responda la acción REST el modal ya muestra lo que la tarjeta tenía.
  const dialog = await screen.findByRole("dialog", { name: "Detalle de producto" });
  const previa = within(dialog).getByTestId("detalle-vista-previa");
  expect(within(previa).getByText("Nike Revolution 7")).toBeTruthy();
  expect(within(previa).getByText("S/ 279.90")).toBeTruthy();
  expect(within(previa).getByRole("img", { name: "Nike Revolution 7" })).toBeTruthy();
  expect(within(dialog).getByTestId("detalle-cargando").textContent).toContain("Cargando tallas y disponibilidad…");
  expect(h.detalle).toHaveBeenCalledWith({}, "prod-001");
  // La acción se envía igual por REST, sin la vista previa en el payload.
  expect(h.execute).toHaveBeenCalledWith({}, {
    conversacionId: "fixture",
    accion: { tipo: "VER_DETALLE_PRODUCTO", payload: { product_id: "prod-001" } },
  });
  await act(async () => responder(respuestaDetalle()));
  expect(screen.getByRole("dialog", { name: "Detalle de producto" })).toBeTruthy();
});

it("no habilita el CTA del detalle mientras la acción REST sigue en vuelo (#295)", async () => {
  let responder!: (r: unknown) => void;
  h.execute.mockImplementation(() => new Promise((resolve) => { responder = resolve; }));
  h.detalle.mockResolvedValue(mapProductDetail(PRODUCTO));
  abrirChat();
  fireEvent.click(
    await screen.findByRole("button", { name: "Ver detalle de Nike Revolution 7" })
  );

  const dialog = await screen.findByRole("dialog", { name: "Detalle de producto" });
  expect(within(dialog).getByTestId("detalle-vista-previa")).toBeTruthy();
  // Aunque el catálogo ya tenga el detalle cacheado, el CTA espera la confirmación REST.
  await waitFor(() => expect(h.detalle).toHaveBeenCalled());
  expect(screen.queryByRole("button", { name: "AGREGAR AL CARRITO" })).toBeNull();

  await act(async () => responder(respuestaDetalle()));
  expect(await screen.findByRole("button", { name: "AGREGAR AL CARRITO" })).toBeTruthy();
});

it("no reabre el detalle si el cliente lo cerró antes de la respuesta REST (#295)", async () => {
  let responder!: (r: unknown) => void;
  h.execute.mockImplementation(() => new Promise((resolve) => { responder = resolve; }));
  abrirChat();
  fireEvent.click(
    await screen.findByRole("button", { name: "Ver detalle de Nike Revolution 7" })
  );
  await screen.findByRole("dialog", { name: "Detalle de producto" });
  fireEvent.click(screen.getByRole("button", { name: "Cerrar detalle" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  await act(async () => responder(respuestaDetalle()));
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("cierra el modal optimista si la acción REST falla por red (#295)", async () => {
  h.execute.mockRejectedValue(new Error("network"));
  abrirChat();
  fireEvent.click(
    await screen.findByRole("button", { name: "Ver detalle de Nike Revolution 7" })
  );
  expect(await screen.findByTestId("error-accion")).toBeTruthy();
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("no abre el detalle si ni el payload ni el resultado traen product_id", async () => {
  h.chatState.mensajes = [MENSAJE_ACCION_SIN_PRODUCTO];
  h.execute.mockResolvedValue({ texto: "", bloques: [] });
  abrirChat();
  fireEvent.click(await screen.findByRole("button", { name: "Ver detalle" }));

  expect(await screen.findByTestId("error-accion")).toBeTruthy();
  expect(screen.queryByRole("dialog")).toBeNull();
  // La acción se envió igual por REST: el cliente ya no intercepta el detalle.
  expect(h.execute).toHaveBeenCalledTimes(1);
  expect(h.detalle).not.toHaveBeenCalled();
});

it("agrega la variante elegida con la acción AGREGAR_AL_CARRITO", async () => {
  abrirChat();
  await abrirDetalle();
  await elegirTallaYColor();

  await waitFor(() =>
    expect(h.execute).toHaveBeenCalledWith(expect.anything(), {
      conversacionId: "fixture",
      accion: {
        tipo: "AGREGAR_AL_CARRITO",
        payload: {
          product_id: "prod-001",
          sku: "NIK-REV7-42-NEG",
          talla: "42",
          color: "negro",
        },
      },
    })
  );
  expect(h.disponibilidad).toHaveBeenCalledWith({}, { sku: "NIK-REV7-42-NEG" });
});

it("cierra el detalle e invalida el carrito tras agregar", async () => {
  const vista = abrirChat();
  const invalidate = vi.spyOn(vista.queryClient, "invalidateQueries");
  await abrirDetalle();
  await elegirTallaYColor();

  await waitFor(() =>
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["carrito"] })
  );
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("mantiene el detalle abierto y avisa si AGREGAR_AL_CARRITO falla", async () => {
  h.execute.mockImplementation((_api: unknown, input: { accion: { tipo: string } }) => {
    if (input.accion.tipo === "VER_DETALLE_PRODUCTO") return Promise.resolve(respuestaDetalle());
    return Promise.reject(new Error("sin red"));
  });
  abrirChat();
  await abrirDetalle();
  await elegirTallaYColor();

  const aviso = await screen.findByTestId("detalle-aviso");
  expect(aviso.textContent).toContain("No se pudo completar la acción");
  expect(screen.getByRole("dialog")).toBeTruthy();
});

it("mantiene el detalle abierto si AGREGAR_AL_CARRITO responde un bloque ERROR", async () => {
  h.execute.mockImplementation((_api: unknown, input: { accion: { tipo: string } }) => {
    if (input.accion.tipo === "VER_DETALLE_PRODUCTO") return Promise.resolve(respuestaDetalle());
    return Promise.resolve({
      texto: "",
      bloques: [
        { id: "error-add", tipo: "ERROR", code: "STOCK_INSUFICIENTE", mensaje: "Sin stock" },
      ] as Bloque[],
    });
  });
  abrirChat();
  await abrirDetalle();
  await elegirTallaYColor();

  const aviso = await screen.findByTestId("detalle-aviso");
  expect(aviso.textContent).toContain("No hay stock suficiente");
  expect(screen.getByRole("dialog")).toBeTruthy();
});

it("no confirma el agregado del selector si la acción REST devuelve ERROR", async () => {
  h.chatState.mensajes = [
    {
      id: "bot-selector",
      conversacionId: "fixture",
      rol: "bot",
      texto: "",
      creadoEn: "2026-12-10T00:00:00Z",
      bloques: [
        {
          id: "selector-1",
          tipo: "SELECTOR_VARIANTE",
          datos: { product_id: "prod-001", faltantes: ["talla", "color"] },
        } as unknown as Bloque,
      ],
    },
  ];
  h.execute.mockResolvedValue({
    texto: "",
    bloques: [
      { id: "error-add", tipo: "ERROR", code: "STOCK_INSUFICIENTE", mensaje: "Sin stock" },
    ] as Bloque[],
  });
  abrirChat();

  fireEvent.click(await screen.findByRole("button", { name: "42" }));
  fireEvent.click(screen.getByRole("button", { name: "negro" }));

  expect(await screen.findByTestId("error-accion")).toBeTruthy();
  expect(screen.queryByTestId("selector-agregado")).toBeNull();
  // The failed attempt re-enables the selector instead of locking it forever.
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "negro" }).matches(":disabled")).toBe(false)
  );
});

it("avisa y deja el detalle abierto si el chat está ocupado al agregar", async () => {
  const vista = abrirChat();
  await abrirDetalle();
  await elegirVariante();
  h.chatState.estado = "enviando";
  vista.rerender(arbolChat(vista.queryClient));

  fireEvent.click(screen.getByRole("button", { name: "AGREGAR AL CARRITO" }));

  const aviso = await screen.findByTestId("detalle-aviso");
  expect(aviso.textContent).toContain("Espera a que termine la acción en curso");
  // Solo la acción de detalle llegó al REST; el clic de agregar no se perdió en silencio.
  expect(h.execute).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("dialog")).toBeTruthy();
});

it("muestra el modal de carga con role=status mientras el catálogo resuelve el detalle", async () => {
  let resolver!: (detalle: ReturnType<typeof mapProductDetail>) => void;
  h.detalle.mockReturnValue(
    new Promise((resolve) => {
      resolver = resolve;
    })
  );
  abrirChat();
  fireEvent.click(
    await screen.findByRole("button", { name: "Ver detalle de Nike Revolution 7" })
  );

  const cargando = await screen.findByTestId("detalle-cargando");
  expect(cargando.getAttribute("role")).toBe("status");
  await act(async () => resolver(mapProductDetail(PRODUCTO)));
  expect(await screen.findByRole("button", { name: "AGREGAR AL CARRITO" })).toBeTruthy();
});

it("muestra el error del detalle con role=alert y permite reintentar", async () => {
  h.detalle
    .mockRejectedValueOnce({ response: { status: 404, data: { code: "PRODUCTO_NO_DISPONIBLE" } } })
    .mockResolvedValueOnce(mapProductDetail(PRODUCTO));
  abrirChat();
  fireEvent.click(
    await screen.findByRole("button", { name: "Ver detalle de Nike Revolution 7" })
  );

  const error = await screen.findByTestId("detalle-error");
  expect(error.getAttribute("role")).toBe("alert");
  expect(screen.getByText("Producto no disponible.")).toBeTruthy();
  fireEvent.click(screen.getByText("Reintentar"));
  expect(await screen.findByRole("button", { name: "AGREGAR AL CARRITO" })).toBeTruthy();
});

it("distingue el detalle caído por red del error genérico", async () => {
  h.detalle
    .mockRejectedValueOnce(new Error("sin red"))
    .mockRejectedValueOnce({ response: { status: 500, data: { code: "ERROR" } } });
  abrirChat();
  fireEvent.click(
    await screen.findByRole("button", { name: "Ver detalle de Nike Revolution 7" })
  );

  expect(
    await screen.findByText(/No pudimos cargar el detalle\. Revisa tu conexión/)
  ).toBeTruthy();
  fireEvent.click(screen.getByText("Reintentar"));
  expect(await screen.findByText("No pudimos cargar el detalle del producto.")).toBeTruthy();
});

it("cierra el detalle con el botón de cerrar", async () => {
  abrirChat();
  await abrirDetalle();
  fireEvent.click(screen.getByRole("button", { name: "Cerrar detalle" }));
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("hereda el modal accesible de #264: role dialog y foco restaurado al cerrar", async () => {
  abrirChat();
  const tarjeta = await screen.findByRole("button", {
    name: "Ver detalle de Nike Revolution 7",
  });
  tarjeta.focus();
  fireEvent.click(tarjeta);
  await screen.findByRole("button", { name: "AGREGAR AL CARRITO" });

  const dialog = screen.getByRole("dialog", { name: "Detalle de producto" });
  expect(dialog.getAttribute("aria-modal")).toBe("true");
  fireEvent.keyDown(document, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(document.activeElement).toBe(tarjeta);
});

it("agrega un producto sin variantes con su único SKU", async () => {
  const unico = { ...PRODUCTO, has_variants: false, single_sku: "SKU-UNICO", variants: [] };
  h.chatState.mensajes = [
    {
      ...MENSAJE_CARRUSEL,
      bloques: [
        { id: "carrusel-unico", tipo: "CARRUSEL_PRODUCTOS", datos: { productos: [unico] } } as unknown as Bloque,
      ],
    },
  ];
  h.execute.mockImplementation((_api: unknown, input: { accion: { tipo: string } }) => {
    if (input.accion.tipo === "VER_DETALLE_PRODUCTO") return Promise.resolve(respuestaDetalle(unico));
    return Promise.resolve({ texto: "", bloques: [] as Bloque[] });
  });
  h.detalle.mockResolvedValue(mapProductDetail(unico));
  h.disponibilidad.mockResolvedValue({ sku: "SKU-UNICO", status: "DISPONIBLE" });
  abrirChat();
  await abrirDetalle();
  expect(screen.queryByRole("group", { name: "Talla" })).toBeNull();

  const agregar = screen.getByRole("button", { name: "AGREGAR AL CARRITO" });
  await waitFor(() => expect((agregar as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(agregar);
  await waitFor(() =>
    expect(h.execute).toHaveBeenCalledWith(expect.anything(), {
      conversacionId: "fixture",
      accion: {
        tipo: "AGREGAR_AL_CARRITO",
        payload: { product_id: "prod-001", sku: "SKU-UNICO" },
      },
    })
  );
});
