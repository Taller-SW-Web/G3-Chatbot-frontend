// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import { BloqueCarrito } from "@/modules/mod-cart/ui/blocks/BloqueCarrito";
import type { DatosCarritoBloque } from "@/modules/mod-cart/domain/entities/DatosCarritoBloque";

describe("BloqueCarrito: gate de pago (SPEC-11)", () => {
  afterEach(cleanup);

  const baseDatos: DatosCarritoBloque = {
    lineas: [
      {
        item_id: "item-1",
        sku: "SKU-1",
        nombre: "Zapatilla running",
        cantidad: 1,
        precio: 150,
        disponible: true,
      },
    ],
    subtotal: 150,
    total: 150,
    promociones_ok: true,
  };

  it("permite pagar cuando el carrito tiene stock y promociones_ok", () => {
    const onPagar = vi.fn();
    const onVerCarrito = vi.fn();
    render(<BloqueCarrito datos={baseDatos} onPagar={onPagar} onVerCarrito={onVerCarrito} />);

    const btn = screen.getByTestId("btn-pagar") as HTMLButtonElement;
    expect(btn.textContent).toContain("IR A PAGAR");
    expect(btn.disabled).toBe(false);
    fireEvent.click(btn);
    expect(onPagar).toHaveBeenCalledTimes(1);
  });

  it("lista cada descuento del carrito en su propia línea", () => {
    render(
      <BloqueCarrito
        datos={{
          ...baseDatos,
          descuentos: [
            { nombre: "Ofertas", monto: 49.1, tipo: "PROMOCION" },
            { nombre: "Cupón CATALOGO10", monto: 17.99, tipo: "CUPON" },
          ],
        }}
        onPagar={vi.fn()}
        onVerCarrito={vi.fn()}
      />
    );
    expect(screen.getByText("Ofertas")).toBeTruthy();
    expect(screen.getByText("Cupón CATALOGO10")).toBeTruthy();
    expect(screen.getByText("S/ 49.10")).toBeTruthy();
    expect(screen.getByText("S/ 17.99")).toBeTruthy();
  });

  it("deshabilita pagar y muestra motivo si promociones_ok es false", () => {
    const onPagar = vi.fn();
    const datos: DatosCarritoBloque = {
      ...baseDatos,
      promociones_ok: false,
    };
    render(<BloqueCarrito datos={datos} onPagar={onPagar} onVerCarrito={vi.fn()} />);

    const btn = screen.getByTestId("btn-pagar") as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    const motivo = screen.getByText("No pudimos calcular promociones en este momento.");
    expect(btn.getAttribute("aria-describedby")).toBe(motivo.id);
    expect(motivo).toBeDefined();

    fireEvent.click(btn);
    expect(onPagar).not.toHaveBeenCalled();
  });

  it("deshabilita pagar si no hay líneas en el carrito", () => {
    const onPagar = vi.fn();
    const datos: DatosCarritoBloque = {
      ...baseDatos,
      lineas: [],
      subtotal: 0,
      total: 0,
    };
    render(<BloqueCarrito datos={datos} onPagar={onPagar} onVerCarrito={vi.fn()} />);

    const btn = screen.getByTestId("btn-pagar") as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(screen.getByText("Tu carrito está vacío.")).toBeDefined();

    fireEvent.click(btn);
    expect(onPagar).not.toHaveBeenCalled();
  });

  it("deshabilita pagar si ninguna línea está disponible y distingue estados", () => {
    const onPagar = vi.fn();
    const datos: DatosCarritoBloque = {
      ...baseDatos,
      lineas: [
        {
          item_id: "item-1",
          sku: "SKU-1",
          nombre: "Zapatilla running",
          cantidad: 1,
          precio: 150,
          disponible: false,
          nota: "Agotado",
        },
      ],
    };
    render(<BloqueCarrito datos={datos} onPagar={onPagar} onVerCarrito={vi.fn()} />);

    const btn = screen.getByTestId("btn-pagar") as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(screen.getByText("Los productos de tu carrito están agotados.")).toBeDefined();
    expect(screen.getByText("— Agotado")).toBeDefined();

    fireEvent.click(btn);
    expect(onPagar).not.toHaveBeenCalled();
  });

  it("permite pagar en caso mixto (una disponible + una no disponible)", () => {
    const onPagar = vi.fn();
    const datos: DatosCarritoBloque = {
      ...baseDatos,
      lineas: [
        {
          item_id: "item-1",
          sku: "SKU-1",
          nombre: "Zapatilla running",
          cantidad: 1,
          precio: 150,
          disponible: true,
        },
        {
          item_id: "item-2",
          sku: "SKU-2",
          nombre: "Medias deportivas",
          cantidad: 1,
          precio: 30,
          disponible: false,
        },
      ],
    };
    render(<BloqueCarrito datos={datos} onPagar={onPagar} onVerCarrito={vi.fn()} />);

    const btn = screen.getByTestId("btn-pagar") as HTMLButtonElement;
    expect(btn.disabled).toBe(false);
    expect(screen.getByText("— Ya no disponible")).toBeDefined();

    fireEvent.click(btn);
    expect(onPagar).toHaveBeenCalledTimes(1);
  });
});

