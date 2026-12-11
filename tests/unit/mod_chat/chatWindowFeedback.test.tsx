// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ChatWindow } from "@/modules/mod-chat/ui/ChatWindow";
import type { ItemChat } from "@/modules/mod-chat/ui/chatPresentacion";

const h = vi.hoisted(() => ({ enviarReaccion: vi.fn() }));
vi.mock("@/shared/di/container", () => ({
  container: { chat: { enviarReaccion: h.enviarReaccion } },
}));

function bot(clave: string, texto: string, streaming = false): ItemChat {
  return { clave, rol: "bot", texto, bloques: [], streaming };
}

/** Contenedor del mensaje + su fila de feedback (el padre directo de la burbuja). */
function filaDe(texto: string): HTMLElement {
  const burbuja = screen.getByText(texto).closest('[data-testid="message-bubble"]');
  expect(burbuja?.parentElement).toBeTruthy();
  return burbuja?.parentElement as HTMLElement;
}

beforeEach(() => {
  vi.clearAllMocks();
  h.enviarReaccion.mockResolvedValue(undefined);
});
afterEach(cleanup);

describe("reacciones solo en la última respuesta (SPEC-24 Req. 1)", () => {
  it("solo el último mensaje consolidado ofrece pulgares; los anteriores solo copian", () => {
    render(
      <ChatWindow
        items={[bot("b-1", "Primera respuesta"), bot("b-2", "Segunda respuesta")]}
        typing={false}
      />
    );

    const primera = filaDe("Primera respuesta");
    const segunda = filaDe("Segunda respuesta");

    expect(within(segunda).getAllByRole("button")).toHaveLength(3);
    expect(within(primera).queryByRole("button", { name: "Me sirvió" })).toBeNull();
    expect(within(primera).queryByRole("button", { name: "No me sirvió" })).toBeNull();
    expect(within(primera).getByRole("button", { name: "Copiar respuesta" })).toBeTruthy();
    expect(within(primera).queryByTestId("reaccion-registrada")).toBeNull();

    expect(screen.getAllByRole("button", { name: "Copiar respuesta" })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "Me sirvió" })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "No me sirvió" })).toHaveLength(1);
  });

  it("al llegar una respuesta nueva mueve los pulgares y deja la reacción anterior como estado estático", async () => {
    const { rerender } = render(
      <ChatWindow
        items={[bot("b-1", "Primera respuesta"), bot("b-2", "Segunda respuesta")]}
        typing={false}
      />
    );

    fireEvent.click(within(filaDe("Segunda respuesta")).getByRole("button", { name: "Me sirvió" }));
    await waitFor(() => expect(h.enviarReaccion).toHaveBeenCalledWith("b-2", "POSITIVE"));

    rerender(
      <ChatWindow
        items={[
          bot("b-1", "Primera respuesta"),
          bot("b-2", "Segunda respuesta"),
          bot("b-3", "Tercera respuesta"),
        ]}
        typing={false}
      />
    );

    const segunda = filaDe("Segunda respuesta");
    const tercera = filaDe("Tercera respuesta");

    expect(within(segunda).queryByRole("button", { name: "Me sirvió" })).toBeNull();
    expect(within(segunda).getByRole("img", { name: "Reacción registrada: me sirvió" })).toBeTruthy();
    expect(within(segunda).getByRole("button", { name: "Copiar respuesta" })).toBeTruthy();
    expect(within(tercera).getByRole("button", { name: "Me sirvió" })).toBeTruthy();
    expect(within(tercera).getByRole("button", { name: "No me sirvió" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Me sirvió" })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "No me sirvió" })).toHaveLength(1);
  });

  it("muestra la reacción negativa anterior como estado estático, sin botones para cambiarla", async () => {
    const { rerender } = render(
      <ChatWindow items={[bot("b-1", "Respuesta única")]} typing={false} />
    );

    fireEvent.click(within(filaDe("Respuesta única")).getByRole("button", { name: "No me sirvió" }));
    await waitFor(() => expect(h.enviarReaccion).toHaveBeenCalledWith("b-1", "NEGATIVE"));

    rerender(
      <ChatWindow
        items={[bot("b-1", "Respuesta única"), bot("b-2", "Respuesta nueva")]}
        typing={false}
      />
    );

    const anterior = filaDe("Respuesta única");
    expect(within(anterior).queryByRole("button", { name: "No me sirvió" })).toBeNull();
    expect(
      within(anterior).getByRole("img", { name: "Reacción registrada: no me sirvió" })
    ).toBeTruthy();
    expect(within(filaDe("Respuesta nueva")).getByRole("button", { name: "No me sirvió" })).toBeTruthy();
  });

  it("un borrador en streaming no arrebata los pulgares al último mensaje consolidado", () => {
    render(
      <ChatWindow
        items={[bot("b-1", "Respuesta lista"), bot("borrador", "Escribiendo", true)]}
        typing={false}
      />
    );

    expect(within(filaDe("Respuesta lista")).getByRole("button", { name: "Me sirvió" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Me sirvió" })).toHaveLength(1);
  });
});

describe("copiar en respuestas anteriores (sin regresión)", () => {
  it("copia el texto de un mensaje que ya no permite votar", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });

    render(
      <ChatWindow
        items={[bot("b-1", "Texto de la primera"), bot("b-2", "Texto de la segunda")]}
        typing={false}
      />
    );

    fireEvent.click(
      within(filaDe("Texto de la primera")).getByRole("button", { name: "Copiar respuesta" })
    );

    await waitFor(() => expect(writeText).toHaveBeenCalledWith("Texto de la primera"));
    expect(h.enviarReaccion).not.toHaveBeenCalled();
  });
});
