// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { EstadoPedido } from "@/modules/mod-orders/ui/blocks/EstadoPedido";

afterEach(cleanup);

describe("EstadoPedido (SPEC-17 · Scenario: Pedido en preparación)", () => {
  it("los pasos que aún no ocurren van en gris, sin icono de avance", () => {
    render(
      <EstadoPedido
        hitos={[
          { titulo: "Pedido registrado", fecha: "10/11/2026 10:00", done: true },
          { titulo: "En preparación", fecha: "10/11/2026 12:00", done: true },
          { titulo: "Despachado", fecha: "", done: false },
        ]}
      />
    );

    const pendiente = screen.getByText("Despachado");
    expect(pendiente.className).toContain("text-text-secondary");
    expect(screen.getByText("Pendiente")).toBeDefined();
    expect(screen.getByText("En preparación").className).toContain("text-text-primary");
    expect(document.querySelector(".bg-accent-volt")).toBeNull();
  });

  it("no repite el estado junto al título, destaca Entrega y Canal, y diferencia líneas por talla/color (#256)", () => {
    render(
      <EstadoPedido
        pedido={{
          pedidoId: "PED-2026-00139",
          fecha: "09/12/2026 14:00",
          total: "S/ 450.00",
          estado: "EN_PREPARACION",
          estadoEtiqueta: "En preparación",
          canal: "CHATBOT",
          envio: { direccion: "Av. Larco 1234", distrito: "Miraflores" },
          items: [
            { sku: "ADI-DUR-41", descripcion: "adidas Duramo SL", cantidad: 2, talla: "41", color: "Negro" },
            { sku: "ADI-DUR-42", descripcion: "adidas Duramo SL", cantidad: 1, talla: "42", color: "Blanco" },
          ],
        }}
        hitos={[
          { titulo: "Pedido registrado", fecha: "09/12/2026 14:00", done: true },
          { titulo: "En preparación", fecha: "09/12/2026 15:00", done: true },
        ]}
      />
    );

    expect(screen.getByText("Pedido PED-2026-00139")).toBeDefined();
    // "En preparación" aparece solo una vez (en la línea de tiempo, no junto al título)
    expect(screen.getAllByText("En preparación")).toHaveLength(1);
    const actual = screen.getByText("En preparación").closest("[aria-current]");
    expect(actual?.getAttribute("aria-current")).toBe("step");
    expect(screen.getByText("Entrega:").tagName).toBe("STRONG");
    expect(screen.getByText("Canal:").tagName).toBe("STRONG");
    expect(screen.getByText("2 × adidas Duramo SL (Talla 41 · Negro)")).toBeDefined();
    expect(screen.getByText("1 × adidas Duramo SL (Talla 42 · Blanco)")).toBeDefined();
  });

  it("diferencia líneas duplicadas del mismo producto por SKU cuando no viene talla ni color (#256)", () => {
    render(
      <EstadoPedido
        pedido={{
          pedidoId: "PED-2026-00140",
          fecha: "09/12/2026 14:00",
          total: "S/ 300.00",
          estado: "PAGADO",
          estadoEtiqueta: "Pago confirmado",
          canal: "CHATBOT",
          items: [
            { sku: "ADI-DUR-41", descripcion: "adidas Duramo SL", cantidad: 2 },
            { sku: "ADI-DUR-42", descripcion: "adidas Duramo SL", cantidad: 1 },
          ],
        }}
        hitos={[{ titulo: "Pago confirmado", fecha: "09/12/2026 14:05", done: true }]}
      />
    );

    expect(screen.getByText("2 × adidas Duramo SL (ADI-DUR-41)")).toBeDefined();
    expect(screen.getByText("1 × adidas Duramo SL (ADI-DUR-42)")).toBeDefined();
  });

  it("no rompe si el payload trae tipos inesperados en talla/color", () => {
    render(
      <EstadoPedido
        pedido={{
          pedidoId: "PED-2026-00141",
          fecha: "09/12/2026 14:00",
          total: "S/ 300.00",
          estado: "PAGADO",
          estadoEtiqueta: "Pago confirmado",
          canal: "CHATBOT",
          items: [
            {
              sku: "ADI-DUR-41",
              descripcion: "adidas Duramo SL",
              cantidad: 2,
              talla: 41 as unknown as string,
              color: { nombre: "Negro" } as unknown as string,
            },
            { sku: "ADI-DUR-42", descripcion: "adidas Duramo SL", cantidad: 1 },
          ],
        }}
        hitos={[{ titulo: "Pago confirmado", fecha: "09/12/2026 14:05", done: true }]}
      />
    );

    expect(screen.getByText("2 × adidas Duramo SL (ADI-DUR-41)")).toBeDefined();
    expect(screen.getByText("1 × adidas Duramo SL (ADI-DUR-42)")).toBeDefined();
  });
});
