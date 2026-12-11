import { test, expect, type Page } from "@playwright/test";

/**
 * Hito 6 — shell a pantalla completa, enlace a Términos y teclado.
 *
 * Cubre:
 * - frontend#236: sin marco de celular ni fondo punteado; 100 % del viewport
 *   en 320×568 (WCAG 1.4.10), 390×844 (móvil) y 1440×900 (escritorio), con
 *   ancho máximo de lectura y sin scroll horizontal.
 * - frontend#241: enlace visible a /terminos desde el home sin sesión.
 * - frontend#242: Tab/Shift+Tab completos en home, /terminos y /privacidad,
 *   con foco visible y Enter para navegar.
 *
 * La API se mockea para que el recorrido sea determinista.
 */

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

const CARRITO_VACIO = {
  lineas: [],
  subtotal: 0,
  descuentos: [],
  costoEnvio: null,
  envio: null,
  total: 0,
  avisos: [],
  promociones_ok: true,
};

const json = (body: unknown, status = 200) => ({
  status,
  contentType: "application/json",
  body: JSON.stringify(body),
});

async function mockApi(page: Page, productos: (typeof PRODUCTO)[] = [PRODUCTO]) {
  await page.route("**/api/v1/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method();

    if (path === "/api/v1/sesion/refresh") {
      return route.fulfill({ status: 401, contentType: "application/problem+json", body: JSON.stringify({ status: 401, code: "REFRESCO_INVALIDO" }) });
    }
    if (path === "/api/v1/catalogo/promociones" && method === "GET") {
      return route.fulfill(json({ items: [] }));
    }
    if (path === "/api/v1/catalogo/productos" && method === "GET") {
      return route.fulfill(json({ items: productos, total: productos.length, partial: false }));
    }
    if (path === "/api/v1/carrito" && method === "GET") {
      return route.fulfill(json(CARRITO_VACIO));
    }
    return route.fulfill(json([]));
  });
}

/** Clave estable de un elemento enfocable: misma regla en DOM y en el recorrido. */
type Foco = {
  key: string;
  tag: string;
  href: string | null;
  outlineStyle: string;
  outlineWidth: string;
  enViewport: boolean;
};

/**
 * Tab/Shift+Tab hasta un elemento interactivo real. Ignora `nextjs-portal`
 * (el botón del dev overlay de Next no existe en producción) y `body`.
 */
async function tabHastaInteractivo(page: Page, atras = false): Promise<Foco> {
  for (let intento = 0; intento < 6; intento++) {
    await page.keyboard.press(atras ? "Shift+Tab" : "Tab");
    const foco = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      const cuerpo = document.body;
      if (!el || el === cuerpo) {
        return { key: "BODY", tag: "BODY", href: null, outlineStyle: "none", outlineWidth: "0px", enViewport: false };
      }
      const rect = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const propio = el.getAttribute("aria-label") ?? el.getAttribute("data-testid");
      const href = el.getAttribute("href");
      return {
        key: propio ?? (href ? `href:${href}:${(el.textContent ?? "").trim().slice(0, 40)}` : (el.textContent ?? "").trim().slice(0, 60)),
        tag: el.tagName.toLowerCase(),
        href,
        outlineStyle: cs.outlineStyle,
        outlineWidth: cs.outlineWidth,
        enViewport: rect.top >= 0 && rect.bottom <= window.innerHeight,
      };
    });
    if (foco.tag === "BODY" || foco.tag.includes("-")) continue;
    return foco;
  }
  throw new Error("Tab no alcanzó un elemento interactivo en 6 intentos");
}

/** Orden real del DOM (excluye ocultos, inertes, deshabilitados y el overlay de Next). */
async function enfocables(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const selector = [
      "a[href]",
      "button:not([disabled])",
      "input:not([disabled])",
      "select:not([disabled])",
      "textarea:not([disabled])",
      '[tabindex]:not([tabindex="-1"])',
    ].join(",");
    // Misma regla de clave que tabHastaInteractivo(), ejecutada en el navegador.
    const clave = (el: Element): string => {
      const propio = el.getAttribute("aria-label") ?? el.getAttribute("data-testid");
      if (propio) return propio;
      const href = el.getAttribute("href");
      if (href) return `href:${href}:${(el.textContent ?? "").trim().slice(0, 40)}`;
      return (el.textContent ?? "").trim().slice(0, 60) || el.tagName.toLowerCase();
    };
    return Array.from(document.querySelectorAll<HTMLElement>(selector))
      .filter((el) => {
        if (el.tagName.toLowerCase().includes("-")) return false;
        if (el.closest("[inert]")) return false;
        if (el.getAttribute("aria-hidden") === "true") return false;
        return el.getClientRects().length > 0;
      })
      .map(clave);
  });
}

async function expectFocoVisible(foco: Foco) {
  expect(foco.outlineStyle, `${foco.key} sin foco visible`).not.toBe("none");
  expect(parseFloat(foco.outlineWidth), `${foco.key} con foco demasiado fino`).toBeGreaterThanOrEqual(2);
  expect(foco.enViewport, `${foco.key} fuera del viewport`).toBe(true);
}

