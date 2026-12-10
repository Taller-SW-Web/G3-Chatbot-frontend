// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { mapProductDetail } from "@/modules/mod-catalog/domain/entities/CatalogoUI";
import { DetalleProducto } from "@/modules/mod-catalog/ui/blocks/DetalleProducto";
import { messiClub } from "@/shared/testing/fixtures/messiClub";

afterEach(cleanup);

const detalle = {
  ...messiClub,
  description: "Balón de fútbol con acabado texturizado para mayor control y durabilidad.",
  images: [
    "https://cdn.example.com/messi-1.jpg",
    "javascript:alert(1)",
    "https://cdn.example.com/messi-2.jpg",
  ],
  characteristics: [
    { nombre: "Material", valor: "Malla" },
    { nombre: "", valor: "sin nombre" },
    { nombre: "Uso", valor: {} },
  ],
  has_variants: true,
  variants: [
    { sku: "ADI-MESSI-40-BLA", talla: "40", color: "Blanco" },
    { sku: "ADI-MESSI-42-NEG", talla: "42", color: "Negro" },
  ],
};

describe("detalle de producto con descripción, galería y características (SPEC-09)", () => {
  it("mapea la galería segura y descarta características inválidas", () => {
    const p = mapProductDetail(detalle);

    expect(p.description).toBe(detalle.description);
    expect(p.images).toEqual([
      "https://cdn.example.com/messi-1.jpg",
      "https://cdn.example.com/messi-2.jpg",
    ]);
    expect(p.characteristics).toEqual([{ nombre: "Material", valor: "Malla" }]);
  });

  it("cae a la imagen de la tarjeta cuando el detalle no trae galería", () => {
    const p = mapProductDetail({ ...messiClub, images: undefined, description: null });

    expect(p.images).toEqual([messiClub.image]);
    expect(p.description).toBeUndefined();
  });

  it("pinta galería, descripción completa, características y resumen de variantes", () => {
    render(<DetalleProducto p={mapProductDetail(detalle)} />);

    expect(screen.getByTestId("detalle-galeria").querySelectorAll("img")).toHaveLength(2);
    expect(screen.getByTestId("detalle-descripcion").textContent).toBe(detalle.description);
    expect(screen.getByTestId("detalle-caracteristicas").textContent).toContain("Material");
    expect(screen.getByTestId("detalle-caracteristicas").textContent).toContain("Malla");
    expect(screen.getByTestId("detalle-variantes-resumen").textContent).toContain("40 · 42");
    expect(screen.getByTestId("detalle-variantes-resumen").textContent).toContain("Blanco · Negro");
    expect(screen.queryByText(/javascript:/)).toBeNull();
  });

  it("el modal puede ocultar su galería y el resumen de variantes", () => {
    render(
      <DetalleProducto
        p={mapProductDetail(detalle)}
        showGallery={false}
        showVariantSummary={false}
      />
    );

    expect(screen.queryByTestId("detalle-galeria")).toBeNull();
    expect(screen.queryByTestId("detalle-variantes-resumen")).toBeNull();
    expect(screen.getByTestId("detalle-descripcion")).toBeTruthy();
  });
});
