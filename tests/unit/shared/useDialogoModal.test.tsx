// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useDialogoModal } from "@/shared/ui/useDialogoModal";

afterEach(cleanup);

/**
 * Simula un radiogroup con roving tabindex: solo "Dos" es tabulable.
 * El hook debe ignorar los `tabindex="-1"` al calcular el primero/último.
 */
function ModalPrueba() {
  const ref = useDialogoModal<HTMLDivElement>(() => {});
  return (
    <div data-capa-modal>
      <div ref={ref} role="dialog" aria-label="Prueba" tabIndex={-1}>
        <button type="button" role="radio" aria-checked="false" tabIndex={-1}>
          Uno
        </button>
        <button type="button" role="radio" aria-checked="true" tabIndex={0}>
          Dos
        </button>
        <button type="button" role="radio" aria-checked="false" tabIndex={-1}>
          Tres
        </button>
        <button type="button">Enviar</button>
      </div>
    </div>
  );
}

describe("useDialogoModal con roving tabindex (#212)", () => {
  it("enfoca el primer control realmente tabulable, no uno con tabindex=-1", () => {
    render(<ModalPrueba />);

    expect(document.activeElement?.textContent).toBe("Dos");
  });

  it("Shift+Tab desde el primer control tabulable envuelve al último", () => {
    render(<ModalPrueba />);

    const dos = screen.getByRole("radio", { name: "Dos" });
    dos.focus();
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });

    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Enviar" }));
  });
});