test.describe("shell a pantalla completa (#236)", () => {
  for (const vp of [
    { name: "320×568", width: 320, height: 568 },
    { name: "390×844", width: 390, height: 844 },
    { name: "1440×900", width: 1440, height: 900 },
  ]) {
    test(`el home ocupa el viewport ${vp.name} sin marco`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await mockApi(page);
      await page.goto("/");
      await expect(page.getByText("PRODUCTOS EN OFERTA")).toBeVisible();
      await expect(page.getByTestId("product-card")).toBeVisible();

      const medidas = await page.evaluate(() => {
        const shell = document.querySelector(".app-shell") as HTMLElement;
        const main = document.querySelector("main") as HTMLElement;
        const estiloShell = getComputedStyle(shell);
        const estiloBody = getComputedStyle(document.body);
        const tarjeta = document.querySelector('[data-testid="product-card"]') as HTMLElement;
        const agregar = document.querySelector('[data-testid="btn-agregar"]') as HTMLElement;
        const rect = (el: HTMLElement) => {
          const r = el.getBoundingClientRect();
          return { x: r.x, y: r.y, width: r.width, height: r.height };
        };
        return {
          shell: rect(shell),
          main: rect(main),
          tarjeta: rect(tarjeta),
          agregar: rect(agregar),
          borderRadius: estiloShell.borderRadius,
          borderWidth: estiloShell.borderTopWidth,
          boxShadow: estiloShell.boxShadow,
          bodyImage: estiloBody.backgroundImage,
          bodyPadding: estiloBody.padding,
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
          innerHeight: window.innerHeight,
        };
      });

      expect(medidas.shell.x).toBe(0);
      expect(medidas.shell.y).toBe(0);
      expect(medidas.shell.width).toBe(vp.width);
      expect(medidas.shell.height).toBe(vp.height);
      expect(medidas.borderRadius).toBe("0px");
      expect(medidas.borderWidth).toBe("0px");
      expect(medidas.boxShadow).toBe("none");
      expect(medidas.bodyImage).toBe("none");
      expect(medidas.bodyPadding).toBe("0px");
      expect(medidas.scrollWidth).toBeLessThanOrEqual(vp.width);

      // Ancho de lectura: fluido en móvil, 1200 px centrados en escritorio.
      expect(Math.round(medidas.main.width)).toBeLessThanOrEqual(1200);
      if (vp.width > 1200) {
        expect(Math.round(medidas.main.width)).toBe(1200);
        expect(Math.round(medidas.main.x)).toBe((vp.width - 1200) / 2);
      } else {
        expect(Math.round(medidas.main.width)).toBe(vp.width);
      }

      // La tarjeta y su “+” no se salen del viewport (320 px / WCAG 1.4.10).
      expect(medidas.tarjeta.x).toBeGreaterThanOrEqual(0);
      expect(medidas.tarjeta.x + medidas.tarjeta.width).toBeLessThanOrEqual(vp.width);
      expect(medidas.agregar.x + medidas.agregar.width).toBeLessThanOrEqual(vp.width);

      // Composición inferior y enlace legal visibles sin desplazar.
      await expect(page.getByLabel("Mensaje")).toBeInViewport();
      await expect(page.getByRole("link", { name: "Términos y condiciones" })).toBeInViewport();
      await expect(page.getByRole("link", { name: "Política de privacidad" }).last()).toBeInViewport();
    });
  }

  /**
   * #236 H-01: el hueco sobre el aviso de privacidad no debe venir de un
   * espaciador artificial (`min-h-[420px]`) ni permitir que la grilla lo pise.
   */
  async function medirHuecoOfertas(page: Page) {
    return page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll<HTMLElement>('[data-testid="product-card"]'));
      const grid = cards[0]?.parentElement as HTMLElement | undefined;
      const wrapper = grid?.parentElement as HTMLElement | undefined;
      const privacidad = Array.from(document.querySelectorAll("p")).find((p) =>
        p.textContent?.includes("Conversas con un asistente virtual")
      ) as HTMLElement | undefined;
      if (!grid || !wrapper || !privacidad) return null;
      const rGrid = grid.getBoundingClientRect();
      const rWrapper = wrapper.getBoundingClientRect();
      const rPriv = privacidad.getBoundingClientRect();
      return {
        gap: Math.round(rPriv.top - rGrid.bottom),
        overlap: Math.round(rGrid.bottom - rWrapper.bottom),
        minHeight: getComputedStyle(wrapper).minHeight,
      };
    });
  }

  test("la grilla de ofertas no deja un hueco artificial sobre el aviso de privacidad (H-01)", async ({ page }) => {
    await mockApi(page);
    for (const vp of [{ width: 1440, height: 900 }, { width: 1280, height: 800 }]) {
      await page.setViewportSize(vp);
      await page.goto("/");
      await expect(page.getByTestId("product-card")).toBeVisible();

      const medidas = await medirHuecoOfertas(page);
      expect(medidas, `${vp.width}×${vp.height} sin grilla o aviso`).not.toBeNull();
      // `gap-4` son 16 px; el antiguo `min-h-[420px]` lo llevaba a 171 px.
      expect(medidas!.gap).toBeGreaterThanOrEqual(0);
      expect(medidas!.gap).toBeLessThanOrEqual(32);
      expect(medidas!.minHeight).not.toBe("420px");
    }
  });

  test("la grilla completa no se superpone al aviso de privacidad", async ({ page }) => {
    const cuatro = Array.from({ length: 4 }, (_, i) => ({
      ...PRODUCTO,
      ref: i + 1,
      product_id: `p-${i + 1}`,
    }));
    await mockApi(page, cuatro);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await expect(page.getByTestId("product-card")).toHaveCount(4);

    const medidas = await medirHuecoOfertas(page);
    expect(medidas).not.toBeNull();
    // Antes el wrapper se encogía a 420 px y la grilla (541 px) tapaba el aviso.
    expect(medidas!.overlap).toBeLessThanOrEqual(0);
    expect(medidas!.gap).toBeGreaterThanOrEqual(0);
    expect(medidas!.gap).toBeLessThanOrEqual(32);
  });

  test("las páginas legales también ocupan el viewport", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const path of ["/terminos", "/privacidad"]) {
      await page.goto(path);
      const caja = await page.locator(".wf-phone").boundingBox();
      expect(caja, `${path} sin contenedor`).not.toBeNull();
      expect(Math.round(caja!.x)).toBe(0);
      expect(Math.round(caja!.y)).toBe(0);
      expect(Math.round(caja!.width)).toBe(390);
      expect(Math.round(caja!.height)).toBe(844);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    }
  });
});

