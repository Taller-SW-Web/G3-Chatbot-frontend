// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ChatWindow } from "@/modules/mod-chat/ui/ChatWindow";
import type { ItemChat } from "@/modules/mod-chat/ui/chatPresentacion";
import type { Bloque } from "@/modules/mod-chat/domain/entities/Bloque";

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
  id: "carrusel-1",
  tipo: "CARRUSEL_PRODUCTOS",
  datos: { productos: [PRODUCTO] },
} as unknown as Bloque;

const ITEMS: ItemChat[] = [
  {
    clave: "b-1",
    rol: "bot",
    texto: "Mira estos productos.",
    bloques: [CARRUSEL],
    streaming: false,
  },
];

afterEach(cleanup);

describe("carga al agregar desde el carrusel del chat (issue #238)", () => {
  it("muestra 'Agregando…' sobre el carrusel pulsado con aria-busy y role=status", () => {
    const onQuickAction = vi.fn();
    const { rerender } = render(
      <ChatWindow items={ITEMS} typing={false} onQuickAction={onQuickAction} pendingActionId={null} />
    );

    fireEvent.click(screen.getByRole("button", { name: "Agregar Nike Revolution 7" }));
    expect(onQuickAction).toHaveBeenCalledWith(
      expect.objectContaining({ id: "AGREGAR_AL_CARRITO", payload: { product_id: "prod-001" } })
    );

    // Mientras la acción está en curso el chat deja de ofrecer onQuickAction:
    // el carrusel queda inerte y el aviso vive fuera de ese subárbol.
    rerender(
      <ChatWindow items={ITEMS} typing={false} pendingActionId="AGREGAR_AL_CARRITO" />
    );

    const carrusel = screen.getByTestId("bloque-carrusel-productos");
    expect(carrusel.getAttribute("aria-busy")).toBe("true");
    expect(
      screen.getByRole("button", { name: "Agregar Nike Revolution 7" }).closest("[inert]")
    ).not.toBeNull();

    const aviso = screen.getByTestId("carrusel-agregando");
    expect(aviso.getAttribute("role")).toBe("status");
    expect(aviso.getAttribute("aria-live")).toBe("polite");
    expect(aviso.textContent).toContain("Agregando…");
  });

  it("retira el aviso y el aria-busy cuando la acción termina", async () => {
    let resolver: (() => void) | undefined;
    const onQuickAction = vi.fn(
      () => new Promise<void>((resolve) => { resolver = resolve; })
    );
    const { rerender } = render(
      <ChatWindow
        items={ITEMS}
        typing={false}
        onQuickAction={onQuickAction}
        pendingActionId="AGREGAR_AL_CARRITO"
      />
    );

    // Sin click previo en el carrusel no hay aviso: el alta pudo salir del detalle.
    expect(screen.queryByTestId("carrusel-agregando")).toBeNull();
    expect(screen.getByTestId("bloque-carrusel-productos").getAttribute("aria-busy")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Agregar Nike Revolution 7" }));
    expect(screen.getByTestId("carrusel-agregando")).toBeTruthy();
    expect(screen.getByTestId("bloque-carrusel-productos").getAttribute("aria-busy")).toBe("true");

    resolver?.();
    await waitFor(() => expect(screen.queryByTestId("carrusel-agregando")).toBeNull());
    expect(screen.getByTestId("bloque-carrusel-productos").getAttribute("aria-busy")).toBeNull();

    rerender(<ChatWindow items={ITEMS} typing={false} pendingActionId={null} />);
    expect(screen.queryByTestId("carrusel-agregando")).toBeNull();
  });
});
