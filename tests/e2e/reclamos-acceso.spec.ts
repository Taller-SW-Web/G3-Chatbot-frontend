import { test, expect } from "@playwright/test";

/**
 * frontend#254: el acceso "Crear reclamo" de la pestaña Reclamos debe caber en
 * 320 px y ser alcanzable/activable con el teclado. La API se mockea para que el
 * test no dependa del backend ni del LLM.
 */
const CONV = "33333333-3333-4333-8333-333333333333";

test("la pestaña Reclamos ofrece Crear reclamo a 320 px y se activa con el teclado", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });

  await page.route("**/api/v1/**", (route) => route.fulfill({ json: [] }));
  await page.route("**/api/v1/sesion/refresh", (route) =>
    route.fulfill({ json: { accessToken: "e2e-token", expiresIn: 900 } })
  );
  await page.route("**/api/v1/sesion/perfil", (route) =>
    route.fulfill({
      json: {
        nombreCompleto: "Ana Pérez",
        correo: "ana@example.com",
        celularVerificado: true,
        ultimoDocumento: null,
      },
    })
  );
  await page.route("**/api/v1/reclamos**", (route) =>
    route.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 20 } })
  );
  await page.route("**/api/v1/carrito**", (route) =>
    route.fulfill({
      json: { lineas: [], subtotal: 0, descuentos: [], costoEnvio: null, total: 0, avisos: [] },
    })
  );
  await page.route("**/api/v1/chat/conversaciones", (route) => {
    if (route.request().method() === "POST") {
      return route.fulfill({ status: 201, json: { conversacionId: CONV } });
    }
    return route.fulfill({ json: [] });
  });

  await page.goto("/pedidos/reclamos");

  const boton = page.getByRole("button", { name: "CREAR RECLAMO" });
  await expect(boton).toBeVisible();

  const caja = await boton.boundingBox();
  expect(caja).not.toBeNull();
  expect(caja!.x).toBeGreaterThanOrEqual(0);
  expect(caja!.x + caja!.width).toBeLessThanOrEqual(320);
  expect(caja!.height).toBeGreaterThanOrEqual(24);

  await boton.focus();
  await expect(boton).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`/chat/${CONV}`));
});
