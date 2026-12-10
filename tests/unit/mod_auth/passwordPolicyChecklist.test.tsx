// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { PasswordPolicyChecklist } from "@/modules/mod-auth/ui/forms/PasswordPolicyChecklist";

afterEach(cleanup);

it("marca las reglas cumplidas con el verde fuerte (5,14:1 sobre blanco)", () => {
  render(<PasswordPolicyChecklist politica={{ longitudMinima: 8 }} valor="Segura123" />);
  const etiqueta = screen.getByText("Al menos 8 caracteres");

  // `text-success-strong` (#1e7e34) sobre blanco a 12 px: 5,14:1.
  // `text-success-default` (#2f9e44) daba 3,44:1 en la evidencia de #214.
  expect(etiqueta.className).toContain("text-success-strong");
  expect(etiqueta.className).not.toContain("text-success-default");
  expect(etiqueta.parentElement?.querySelector("span")?.className).toContain("text-success-strong");
});

it("deja las reglas pendientes en gris, sin verde", () => {
  render(<PasswordPolicyChecklist politica={{ longitudMinima: 8 }} valor="abc" />);
  const etiqueta = screen.getByText("Al menos 8 caracteres");

  expect(etiqueta.className).toContain("text-text-secondary");
  expect(etiqueta.className).not.toContain("text-success-strong");
});
