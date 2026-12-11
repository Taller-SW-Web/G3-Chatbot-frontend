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
  chatState: { mensajes: [] as Mensaje[] },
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
    estado: "listo",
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

/** Acción rápida sin `product_id`, como podría llegar de un bloque mal formado. */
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

function abrirChat(
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
) {
  return render(
    <QueryClientProvider client={queryClient}>
      <ChatPage conversationId="fixture" />
    </QueryClientProvider>
  );
}

/** Toca la tarjeta del carrusel y espera a que el detalle real termine de cargar. */
async function abrirDetalle() {
  fireEvent.click(
    await screen.findByRole("button", { name: "Ver detalle de Nike Revolution 7" })
  );
  await screen.findByRole("button", { name: "AGREGAR AL CARRITO" });
}

async function elegirTallaYColor() {
  fireEvent.click(screen.getByRole("button", { name: "Color negro" }));
  fireEvent.click(screen.getByRole("button", { name: "42" }));
  const agregar = screen.getByRole("button", { name: "AGREGAR AL CARRITO" });
  await waitFor(() => expect((agregar as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(agregar);
}

beforeEach(() => {
  vi.clearAllMocks();
  h.reload.mockResolvedValue(undefined);
  h.execute.mockResolvedValue({ texto: "", bloques: [] });
  h.detalle.mockResolvedValue(mapProductDetail(PRODUCTO));
  h.disponibilidad.mockResolvedValue({ sku: "NIK-REV7-42-NEG", status: "DISPONIBLE" });
  h.chatState.mensajes = [MENSAJE_CARRUSEL];
});

afterEach(cleanup);

it("abre el detalle del producto al tocar una tarjeta del carrusel", async () => {
  abrirChat();
  await abrirDetalle();

  const dialog = screen.getByRole("dialog", { name: "Detalle de producto" });
  expect(within(dialog).getByText("Nike Revolution 7")).toBeTruthy();
  expect(h.detalle).toHaveBeenCalledWith({}, "prod-001");
});

it("no envía VER_DETALLE_PRODUCTO a la acción del chat ni al LLM", async () => {
  abrirChat();
  await abrirDetalle();

  expect(h.execute).not.toHaveBeenCalledWith(
    expect.objectContaining({
      accion: expect.objectContaining({ tipo: "VER_DETALLE_PRODUCTO" }),
    })
  );
  expect(h.execute).not.toHaveBeenCalled();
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
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = vi.spyOn(queryClient, "invalidateQueries");
  abrirChat(queryClient);
  await abrirDetalle();
  await elegirTallaYColor();

  await waitFor(() =>
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["carrito"] })
  );
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("muestra el modal de carga mientras el catálogo resuelve el detalle", async () => {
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

  expect(await screen.findByTestId("detalle-cargando")).toBeTruthy();
  await act(async () => resolver(mapProductDetail(PRODUCTO)));
  expect(await screen.findByRole("button", { name: "AGREGAR AL CARRITO" })).toBeTruthy();
});

it("muestra el error del detalle y permite reintentar", async () => {
  h.detalle
    .mockRejectedValueOnce({ response: { status: 404, data: { code: "PRODUCTO_NO_DISPONIBLE" } } })
    .mockResolvedValueOnce(mapProductDetail(PRODUCTO));
  abrirChat();
  fireEvent.click(
    await screen.findByRole("button", { name: "Ver detalle de Nike Revolution 7" })
  );

  expect(await screen.findByTestId("detalle-error")).toBeTruthy();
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

it("no abre el detalle ni llama al chat si la acción no trae product_id", async () => {
  h.chatState.mensajes = [MENSAJE_ACCION_SIN_PRODUCTO];
  abrirChat();
  fireEvent.click(await screen.findByRole("button", { name: "Ver detalle" }));

  expect(await screen.findByTestId("error-accion")).toBeTruthy();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(h.execute).not.toHaveBeenCalled();
  expect(h.detalle).not.toHaveBeenCalled();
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