describe("BloqueCarrito: precio por línea (#271)", () => {
  afterEach(cleanup);

  const baseDatos: DatosCarritoBloque = {
    lineas: [
      {
        item_id: "item-1",
        sku: "SKU-1",
        nombre: "Zapatilla running",
        cantidad: 2,
        precio: 150,
        disponible: true,
      },
    ],
    subtotal: 300,
    total: 300,
    promociones_ok: true,
  };

  function filaDeLaLinea(): HTMLElement {
    return screen.getByText(/Zapatilla running/).parentElement as HTMLElement;
  }

  it("sin campos nuevos pinta precio × cantidad como antes", () => {
    render(<BloqueCarrito datos={baseDatos} onPagar={vi.fn()} onVerCarrito={vi.fn()} />);

    const fila = filaDeLaLinea();
    expect(within(fila).getByText("S/ 300.00")).toBeTruthy();
    expect(fila.querySelector("s")).toBeNull();
    expect(within(fila).queryByText(/de ahorro/)).toBeNull();
  });

  it("con precio final y regular pinta el final por línea, el regular tachado y el ahorro", () => {
    const datos: DatosCarritoBloque = {
      ...baseDatos,
      lineas: [{ ...baseDatos.lineas[0], precio_regular: 150, precio_final: 120, ahorro_pct: 20 }],
      total: 240,
    };
    render(<BloqueCarrito datos={datos} onPagar={vi.fn()} onVerCarrito={vi.fn()} />);

    const fila = filaDeLaLinea();
    expect(within(fila).getByText("S/ 240.00")).toBeTruthy();
    expect(fila.querySelector("s")?.textContent).toBe("S/ 300.00");
    expect(within(fila).getByText("20% de ahorro")).toBeTruthy();
  });

  it("sin ahorro_pct conserva el regular tachado y omite el badge", () => {
    const datos: DatosCarritoBloque = {
      ...baseDatos,
      lineas: [{ ...baseDatos.lineas[0], precio_regular: 150, precio_final: 120 }],
      total: 240,
    };
    render(<BloqueCarrito datos={datos} onPagar={vi.fn()} onVerCarrito={vi.fn()} />);

    const fila = filaDeLaLinea();
    expect(fila.querySelector("s")?.textContent).toBe("S/ 300.00");
    expect(within(fila).queryByText(/de ahorro/)).toBeNull();
  });

  it("con la oferta vencida pinta solo el precio final", () => {
    const datos: DatosCarritoBloque = {
      ...baseDatos,
      lineas: [
        {
          ...baseDatos.lineas[0],
          cantidad: 1,
          precio_regular: 150,
          precio_final: 120,
          ahorro_pct: 20,
          oferta_hasta: "2020-01-01T00:00:00Z",
        },
      ],
      subtotal: 150,
      total: 120,
    };
    render(<BloqueCarrito datos={datos} onPagar={vi.fn()} onVerCarrito={vi.fn()} />);

    const fila = filaDeLaLinea();
    expect(fila.querySelector("s")).toBeNull();
    expect(within(fila).queryByText(/de ahorro/)).toBeNull();
    expect(within(fila).queryByText(/^Hasta el/)).toBeNull();
    expect(within(fila).getByText("S/ 120.00")).toBeTruthy();
  });
});

describe("BloqueCarrito: líneas legibles en el chat (#297)", () => {
  afterEach(cleanup);

  const linea = (n: number, extra: Partial<DatosCarritoBloque["lineas"][number]> = {}) => ({
    item_id: `item-${n}`,
    nombre: `Adidas Runfalcon 3.0 edición ${n} con nombre largo`,
    cantidad: n,
    precio: 249.9,
    disponible: true,
    ...extra,
  });

  it("muestra miniatura, nombre completo, variante y cantidad en cada línea", () => {
    const datos: DatosCarritoBloque = {
      lineas: [
        linea(1, { imagen: "https://cdn.example.com/runfalcon.jpg", variante: "38 / Gris" }),
        linea(2, { imagen: null }),
      ],
      subtotal: 749.7,
      total: 749.7,
      promociones_ok: true,
    };
    render(<BloqueCarrito datos={datos} onPagar={vi.fn()} onVerCarrito={vi.fn()} />);

    const [primera, segunda] = screen.getAllByTestId("linea-carrito-chat");
    expect(within(primera).getByRole("img", { name: "Adidas Runfalcon 3.0 edición 1 con nombre largo" })
      .getAttribute("src")).toBe("https://cdn.example.com/runfalcon.jpg");
    expect(within(primera).getByText("Adidas Runfalcon 3.0 edición 1 con nombre largo").className)
      .not.toContain("truncate");
    expect(within(primera).getByText("38 / Gris · Cantidad: 1")).toBeTruthy();
    // Sin imagen: placeholder, sin <img> roto; la cantidad se ve igual.
    expect(within(segunda).queryByRole("img", { name: /edición 2/ })?.tagName).not.toBe("IMG");
    expect(within(segunda).getByText("Cantidad: 2")).toBeTruthy();
  });
});
