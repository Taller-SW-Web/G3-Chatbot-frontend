// @vitest-environment jsdom
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { abrirChatUseCase, useAbrirChat, ChatPage } from "@/modules/mod-chat/public";
import { useChatStore } from "@/shared/auth/chatStore";
import type { Mensaje } from "@/modules/mod-chat/domain/entities/Mensaje";

const h = vi.hoisted(() => ({
  push: vi.fn(),
  crearConversacion: vi.fn(),
  execute: vi.fn(),
  send: vi.fn(),
  reload: vi.fn(),
  chatState: {
    mensajes: [] as Mensaje[],
    estado: "inactivo" as "inactivo" | "cargando" | "enviando" | "error",
    historialCargado: true,
  },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: h.push }),
}));

vi.mock("@/shared/di/container", () => ({
  container: {
    chat: {
      crearConversacion: h.crearConversacion,
    },
  },
}));

vi.mock("@/modules/mod-chat/application/ejecutarAccionChatUseCase", () => ({
  ejecutarAccionChatUseCase: h.execute,
}));

vi.mock("@/modules/mod-chat/application/useChat", () => ({
  useChat: () => ({
    mensajes: h.chatState.mensajes,
    borrador: null,
    estado: h.chatState.estado,
    error: null,
    incompleto: false,
    historialCargado: h.chatState.historialCargado,
    ultimoTexto: "",
    enviar: h.send,
    reintentar: vi.fn(),
    recargar: vi.fn(),
    recargarSilencioso: h.reload,
  }),
}));

function renderChatPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ChatPage conversationId="conv-1" />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  h.crearConversacion.mockResolvedValue({ conversacionId: "conv-1" });
  h.execute.mockResolvedValue({ texto: "Listo", bloques: [] });
  h.send.mockResolvedValue(undefined);
  h.reload.mockResolvedValue(undefined);
  h.chatState.mensajes = [];
  h.chatState.estado = "inactivo";
  h.chatState.historialCargado = true;
  useChatStore.setState({
    primerMensaje: null,
    primeraAccion: null,
  });
});

afterEach(cleanup);

describe("abrirChatUseCase", () => {
  it("crea conversación, guarda primerMensaje, limpia primeraAccion y navega", async () => {
    const setPrimerMensaje = vi.fn();
    const setPrimeraAccion = vi.fn();
    const navegar = vi.fn();
    const api = { crearConversacion: vi.fn().mockResolvedValue({ conversacionId: "c/42" }) };

    const id = await abrirChatUseCase(
      api as never,
      { tipo: "mensaje", texto: "Tengo una consulta sobre mi pedido PED-1" },
      { setPrimerMensaje, setPrimeraAccion, navegar }
    );

    expect(id).toBe("c/42");
    expect(setPrimeraAccion).toHaveBeenCalledWith(null);
    expect(setPrimerMensaje).toHaveBeenCalledWith("Tengo una consulta sobre mi pedido PED-1");
    expect(navegar).toHaveBeenCalledWith("/chat/c%2F42");
  });

  it("crea conversación, guarda primeraAccion, limpia primerMensaje y navega", async () => {
    const setPrimerMensaje = vi.fn();
    const setPrimeraAccion = vi.fn();
    const navegar = vi.fn();
    const api = { crearConversacion: vi.fn().mockResolvedValue({ conversacionId: "conv-9" }) };

    const id = await abrirChatUseCase(
      api as never,
      { tipo: "accion", accion: { tipo: "MIS_RECLAMOS" } },
      { setPrimerMensaje, setPrimeraAccion, navegar }
    );

    expect(id).toBe("conv-9");
    expect(setPrimerMensaje).toHaveBeenCalledWith(null);
    expect(setPrimeraAccion).toHaveBeenCalledWith({ tipo: "MIS_RECLAMOS" });
    expect(navegar).toHaveBeenCalledWith("/chat/conv-9");
  });

  it("propaga el error sin tocar el store ni navegar si falla la creación", async () => {
    const setPrimerMensaje = vi.fn();
    const setPrimeraAccion = vi.fn();
    const navegar = vi.fn();
    const api = { crearConversacion: vi.fn().mockRejectedValue(new Error("caído")) };

    await expect(
      abrirChatUseCase(
        api as never,
        { tipo: "mensaje", texto: "Hola" },
        { setPrimerMensaje, setPrimeraAccion, navegar }
      )
    ).rejects.toThrow("caído");

    expect(setPrimerMensaje).not.toHaveBeenCalled();
    expect(setPrimeraAccion).not.toHaveBeenCalled();
    expect(navegar).not.toHaveBeenCalled();
  });
});

