// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { ChatWindow } from "@/modules/mod-chat/ui/ChatWindow";
import type { ItemChat } from "@/modules/mod-chat/ui/chatPresentacion";

function item(parcial: Partial<ItemChat> & Pick<ItemChat, "clave" | "rol" | "texto">): ItemChat {
  return { bloques: [], streaming: false, ...parcial };
}

afterEach(cleanup);

describe("ChatWindow accesibilidad (issue #211)", () => {
  it("expone la lista de mensajes como región viva role=log", () => {
    render(
      <ChatWindow
        items={[
          item({ clave: "u-1", rol: "user", texto: "Hola" }),
          item({ clave: "b-1", rol: "bot", texto: "Respuesta lista" }),
        ]}
        typing={false}
      />
    );

    const log = screen.getByRole("log", { name: "Historial de la conversación" });
    expect(log.getAttribute("aria-live")).toBe("polite");
    expect(log.getAttribute("aria-relevant")).toBe("additions");
    expect(within(log).getByText("Hola")).toBeTruthy();
    expect(within(log).getByText("Respuesta lista")).toBeTruthy();
  });

  it("anuncia el indicador de escritura como status", () => {
    render(<ChatWindow items={[]} typing />);

    const estado = screen.getByRole("status");
    expect(estado.getAttribute("data-testid")).toBe("chat-typing");
    expect(estado.textContent).toContain("Escribiendo…");
  });

  it("oculta el borrador en streaming para anunciar el mensaje final una sola vez", () => {
    const borrador = item({
      clave: "borrador",
      rol: "bot",
      texto: "Respuesta en construcción",
      streaming: true,
    });
    const { rerender } = render(<ChatWindow items={[borrador]} typing={false} />);

    const log = screen.getByRole("log");
    expect(within(log).getByRole("status").textContent).toContain("Escribiendo…");
    expect(screen.getByText("Respuesta en construcción").closest('[aria-hidden="true"]')).not.toBeNull();
    expect(screen.getByTestId("message-bubble").hasAttribute("aria-live")).toBe(false);

    rerender(
      <ChatWindow
        items={[{ ...borrador, clave: "b-1", streaming: false }]}
        typing={false}
      />
    );

    const final = screen.getByText("Respuesta en construcción");
    expect(final.closest('[aria-hidden="true"]')).toBeNull();
    expect(screen.getByRole("log").contains(final)).toBe(true);
  });
});
