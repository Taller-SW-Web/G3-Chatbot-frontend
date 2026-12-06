import { test, expect, type Page } from "@playwright/test";

/**
 * Regresiones de accesibilidad y carrito anónimo detectadas con G6 operativo (#214).
 * La API se mockea para que el test sea determinista y no dependa del catálogo real.
 */

const CONV = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

const PROMOS = [
  { promotion_id: "p1", name: "CHATBOT · Equípate para jugar", valid_from: "2026-11-25T00:00:00Z", valid_until: "2026-12-10T00:00:00Z" },
  { promotion_id: "p2", name: "CHATBOT · Corre por más", valid_from: "2026-11-25T00:00:00Z", valid_until: "2026-12-10T00:00:00Z" },
  { promotion_id: "p3", name: "CHATBOT · Completa tu entrenamiento", valid_from: "2026-11-25T00:00:00Z", valid_until: "2026-12-10T00:00:00Z" },
];

const PRODUCTO = {
  ref: 1,
  product_id: "p-1",
  name: "adidas Duramo SL",
  brand: "adidas",
  brand_id: "b-1",
  image: null,
  price: "229.00",
  regular_price: "229.00",
  offer_price: "179.90",
  savings_pct: 21,
  offer_valid_until: "2026-12-25",
  price_text: "S/ 179.90",
  short_description: "adidas Duramo SL, referencia IE7261.",
  has_variants: false,
  single_sku: "ADI-7261-42",
  availability: "DISPONIBLE",
  missing_data: [],
  variants: [],
};

const CARRITO = {
  lineas: [
    {
      item_id: "it-1",
      sku: "ADI-7261-42",
      nombre: "adidas Duramo SL",
      variante: "42 / Negro",
      cantidad: 1,
      precio: 229,
      disponible: true,
      imagen: null,
      nota: null,
    },
  ],
  subtotal: 229,
  descuentos: [],
  costoEnvio: null,
  envio: null,
  total: 229,
  avisos: [],
  promociones_ok: true,
};

const json = (body: unknown, status = 200) => ({
  status,
  contentType: "application/json",
  body: JSON.stringify(body),
});

const problem = (status: number, code: string) => ({
  status,
  contentType: "application/problem+json",
  body: JSON.stringify({ status, code }),
});

async function mockApi(page: Page) {
  await page.route("**/api/v1/sesion/refresh", (route) => route.fulfill(problem(401, "REFRESCO_INVALIDO")));
  await page.route("**/api/v1/catalogo/promociones", (route) => route.fulfill(json({ items: PROMOS })));
  await page.route("**/api/v1/catalogo/productos?*", (route) =>
    route.fulfill(json({ items: [PRODUCTO], total: 1, total_scope: "catalog", mensaje: "", partial: false }))
  );
  await page.route("**/api/v1/chat/conversaciones/buscar**", (route) => route.fulfill(json([])));
  await page.route("**/api/v1/chat/conversaciones**", (route) => {
    const url = new URL(route.request().url());
    if (route.request().method() === "POST" && url.pathname.endsWith("/conversaciones")) {
      return route.fulfill(json({ conversacionId: CONV }, 201));
    }
    if (url.pathname.endsWith(`/conversaciones/${CONV}/mensajes`)) {
      return route.fulfill(
        json([
          { id: "m-1", conversacionId: CONV, rol: "user", texto: "adidas", creadoEn: "2026-12-06T10:00:00Z" },
          {
            id: "m-2",
            conversacionId: CONV,
            rol: "bot",
            texto: "Encontré productos adidas para ti.",
            creadoEn: "2026-12-06T10:00:05Z",
            bloques: [
              {
                id: "b-1",
                tipo: "CARRUSEL_PRODUCTOS",
                datos: {
                  productos: Array.from({ length: 4 }, (_, i) => ({
                    ...PRODUCTO,
                    ref: i + 1,
                    product_id: `p-${i + 1}`,
                    name: `adidas Modelo ${i + 1}`,
                  })),
                  variant: "recomendacion",
                  total: 4,
                  siguiente: null,
                },
              },
            ],
          },
        ])
      );
    }
    return route.fulfill(json([]));
  });
  await page.route("**/api/v1/carrito**", (route) => {
    const url = new URL(route.request().url());
    if (route.request().method() === "POST" && url.pathname.endsWith("/items")) {
      return route.fulfill(json({ mensaje: "ok" }));
    }
    if (route.request().method() === "GET" && url.searchParams.get("conversacionId")) {
      return route.fulfill(json(CARRITO));
    }
    return route.fulfill(problem(404, "RECURSO_NO_ENCONTRADO"));
  });
}