describe("useAbrirChat", () => {
  it("abrirConMensaje crea conversación, deja primerMensaje y navega", async () => {
    useChatStore.setState({ primeraAccion: { tipo: "MIS_PEDIDOS" } });
    const { result } = renderHook(() => useAbrirChat());

    let id: string | null = null;
    await act(async () => {
      id = await result.current.abrirConMensaje("Tengo una consulta sobre mi pedido PED-1");
    });

    expect(id).toBe("conv-1");
    expect(h.crearConversacion).toHaveBeenCalledTimes(1);
    expect(useChatStore.getState().primerMensaje).toBe("Tengo una consulta sobre mi pedido PED-1");
    expect(useChatStore.getState().primeraAccion).toBeNull();
    expect(h.push).toHaveBeenCalledWith("/chat/conv-1");
    // Stays busy after success: navigation is in flight and a second click must not create another conversation.
    expect(result.current.abriendo).toBe(true);
    expect(result.current.error).toBeNull();

    await act(async () => {
      expect(await result.current.abrirConMensaje("Otro clic")).toBeNull();
    });
    expect(h.crearConversacion).toHaveBeenCalledTimes(1);
  });

  it("abrirConAccion crea conversación, deja primeraAccion y navega", async () => {
    useChatStore.setState({ primerMensaje: "viejo" });
    const { result } = renderHook(() => useAbrirChat());

    let id: string | null = null;
    await act(async () => {
      id = await result.current.abrirConAccion("MIS_DEVOLUCIONES", { origen: "historial" });
    });

    expect(id).toBe("conv-1");
    expect(useChatStore.getState().primerMensaje).toBeNull();
    expect(useChatStore.getState().primeraAccion).toEqual({
      tipo: "MIS_DEVOLUCIONES",
      payload: { origen: "historial" },
    });
    expect(h.push).toHaveBeenCalledWith("/chat/conv-1");
  });

  it("ignora clics duplicados mientras está abriendo", async () => {
    let resolver!: (v: { conversacionId: string }) => void;
    h.crearConversacion.mockReturnValueOnce(
      new Promise<{ conversacionId: string }>((r) => {
        resolver = r;
      })
    );
    const { result } = renderHook(() => useAbrirChat());

    let primera!: Promise<string | null>;
    let segunda!: Promise<string | null>;
    act(() => {
      primera = result.current.abrirConMensaje("Mensaje 1");
      segunda = result.current.abrirConMensaje("Mensaje 2");
    });

    expect(result.current.abriendo).toBe(true);
    expect(h.crearConversacion).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolver({ conversacionId: "conv-1" });
      await primera;
      expect(await segunda).toBeNull();
    });

    expect(result.current.abriendo).toBe(true);
    expect(h.push).toHaveBeenCalledTimes(1);
  });

  it("expone error recuperable cuando falla la creación de conversación", async () => {
    h.crearConversacion.mockRejectedValueOnce(new Error("sin red"));
    const { result } = renderHook(() => useAbrirChat());

    let id: string | null = "algo";
    await act(async () => {
      id = await result.current.abrirConMensaje("Hola");
    });

    expect(id).toBeNull();
    expect(result.current.error).toMatch(/No pudimos abrir el chat/i);
    expect(result.current.abriendo).toBe(false);
    expect(h.push).not.toHaveBeenCalled();

    await act(async () => {
      id = await result.current.abrirConMensaje("Hola");
    });
    expect(id).toBe("conv-1");
    expect(result.current.error).toBeNull();
  });
});

