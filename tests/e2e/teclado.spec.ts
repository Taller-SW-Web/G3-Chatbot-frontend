import { test, expect, type Page } from "@playwright/test";

// frontend#242 · WCAG 2.1.1 (Teclado), 2.4.3 (Orden del foco) y 2.4.7 (Foco visible):
// Home y las páginas legales se recorren y se leen solo con el teclado.

/** Pulsa Tab hasta que el foco cumpla `llego`; falla si no lo alcanza en `max` pasos. */
async function tabularHasta(page: Page, llego: () => Promise<boolean>, max = 40) {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press("Tab");
    if (await llego()) return;
  }
  throw new Error(`El foco no llegó al destino en ${max} pulsaciones de Tab`);
}

const enfocado = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    return {
      tag: el?.tagName.toLowerCase() ?? "",
      nombre: (el?.getAttribute("aria-label") || el?.textContent || "").trim(),
      href: el?.getAttribute("href") ?? null,
      contorno: el ? getComputedStyle(el).outlineStyle : "none",
    };
  });

test.describe("Recorrido con teclado (frontend#242)", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("Home: Tab llega al enlace de privacidad con foco visible y Shift+Tab regresa", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Política de privacidad" })).toBeVisible();

    await tabularHasta(page, async () => (await enfocado(page)).href === "/privacidad");
    expect((await enfocado(page)).contorno).not.toBe("none");

    // Shift+Tab sale del enlace hacia atrás y Tab vuelve a él: no hay trampas de foco.
    await page.keyboard.press("Shift+Tab");
    expect((await enfocado(page)).href).not.toBe("/privacidad");
    await page.keyboard.press("Tab");
    expect((await enfocado(page)).href).toBe("/privacidad");

    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/privacidad$/);
  });

  for (const { ruta, region } of [
    { ruta: "/privacidad", region: "Contenido de la política de privacidad" },
    { ruta: "/terminos", region: "Contenido de los términos y condiciones" },
  ]) {
    test(`${ruta}: el texto se desplaza con el teclado y se llega al botón final`, async ({ page }) => {
      await page.goto(ruta);
      const main = page.getByRole("main", { name: region });
      await expect(main).toBeVisible();

      await tabularHasta(page, async () => (await enfocado(page)).tag === "main");
      expect((await enfocado(page)).nombre).toBe(region);
      expect((await enfocado(page)).contorno).not.toBe("none");

      await page.keyboard.press("PageDown");
      await expect.poll(() => main.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);

      // El recorrido continúa hasta el "VOLVER" del final, sin quedar atrapado.
      await tabularHasta(page, async () => (await enfocado(page)).nombre === "VOLVER");
    });
  }

  test("/terminos: el enlace a la política se activa con Enter", async ({ page }) => {
    await page.goto("/terminos");
    await tabularHasta(page, async () => (await enfocado(page)).href === "/privacidad");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/privacidad$/);
  });
});
