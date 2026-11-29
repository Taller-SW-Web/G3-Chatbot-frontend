// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { RatingPopup } from "@/modules/mod-checkout/ui/RatingPopup";

const onClose = vi.fn();
const h = vi.hoisted(() => ({ calificarCompra: vi.fn() }));

vi.mock("@/shared/di/container", () => ({
  container: { checkout: { calificarCompra: h.calificarCompra } },
}));

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  h.calificarCompra.mockResolvedValue(undefined);
});
afterEach(cleanup);

function montar() {
  return render(<RatingPopup pedidoId="PED-1" onClose={onClose} />);
}

describe("RatingPopup (SPEC-24 Req. 7)", () => {
  it("pide elegir estrellas antes de enviar", () => {
    montar();

    const enviar = screen.getByRole("button", { name: "ENVIAR CALIFICACIÓN" }) as HTMLButtonElement;
    expect(enviar.disabled).toBe(true);
    expect(screen.getByText("Toca las estrellas")).toBeDefined();
  });

  it("responde distinto según la calificación", () => {
    montar();

    fireEvent.click(screen.getByRole("radio", { name: "5 estrellas" }));
    expect(screen.getByText(/5\/5 .*Gracias/)).toBeDefined();

    fireEvent.click(screen.getByRole("radio", { name: "3 estrellas" }));
    expect(screen.getByText("3/5 Tomamos nota")).toBeDefined();

    fireEvent.click(screen.getByRole("radio", { name: "1 estrella" }));
    expect(screen.getByText(/1\/5 .*falló/)).toBeDefined();
  });

  it("resalta la estrella bajo el cursor", () => {
    montar();

    const cuarta = screen.getByRole("radio", { name: "4 estrellas" });
    fireEvent.mouseEnter(cuarta);
    expect(cuarta.className).toContain("text-action-primary");
    fireEvent.mouseLeave(cuarta);
    expect(cuarta.className).toContain("text-border-default");
  });

  it("registra la valoración en el chatbot y agradece", async () => {
    montar();

    fireEvent.click(screen.getByRole("radio", { name: "4 estrellas" }));
    fireEvent.change(screen.getByLabelText("Comentario de la compra"), {
      target: { value: "Llegó rápido" },
    });
    fireEvent.click(screen.getByRole("button", { name: "ENVIAR CALIFICACIÓN" }));

    expect(await screen.findByText("¡GRACIAS POR TU OPINIÓN!")).toBeDefined();
    expect(h.calificarCompra).toHaveBeenCalledWith("PED-1", 4, "Llegó rápido");
    expect(screen.getByText(/4\/5 estrellas/)).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "ENTENDIDO" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("trata el 409 como valoración ya registrada", async () => {
    h.calificarCompra.mockRejectedValueOnce({ response: { status: 409, data: { code: "YA_CALIFICADO" } } });
    montar();
    fireEvent.click(screen.getByRole("radio", { name: "5 estrellas" }));
    fireEvent.click(screen.getByRole("button", { name: "ENVIAR CALIFICACIÓN" }));

    expect(await screen.findByText("¡GRACIAS POR TU OPINIÓN!")).toBeDefined();
  });

  it("mantiene el popup si el guardado falla", async () => {
    h.calificarCompra.mockRejectedValueOnce(new Error("sin red"));
    montar();
    fireEvent.click(screen.getByRole("radio", { name: "3 estrellas" }));
    fireEvent.click(screen.getByRole("button", { name: "ENVIAR CALIFICACIÓN" }));

    expect(await screen.findByText("No pudimos guardar tu opinión")).toBeDefined();
    expect(screen.getByRole("button", { name: "ENVIAR CALIFICACIÓN" })).toBeDefined();
  });

  it("recuerda el descarte por pedido y no vuelve a mostrarse", () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Ahora no" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem("compra-calificacion-descartada:PED-1")).toBe("1");
  });
});

describe("RatingPopup accesible (frontend#190)", () => {
  it("tiene nombre accesible y Escape equivale a Ahora no", () => {
    montar();

    const dialogo = screen.getByRole("dialog", { name: "Califica tu compra" });
    expect(dialogo.contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem("compra-calificacion-descartada:PED-1")).toBe("1");
  });

  it("Tab no sale del diálogo", () => {
    montar();

    const dialogo = screen.getByRole("dialog", { name: "Califica tu compra" });
    const controles = Array.from(dialogo.querySelectorAll<HTMLElement>("button:not([disabled]), textarea"));
    controles[controles.length - 1].focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(controles[0]);
  });

  describe("Navegación por teclado y roving tabindex en radiogroup (WCAG 2.2 / Issue #209)", () => {
    it("roving tabindex: solo una estrella tiene tabIndex 0 a la vez", () => {
      montar();
      const s1 = screen.getByRole("radio", { name: "1 estrella" });
      const s2 = screen.getByRole("radio", { name: "2 estrellas" });
      const s3 = screen.getByRole("radio", { name: "3 estrellas" });
      const s4 = screen.getByRole("radio", { name: "4 estrellas" });
      const s5 = screen.getByRole("radio", { name: "5 estrellas" });

      // Inicialmente sin estrellas seleccionadas: solo la primera tiene tabIndex 0
      expect(s1.tabIndex).toBe(0);
      expect(s2.tabIndex).toBe(-1);
      expect(s3.tabIndex).toBe(-1);
      expect(s4.tabIndex).toBe(-1);
      expect(s5.tabIndex).toBe(-1);

      // Al seleccionar la estrella 3: solo la estrella 3 tiene tabIndex 0
      fireEvent.click(s3);
      expect(s1.tabIndex).toBe(-1);
      expect(s2.tabIndex).toBe(-1);
      expect(s3.tabIndex).toBe(0);
      expect(s4.tabIndex).toBe(-1);
      expect(s5.tabIndex).toBe(-1);
    });

    it("flechas derecha y abajo avanzan la estrella y actualizan el foco", () => {
      montar();
      const s1 = screen.getByRole("radio", { name: "1 estrella" });
      const s2 = screen.getByRole("radio", { name: "2 estrellas" });

      s1.focus();
      fireEvent.keyDown(s1, { key: "ArrowRight" });
      expect(document.activeElement).toBe(s2);
      expect(s2.getAttribute("aria-checked")).toBe("true");

      const s3 = screen.getByRole("radio", { name: "3 estrellas" });
      fireEvent.keyDown(s2, { key: "ArrowDown" });
      expect(document.activeElement).toBe(s3);
      expect(s3.getAttribute("aria-checked")).toBe("true");
    });

    it("flechas izquierda y arriba retroceden la estrella y actualizan el foco", () => {
      montar();
      const s4 = screen.getByRole("radio", { name: "4 estrellas" });
      fireEvent.click(s4);
      s4.focus();

      const s3 = screen.getByRole("radio", { name: "3 estrellas" });
      fireEvent.keyDown(s4, { key: "ArrowLeft" });
      expect(document.activeElement).toBe(s3);
      expect(s3.getAttribute("aria-checked")).toBe("true");

      const s2 = screen.getByRole("radio", { name: "2 estrellas" });
      fireEvent.keyDown(s3, { key: "ArrowUp" });
      expect(document.activeElement).toBe(s2);
      expect(s2.getAttribute("aria-checked")).toBe("true");
    });

    it("flechas envuelven circularmente (1 -> 5 y 5 -> 1)", () => {
      montar();
      const s1 = screen.getByRole("radio", { name: "1 estrella" });
      const s5 = screen.getByRole("radio", { name: "5 estrellas" });

      s1.focus();
      fireEvent.keyDown(s1, { key: "ArrowLeft" });
      expect(document.activeElement).toBe(s5);
      expect(s5.getAttribute("aria-checked")).toBe("true");

      fireEvent.keyDown(s5, { key: "ArrowRight" });
      expect(document.activeElement).toBe(s1);
      expect(s1.getAttribute("aria-checked")).toBe("true");
    });

    it("teclas Home y End van a los extremos (1 y 5)", () => {
      montar();
      const s3 = screen.getByRole("radio", { name: "3 estrellas" });
      const s1 = screen.getByRole("radio", { name: "1 estrella" });
      const s5 = screen.getByRole("radio", { name: "5 estrellas" });

      fireEvent.click(s3);
      s3.focus();

      fireEvent.keyDown(s3, { key: "Home" });
      expect(document.activeElement).toBe(s1);
      expect(s1.getAttribute("aria-checked")).toBe("true");

      fireEvent.keyDown(s1, { key: "End" });
      expect(document.activeElement).toBe(s5);
      expect(s5.getAttribute("aria-checked")).toBe("true");
    });

    it("teclas Space y Enter seleccionan la estrella", () => {
      montar();
      const s2 = screen.getByRole("radio", { name: "2 estrellas" });
      s2.focus();

      fireEvent.keyDown(s2, { key: " " });
      expect(s2.getAttribute("aria-checked")).toBe("true");

      const s4 = screen.getByRole("radio", { name: "4 estrellas" });
      s4.focus();
      fireEvent.keyDown(s4, { key: "Enter" });
      expect(s4.getAttribute("aria-checked")).toBe("true");
    });
  });
});