describe("ChatPage consumo de inicio de conversación", () => {
  it("envía primerMensaje una sola vez cuando la conversación está vacía", async () => {
    useChatStore.setState({ primerMensaje: "Tengo una consulta sobre mi pedido PED-1" });
    renderChatPage();

    await waitFor(() =>
      expect(h.send).toHaveBeenCalledWith("Tengo una consulta sobre mi pedido PED-1")
    );
    expect(h.send).toHaveBeenCalledTimes(1);
    expect(useChatStore.getState().primerMensaje).toBeNull();
  });

  it("ejecuta primeraAccion una sola vez cuando la conversación está vacía", async () => {
    useChatStore.setState({ primeraAccion: { tipo: "MIS_PEDIDOS" } });
    renderChatPage();

    await waitFor(() =>
      expect(h.execute).toHaveBeenCalledWith(expect.anything(), {
        conversacionId: "conv-1",
        accion: { tipo: "MIS_PEDIDOS", payload: {} },
      })
    );
    expect(h.execute).toHaveBeenCalledTimes(1);
    expect(useChatStore.getState().primeraAccion).toBeNull();
    await waitFor(() => expect(h.reload).toHaveBeenCalledTimes(1));
  });

  it("no ejecuta primeraAccion si la conversación ya tiene mensajes", async () => {
    h.chatState.mensajes = [
      { id: "m1", conversacionId: "conv-1", rol: "bot", texto: "Hola", creadoEn: "2026-12-10T00:00:00Z" },
    ];
    useChatStore.setState({ primeraAccion: { tipo: "MIS_RECLAMOS" } });
    renderChatPage();

    await waitFor(() => expect(useChatStore.getState().primeraAccion).toBeNull());
    expect(h.execute).not.toHaveBeenCalled();
  });

  it("no descarta primeraAccion si estado está cargando/enviando y la ejecuta al quedar listo", async () => {
    h.chatState.estado = "cargando";
    useChatStore.setState({ primeraAccion: { tipo: "MIS_RECLAMOS" } });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { rerender } = render(
      <QueryClientProvider client={client}>
        <ChatPage conversationId="conv-1" />
      </QueryClientProvider>
    );

    expect(h.execute).not.toHaveBeenCalled();
    expect(useChatStore.getState().primeraAccion).toEqual({ tipo: "MIS_RECLAMOS" });

    h.chatState.estado = "inactivo";
    rerender(
      <QueryClientProvider client={client}>
        <ChatPage conversationId="conv-1" />
      </QueryClientProvider>
    );

    await waitFor(() =>
      expect(h.execute).toHaveBeenCalledWith(expect.anything(), {
        conversacionId: "conv-1",
        accion: { tipo: "MIS_RECLAMOS", payload: {} },
      })
    );
    expect(h.execute).toHaveBeenCalledTimes(1);
    expect(useChatStore.getState().primeraAccion).toBeNull();
  });

  it("ejecuta primeraAccion exactamente una vez bajo StrictMode", async () => {
    useChatStore.setState({ primeraAccion: { tipo: "MIS_RECLAMOS" } });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <StrictMode>
        <QueryClientProvider client={client}>
          <ChatPage conversationId="conv-1" />
        </QueryClientProvider>
      </StrictMode>
    );

    await waitFor(() =>
      expect(h.execute).toHaveBeenCalledWith(expect.anything(), {
        conversacionId: "conv-1",
        accion: { tipo: "MIS_RECLAMOS", payload: {} },
      })
    );
    expect(h.execute).toHaveBeenCalledTimes(1);
    expect(useChatStore.getState().primeraAccion).toBeNull();
    await waitFor(() => expect(h.reload).toHaveBeenCalledTimes(1));
  });
});
