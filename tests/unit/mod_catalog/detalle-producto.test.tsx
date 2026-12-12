// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { mapProductDetail } from "@/modules/mod-catalog/domain/entities/CatalogoUI";
import { DetalleProducto, ModalShell } from "@/modules/mod-catalog/ui/blocks/DetalleProducto";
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

  it("expone la galería como grupo con nombre accesible (WCAG 1.3.1)", () => {
    render(<DetalleProducto p={mapProductDetail(detalle)} />);

    const galeria = screen.getByRole("group", { name: "Imágenes del producto" });
    expect(galeria.getAttribute("data-testid")).toBe("detalle-galeria");
    expect(galeria.querySelectorAll("img")).toHaveLength(2);
  });

  it("pinta características con nombres repetidos sin duplicar claves", () => {
    render(
      <DetalleProducto
        p={mapProductDetail({
          ...detalle,
          characteristics: [
            { nombre: "Material", valor: "Malla" },
            { nombre: "Material", valor: "Cuero" },
          ],
        })}
      />
    );

    expect(screen.getAllByText("Material")).toHaveLength(2);
    expect(screen.getByTestId("detalle-caracteristicas").textContent).toContain("Cuero");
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

function ModalConDisparador() {
  const [abierto, setAbierto] = useState(false);
  return (
    <div>
      <button onClick={() => setAbierto(true)}>Ver detalle</button>
      {abierto && (
        <ModalShell title="Detalle de producto" onClose={() => setAbierto(false)}>
          <button onClick={() => setAbierto(false)}>Cerrar desde el contenido</button>
        </ModalShell>
      )}
    </div>
  );
}

describe("ModalShell: foco accesible (WCAG 2.4.3)", () => {
  it("enfoca el diálogo al abrir y devuelve el foco al disparador al cerrar", () => {
    render(<ModalConDisparador />);
    const disparador = screen.getByRole("button", { name: "Ver detalle" });
    disparador.focus();
    expect(document.activeElement).toBe(disparador);

    fireEvent.click(disparador);

    const dialogo = screen.getByRole("dialog", { name: "Detalle de producto" });
    expect(document.activeElement).toBe(dialogo);

    fireEvent.click(screen.getByRole("button", { name: "Cerrar desde el contenido" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(disparador);
  });
});

describe("ModalShell: botón cerrar siempre visible (#295)", () => {
  it("el encabezado con «Cerrar detalle» es sticky dentro del diálogo desplazable", () => {
    render(
      <ModalShell title="Detalle de producto" onClose={() => {}}>
        <p>Contenido largo</p>
      </ModalShell>
    );
    const encabezado = screen.getByTestId("modal-encabezado");
    expect(encabezado.className).toContain("sticky");
    expect(encabezado.className).toContain("top-0");
    expect(encabezado.className).toContain("bg-white");
    expect(encabezado.contains(screen.getByRole("button", { name: "Cerrar detalle" }))).toBe(true);
    // WCAG 2.4.11: el foco no queda oculto bajo el encabezado fijo.
    expect(screen.getByRole("dialog").className).toContain("scroll-pt-16");
    const cerrar = screen.getByRole("button", { name: "Cerrar detalle" });
    expect(cerrar.className).toContain("shrink-0");
    expect(cerrar.className).toContain("w-11");
    expect(cerrar.className).toContain("h-11");
  });
});
