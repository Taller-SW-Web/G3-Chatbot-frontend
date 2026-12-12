// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { MessageBubble } from "@/modules/mod-chat/ui/MessageBubble";
import { mapProductDetail } from "@/modules/mod-catalog/domain/entities/CatalogoUI";
import { faltantesDeSelector } from "@/modules/mod-chat/domain/utils/bloquesChat";
import type { Bloque, BloqueSelectorVariante } from "@/modules/mod-chat/domain/entities/Bloque";

const h = vi.hoisted(() => ({ detalle: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/shared/di/container", () => ({ container: { catalogo: {} } }));
vi.mock("@/modules/mod-catalog/application/verDetalleProductoUseCase", () => ({
  verDetalleProductoUseCase: h.detalle,
}));

const TALLAS = [
  { sku: "ADI-43", talla: "43", color: "Multicolor", availability: "AGOTADO" },
  { sku: "ADI-42", talla: "42", color: "Multicolor", availability: "DISPONIBLE" },
  { sku: "ADI-40", talla: "40", color: "Multicolor", availability: "DISPONIBLE" },
  { sku: "ADI-38", talla: "38", color: "Multicolor", availability: "STOCK_BAJO" },
];

const PRODUCTO = {
  ref: 1,
  product_id: "prod-adi",
  name: "Adidas Predator",
  brand: "brand-adi",
  image: "https://cdn.example.com/p/adi.jpg",
  price: "399.9",
  price_text: "S/ 399.90",
  short_description: "Botines",
  has_variants: true,
  single_sku: null,
  availability: "DISPONIBLE",
  variants: TALLAS.map(({ sku, talla, color }) => ({ sku, talla, color })),
};

function selector(datos: Record<string, unknown>): Bloque {
  return { id: "sel", tipo: "SELECTOR_VARIANTE", datos: { product_id: "prod-adi", ...datos } } as unknown as Bloque;
}

function bubble(bloque: Bloque, onAction = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  render(<MessageBubble rol="bot" texto="" bloques={[bloque]} onQuickAction={onAction} />, { wrapper });
  return onAction;
}

afterEach(() => {
  cleanup();
  h.detalle.mockReset();
});

describe("SELECTOR_VARIANTE con variantes agotadas", () => {
  it("el parser conserva variantes y normaliza la disponibilidad", () => {
    const pedido = faltantesDeSelector(
      selector({
        faltantes: ["talla"],
        variantes: [...TALLAS, { sku: "X", talla: null, color: null, availability: "otra" }, { nope: 1 }],
      }) as BloqueSelectorVariante
    );
    expect(pedido?.variantes).toHaveLength(5);
    expect(pedido?.variantes?.[0]).toEqual({ sku: "ADI-43", talla: "43", color: "Multicolor", availability: "AGOTADO" });
    expect(pedido?.variantes?.[4].availability).toBeNull();
  });

  it("sin variantes el parser devuelve null", () => {
    expect(faltantesDeSelector(selector({ faltantes: ["talla"] }) as BloqueSelectorVariante)?.variantes).toBeNull();
  });

  it("deshabilita la talla agotada y no se puede elegir", async () => {
    h.detalle.mockResolvedValue(mapProductDetail(PRODUCTO));
    const onAction = bubble(selector({ faltantes: ["talla"], seleccion: { color: "Multicolor" }, variantes: TALLAS }));
    const chip = await screen.findByRole("button", { name: /43.*agotado/i });
    expect((chip as HTMLButtonElement).disabled).toBe(true);
    expect(chip.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(chip);
    expect(onAction).not.toHaveBeenCalled();
  });

  it.each([["42"], ["38"]])("la talla %s (DISPONIBLE/STOCK_BAJO) sigue elegible", async (talla) => {
    h.detalle.mockResolvedValue(mapProductDetail(PRODUCTO));
    const onAction = bubble(selector({ faltantes: ["talla"], seleccion: { color: "Multicolor" }, variantes: TALLAS }));
    fireEvent.click(await screen.findByRole("button", { name: talla }));
    expect(onAction).toHaveBeenCalledWith(
      expect.objectContaining({ payload: expect.objectContaining({ talla, color: "Multicolor" }) })
    );
  });

  it.each([["INDETERMINADO"], [null]])("la disponibilidad %s no deshabilita", async (availability) => {
    h.detalle.mockResolvedValue(mapProductDetail(PRODUCTO));
    const variantes = TALLAS.map((v) => ({ ...v, availability }));
    const onAction = bubble(selector({ faltantes: ["talla"], seleccion: { color: "Multicolor" }, variantes }));
    fireEvent.click(await screen.findByRole("button", { name: "43" }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it("limpia una seleccion inicial que apunta a una combinacion agotada", async () => {
    h.detalle.mockResolvedValue(mapProductDetail(PRODUCTO));
    const onAction = bubble(selector({ faltantes: ["color"], seleccion: { talla: "43" }, variantes: TALLAS }));
    const chip = await screen.findByRole("button", { name: /43.*agotado/i });
    expect(chip.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(await screen.findByRole("button", { name: "Multicolor" }));
    expect(onAction).not.toHaveBeenCalled();
  });

  it("deshabilita el color agotado para la talla ya elegida", async () => {
    const variantes = [
      { sku: "A", talla: "42", color: "negro", availability: "AGOTADO" },
      { sku: "B", talla: "42", color: "blanco", availability: "DISPONIBLE" },
      { sku: "C", talla: "40", color: "negro", availability: "DISPONIBLE" },
    ];
    h.detalle.mockResolvedValue(
      mapProductDetail({ ...PRODUCTO, variants: variantes.map(({ sku, talla, color }) => ({ sku, talla, color })) })
    );
    const onAction = bubble(selector({ faltantes: ["color"], seleccion: { talla: "42" }, variantes }));
    const negro = await screen.findByRole("button", { name: /negro.*agotado/i });
    expect((negro as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("button", { name: "blanco" })).toBeTruthy();
    fireEvent.click(negro);
    expect(onAction).not.toHaveBeenCalled();
  });

  it("sin variantes se comporta como antes", async () => {
    h.detalle.mockResolvedValue(mapProductDetail(PRODUCTO));
    const onAction = bubble(selector({ faltantes: ["talla"], seleccion: { color: "Multicolor" } }));
    await waitFor(() => expect(screen.getByRole("button", { name: "43" })).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "43" }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});
