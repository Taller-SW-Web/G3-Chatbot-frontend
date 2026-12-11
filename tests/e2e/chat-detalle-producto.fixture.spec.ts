import { test, expect, type Page, type Route } from "@playwright/test";

// Backend-less fixture for #237: tarjeta del carrusel → modal de detalle → agregar.
// El POST de las acciones se comprueba contra el contrato REST de SPEC-05 Req. 8:
// la tarjeta no llama al LLM ni resuelve el detalle solo en el cliente.
const convId = "33333333-3333-4333-8333-333333333333";
const product = {
  ref: 1,
  product_id: "fixture-shoe",
  name: "Zapatilla de prueba",
  brand: "Fixture",
  image: "https://cdn.example.com/fixture-shoe.jpg",
  price: "239.90",
  price_text: "S/ 239.90",
  short_description: "Zapatilla para probar el detalle del chat",
  has_variants: true,
  single_sku: null,
  availability: "DISPONIBLE",
  variants: [
    { sku: "FIX-42-NEG", talla: "42", color: "negro" },
    { sku: "FIX-42-BLA", talla: "42", color: "blanco" },
  ],
};
const carrusel = {
  id: "fixture-carrusel",
  tipo: "CARRUSEL_PRODUCTOS",
  datos: { productos: [product] },
};
const detalle = {
  id: "fixture-detalle",
  tipo: "DETALLE_PRODUCTO",
  datos: { producto: product },
};

/** BFF stateful mínimo: historial, detalle y agregar; sin LLM ni stream. */
async function bff(page: Page) {
  const historial: unknown[] = [
    {
      id: "fixture-bot",
      conversacionId: convId,
      rol: "bot",
      texto: "Te recomiendo esta zapatilla.",
      creadoEn: "2026-12-10T12:00:00Z",
      bloques: { blocks: [carrusel] },
    },
  ];
  const acciones: unknown[] = [];
  await page.route("**/api/v1/**", (route) =>
    route.fulfill({
      json: new URL(route.request().url()).pathname.endsWith("/carrito")
        ? { lineas: [], subtotal: 0, descuentos: [], costoEnvio: null, total: 0, avisos: [] }
        : [],
    })
  );
  await page.route("**/api/v1/catalogo/productos/fixture-shoe", (route) =>
    route.fulfill({ json: product })
  );
  await page.route("**/api/v1/catalogo/disponibilidad?*", (route) => {
    const sku = new URL(route.request().url()).searchParams.get("sku") ?? "";
    return route.fulfill({ json: [{ sku, status: "DISPONIBLE" }] });
  });
  await page.route(`**/api/v1/chat/conversaciones/${convId}/mensajes`, async (route: Route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: historial });
    const input = route.request().postDataJSON();
    acciones.push(input);
    if (input.accion?.tipo === "VER_DETALLE_PRODUCTO") {
      historial.push({
        id: "fixture-detalle-bot",
        conversacionId: convId,
        rol: "bot",
        texto: "Zapatilla de prueba: S/ 239.90",
        creadoEn: "2026-12-10T12:00:01Z",
        bloques: { blocks: [detalle] },
      });
      return route.fulfill({ json: { code: "OK", texto: "Detalle listo", bloques: [detalle], datos: {} } });
    }
    if (input.accion?.tipo === "AGREGAR_AL_CARRITO") {
      return route.fulfill({ json: { code: "OK", texto: "Agregado al carrito", bloques: [], datos: {} } });
    }
    return route.fulfill({ json: { code: "OK", texto: "", bloques: [], datos: {} } });
  });
  return acciones;
}

test("fixture carrusel → detalle → agregar viaja por REST y queda en historial", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const acciones = await bff(page);
  await page.goto(`/chat/${convId}`);

  await page.getByRole("button", { name: "Ver detalle de Zapatilla de prueba" }).click();

  const dialog = page.getByRole("dialog", { name: "Detalle de producto" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("Zapatilla de prueba")).toBeVisible();
  // La acción se envió por REST (mismo caso de uso que el LLM) y el detalle no abrió un stream.
  await expect.poll(() => acciones).toEqual([
    { accion: { tipo: "VER_DETALLE_PRODUCTO", payload: { product_id: "fixture-shoe" } } },
  ]);

  await dialog.getByRole("button", { name: "Color negro" }).click();
  await dialog.getByRole("button", { name: "42" }).click();
  const agregar = dialog.getByRole("button", { name: "AGREGAR AL CARRITO" });
  await expect(agregar).toBeEnabled();
  await agregar.click();

  await expect(dialog).toBeHidden();
  await expect.poll(() => acciones).toEqual([
    { accion: { tipo: "VER_DETALLE_PRODUCTO", payload: { product_id: "fixture-shoe" } } },
    {
      accion: {
        tipo: "AGREGAR_AL_CARRITO",
        payload: {
          product_id: "fixture-shoe",
          sku: "FIX-42-NEG",
          talla: "42",
          color: "negro",
        },
      },
    },
  ]);
});