test("los indicadores del banner tienen un área táctil de al menos 24×24 (WCAG 2.5.8)", async ({ page }) => {
  await mockApi(page);
  await page.goto("/");

  const indicadores = page.getByRole("button", { name: /^Banner \d/ });
  await expect(indicadores).toHaveCount(PROMOS.length);

  for (let i = 0; i < PROMOS.length; i++) {
    const caja = await indicadores.nth(i).boundingBox();
    expect(caja, `indicador ${i + 1} sin caja`).not.toBeNull();
    expect(caja!.width).toBeGreaterThanOrEqual(24);
    expect(caja!.height).toBeGreaterThanOrEqual(24);
  }

  // El punto visible sigue midiendo 8 px de alto.
  const punto = await indicadores.nth(1).evaluate((boton) => {
    const span = boton.querySelector("span");
    if (!span) return null;
    const r = span.getBoundingClientRect();
    return { alto: Math.round(r.height), ancho: Math.round(r.width) };
  });
  expect(punto).toEqual({ alto: 8, ancho: 8 });
});

test("el carrito anónimo muestra el ítem agregado después de recargar /carrito", async ({ page }) => {
  await mockApi(page);
  await page.goto("/");
  await page.locator("[data-testid='btn-agregar']").first().click();

  const carrito = page.getByRole("button", { name: "Ver carrito" });
  await expect(carrito).toBeVisible();
  await expect
    .poll(async () => page.evaluate(() => JSON.parse(localStorage.getItem("g3-chat-storage") || "{}").state?.carrito?.count ?? 0), {
      timeout: 15000,
    })
    .toBe(1);

  await page.goto("/carrito");
  await expect(page.getByText("adidas Duramo SL", { exact: false })).toBeVisible();
  await expect(page.getByText("S/ 229.00").first()).toBeVisible();
  await expect(page.getByText("Tu carrito está vacío", { exact: false })).toHaveCount(0);
});

test("a 1440×900 el '+' del carrusel del chat no queda tapado por el compositor", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockApi(page);
  await page.goto(`/chat/${CONV}`);

  await expect(page.getByTestId("bloque-carrusel-productos")).toBeVisible();
  await page.evaluate(() => {
    const scroller = document.querySelector("[role='log']")?.closest(".overflow-y-auto");
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
  });

  const composer = await page.getByTestId("chat-composer").boundingBox();
  expect(composer).not.toBeNull();

  const botones = page.getByRole("button", { name: /^Agregar adidas Modelo/ });
  const total = await botones.count();
  expect(total).toBeGreaterThan(0);

  for (let i = 0; i < total; i++) {
    const caja = await botones.nth(i).boundingBox();
    expect(caja, `botón ${i} sin caja`).not.toBeNull();
    expect(caja!.y + caja!.height).toBeLessThanOrEqual(composer!.y);
  }

  // El último botón recibe el puntero: no hay una capa encima.
  const ultimo = botones.nth(total - 1);
  const caja = await ultimo.boundingBox();
  const enPunto = await page.evaluate(
    ({ x, y }) => {
      const el = document.elementFromPoint(x, y);
      return el ? (el.closest("button")?.getAttribute("aria-label") ?? el.tagName) : null;
    },
    { x: caja!.x + caja!.width / 2, y: caja!.y + caja!.height / 2 }
  );
  expect(enPunto).toContain("Agregar adidas Modelo");
});

test("buscar sin resultados sale del estado de carga y muestra el vacío", async ({ page }) => {
  await mockApi(page);
  await page.goto("/buscar?q=adidas");

  await expect(page.getByText("No encontramos conversaciones con “adidas”.", { exact: false })).toBeVisible();
  await expect(page.getByText("Buscando conversaciones…", { exact: false })).toHaveCount(0);
});