test.describe("enlace a Términos y teclado (#241, #242)", () => {
  test("sin sesión el home muestra un enlace visible a Términos", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockApi(page);
    await page.goto("/");

    await expect(page.getByRole("button", { name: "INICIAR SESIÓN" })).toBeVisible();
    const terminos = page.getByRole("link", { name: "Términos y condiciones" });
    await expect(terminos).toBeVisible();
    await expect(terminos).toHaveAttribute("href", "/terminos");
    await expect(terminos).toBeInViewport();
    await expect(page.getByRole("navigation", { name: "Enlaces legales" })).toBeVisible();
  });

  test("Tab y Shift+Tab recorren todo el home sin trampas, con foco visible", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockApi(page);
    await page.goto("/");
    await expect(page.getByTestId("product-card")).toBeVisible();

    const esperados = await enfocables(page);
    // Menú, logo, sesión, carrito, orden, tarjeta (+ y detalle), privacidad,
    // acciones rápidas, compositor y los dos enlaces legales.
    expect(esperados.length).toBeGreaterThanOrEqual(14);

    const recorrido: string[] = [];
    for (let i = 0; i < esperados.length; i++) {
      const foco = await tabHastaInteractivo(page);
      await expectFocoVisible(foco);
      recorrido.push(foco.key);
    }
    expect(recorrido).toEqual(esperados);

    // Del último se vuelve al primero: no hay trampa ni salida al chrome.
    const vuelta = await tabHastaInteractivo(page);
    expect(vuelta.key).toBe(esperados[0]);

    // Shift+Tab recorre la misma lista en orden inverso.
    const reversa: string[] = [];
    for (let i = 0; i < esperados.length; i++) {
      const foco = await tabHastaInteractivo(page, true);
      await expectFocoVisible(foco);
      reversa.push(foco.key);
    }
    expect(reversa).toEqual([...esperados].reverse());
  });

  test("Enter navega de Términos a Privacidad y ambas páginas se recorren con el teclado", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockApi(page);
    await page.goto("/");

    // Recorrido real con Tab hasta el enlace del pie.
    let foco = await tabHastaInteractivo(page);
    while (foco.href !== "/terminos") {
      foco = await tabHastaInteractivo(page);
    }
    await expectFocoVisible(foco);
    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(/\/terminos$/);
    await expect(page.getByText("TÉRMINOS Y CONDICIONES", { exact: true })).toBeVisible();

    // Primero el botón Volver; después el enlace a privacidad.
    const volver = await tabHastaInteractivo(page);
    expect(volver.key).toBe("Volver");
    await expectFocoVisible(volver);

    const privacidad = await tabHastaInteractivo(page);
    expect(privacidad.href).toBe("/privacidad");
    await expectFocoVisible(privacidad);
    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(/\/privacidad$/);
    await expect(page.getByText("POLÍTICA DE PRIVACIDAD", { exact: true })).toBeVisible();

    // /privacidad solo tiene Volver arriba y VOLVER abajo: Shift+Tab desde el
    // primero debe llegar al último (sin trampa) y Tab volver al primero.
    const primero = await tabHastaInteractivo(page);
    expect(primero.key).toBe("Volver");
    const ultimo = await tabHastaInteractivo(page, true);
    expect(ultimo.key).not.toBe("BODY");
    await expectFocoVisible(ultimo);
    const vuelta = await tabHastaInteractivo(page);
    expect(vuelta.key).toBe("Volver");
  });
});
