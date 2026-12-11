import { test, expect } from "@playwright/test";

// Flujo A: home renderiza banner + grid (SPEC-05/06)
test("home muestra hero y destacados", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("ENCUENTRA TU")).toBeVisible();
  await expect(page.getByText("PRODUCTOS EN OFERTA")).toBeVisible();
});

test("home banner keeps its content on a short viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 667 });
  await page.goto("/");
  const hero = page.getByRole("button", { name: "Ver ofertas Inka Athletics" });

  // Una slide por promoción real (frontend#183): se recorren las que haya.
  await expect(hero).toBeVisible();
  const indicadores = page.getByRole("button", { name: /^Banner \d/ });
  const pausa = page.getByTestId("banner-pausa");
  if (await pausa.count()) await pausa.click();
  const slides = Math.max(1, await indicadores.count());
  for (let slide = 1; slide <= slides; slide++) {
    if (slides > 1) {
      await indicadores.nth(slide - 1).click();
      await expect(hero.getByText(`${slide} / ${slides}`, { exact: true })).toBeVisible();
    }
    const layout = await hero.evaluate((element) => {
      const pill = Array.from(element.querySelectorAll("span")).find((span) =>
        span.textContent?.trim() === "OFERTAS DE LA SEMANA"
      );
      const title = element.querySelector(".font-heading");
      const subtitle = element.querySelector("[data-testid='banner-promocion']");
      const cta = Array.from(element.querySelectorAll("span")).find((span) =>
        span.textContent?.startsWith("VER OFERTAS")
      );
      const scrollArea = element.parentElement;
      const bottom = element.getBoundingClientRect().bottom;
      return {
        contentFits: element.scrollHeight <= element.clientHeight,
        pillFits: !!pill && pill.getBoundingClientRect().bottom <= bottom,
        titleFits: !!title && title.getBoundingClientRect().bottom <= bottom,
        subtitleFits: !!subtitle && subtitle.getBoundingClientRect().bottom <= bottom,
        ctaFits: !!cta && cta.getBoundingClientRect().bottom <= bottom,
        pageScrolls: !!scrollArea && scrollArea.scrollHeight > scrollArea.clientHeight,
      };
    });
    expect(layout).toEqual({
      contentFits: true,
      pillFits: true,
      titleFits: true,
      subtitleFits: true,
      ctaFits: true,
      // El scroll vertical de la pantalla depende del catálogo; lo relevante
      // es que el contenido del banner quepa en su altura.
      pageScrolls: expect.any(Boolean),
    });
  }
});

test("el campo de mensaje permanece dentro de la pantalla principal", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  const shell = await page.locator(".app-shell").boundingBox();
  const campo = await page.getByLabel("Mensaje").boundingBox();
  expect(shell).not.toBeNull();
  expect(campo).not.toBeNull();
  expect(campo!.y).toBeGreaterThanOrEqual(shell!.y);
  expect(campo!.y + campo!.height).toBeLessThanOrEqual(shell!.y + shell!.height);

  await page.getByText("PRODUCTOS EN OFERTA").evaluate((heading) => {
    heading.closest(".overflow-y-auto")?.scrollTo(0, 500);
  });
  await expect(page.getByLabel("Mensaje")).toBeVisible();
});

test("el ojo permite mostrar y ocultar las contraseñas del modal", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "INICIAR SESIÓN" }).first().click();

  const acceso = page.getByLabel("Contraseña", { exact: true });
  await expect(acceso).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Mostrar contraseña" }).click();
  await expect(acceso).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Ocultar contraseña" }).click();
  await expect(acceso).toHaveAttribute("type", "password");

  await page.getByRole("button", { name: "CREAR CUENTA" }).click();
  const confirmacion = page.getByLabel("Confirmar contraseña", { exact: true });
  await page.getByRole("button", { name: "Mostrar confirmación de contraseña" }).click();
  await expect(confirmacion).toHaveAttribute("type", "text");
});
