// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement, type ReactNode } from "react";
import { AppShell } from "@/shared/ui/shell/AppShell";
import { useChatStore } from "@/shared/auth/chatStore";

const nav = vi.hoisted(() => ({ push: vi.fn(), back: vi.fn() }));
const api = vi.hoisted(() => ({
  refreshSession: vi.fn(),
  fetchProfile: vi.fn(),
  listarConversaciones: vi.fn(),
  logout: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: nav.push, back: nav.back }) }));
vi.mock("@/shared/di/container", () => ({ container: { api, stream: {} } }));
vi.mock("@/modules/mod-cart/application/useCarrito", () => ({ useCarrito: vi.fn() }));

function resetStore() {
  useChatStore.setState({
    accessToken: null,
    expiraEn: null,
    chatSid: null,
    cliente: null,
    carrito: { lineas: [], subtotal: 0, count: 0 },
    accionPendiente: null,
    avisoCarrito: null,
    authOpen: false,
    authVista: "login",
    ultimoPedido: null,
    primerMensaje: null,
    ultimaConversacionId: null,
  });
  localStorage.clear();
  nav.push.mockClear();
  nav.back.mockClear();
  api.refreshSession.mockReset();
  api.refreshSession.mockRejectedValue(new Error("sin sesión"));
  api.fetchProfile.mockReset();
  api.fetchProfile.mockResolvedValue({
    id: "u1",
    nombreCompleto: "Ana Torres",
    correo: "ana@ejemplo.pe",
    celularVerificado: true,
    ultimoDocumento: null,
  });
  api.listarConversaciones.mockReset();
  api.listarConversaciones.mockResolvedValue([]);
  api.logout.mockReset();
  api.logout.mockResolvedValue({ ok: true });
  window.history.replaceState(null, "", "/");
}

function montar(ui: ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(createElement(QueryClientProvider, { client: queryClient }, ui));
}

function shell(initialScreen: Parameters<typeof AppShell>[0]["initialScreen"], conversationId?: string) {
  return createElement(
    AppShell,
    { initialScreen, conversationId },
    createElement("p", null, "contenido de la pantalla")
  );
}

beforeEach(resetStore);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// Los chunks del sidebar y del modal se cargan bajo demanda; precalentarlos
// evita que el timeout del test dependa de la transformación de Vite.
beforeAll(async () => {
  await import("@/modules/mod-chat/public");
  await import("@/modules/mod-auth/public");
}, 30_000);

describe("AppShell", () => {
  it("usa el shell a pantalla completa, sin el marco de celular", () => {
    const { container } = montar(shell("home"));
    const root = container.firstElementChild;

    expect(root?.classList.contains("app-shell")).toBe(true);
    expect(root?.classList.contains("wf-phone")).toBe(false);
  });

  it("en el inicio enlaza a Términos y privacidad sin sesión", () => {
    montar(shell("home"));

    expect(screen.getByRole("navigation", { name: "Enlaces legales" })).toBeDefined();
    expect(screen.getByRole("link", { name: "Términos y condiciones" }).getAttribute("href")).toBe("/terminos");
    expect(screen.getByRole("link", { name: "Política de privacidad" }).getAttribute("href")).toBe("/privacidad");
  });

  it("no pinta el pie legal en pantallas internas", () => {
    montar(shell("carrito"));
    expect(screen.queryByRole("navigation", { name: "Enlaces legales" })).toBeNull();
  });

  it("muestra y cierra el aviso de carrito fusionado", () => {
    useChatStore.setState({ avisoCarrito: "Unimos los productos que agregaste con los de tu cuenta" });
    montar(shell("home"));

    expect(screen.getByText("Unimos los productos que agregaste con los de tu cuenta")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Cerrar aviso de carrito" }));

    expect(useChatStore.getState().avisoCarrito).toBeNull();
  });

  it("en el inicio muestra el menú, el logo y el badge del carrito", () => {
    useChatStore.setState({ carrito: { lineas: [], subtotal: 0, count: 3 } });
    montar(shell("home"));

    expect(screen.getByLabelText("Abrir menú")).toBeDefined();
    expect(screen.getByLabelText("Ir a inicio")).toBeDefined();
    expect(screen.getByLabelText("Ver carrito")).toBeDefined();
    expect(screen.getByText("3")).toBeDefined();
    expect(screen.getByText("contenido de la pantalla")).toBeDefined();
  });

  it("sin productos en el carrito no pinta badge", () => {
    montar(shell("home"));
    expect(screen.queryByText("0")).toBeNull();
  });

  it("en una pantalla interna sin historial titula y vuelve al padre lógico", () => {
    vi.spyOn(window.history, "length", "get").mockReturnValue(1);
    montar(shell("carrito"));

    expect(screen.getByText("CARRITO")).toBeDefined();
    fireEvent.click(screen.getByLabelText("Volver"));
    expect(nav.push).toHaveBeenCalledWith("/");
    expect(nav.back).not.toHaveBeenCalled();
  });

  it("con historial disponible, Volver llama a router.back() y no a push", () => {
    vi.spyOn(window.history, "length", "get").mockReturnValue(2);
    vi.spyOn(document, "referrer", "get").mockReturnValue(`${window.location.origin}/pedidos`);
    montar(shell("pedido"));

    fireEvent.click(screen.getByLabelText("Volver"));
    expect(nav.back).toHaveBeenCalledTimes(1);
    expect(nav.push).not.toHaveBeenCalled();
  });

  it("con referrer externo, Volver usa el padre lógico en lugar de router.back()", () => {
    vi.spyOn(window.history, "length", "get").mockReturnValue(3);
    vi.spyOn(document, "referrer", "get").mockReturnValue("https://externo.example/link");
    montar(shell("pedido"));

    fireEvent.click(screen.getByLabelText("Volver"));
    expect(nav.back).not.toHaveBeenCalled();
    expect(nav.push).toHaveBeenCalledWith("/pedidos");
  });

  it.each([
    ["carrito", "/"],
    ["checkout", "/carrito"],
    ["exito", "/pedidos"],
    ["buscar", "/"],
    ["pedidos", "/"],
    ["pedido", "/pedidos"],
    ["seguimiento", "/pedidos"],
    ["reclamo", "/pedidos"],
    ["devolucion", "/pedidos"],
    ["cuenta", "/"],
    ["sugerencias", "/cuenta"],
    ["verificar-correo", "/"],
  ] as const)("sin historial, Volver desde %s navega a %s", (screen_, padre) => {
    vi.spyOn(window.history, "length", "get").mockReturnValue(1);
    montar(shell(screen_));

    fireEvent.click(screen.getByLabelText("Volver"));
    expect(nav.back).not.toHaveBeenCalled();
    expect(nav.push).toHaveBeenCalledWith(padre);
  });

  it.each([
    ["checkout", "CHECKOUT"],
    ["exito", "PEDIDO"],
    ["pedidos", "HISTORIAL DE PEDIDOS"],
    ["seguimiento", "SEGUIMIENTO"],
    ["reclamo", "RECLAMO"],
    ["devolucion", "DEVOLUCIÓN"],
    ["cuenta", "MI CUENTA"],
    ["sugerencias", "SUGERENCIAS"],
    ["verificar-correo", "VERIFICAR CORREO"],
  ] as const)("titula la pantalla %s", (screen_, titulo) => {
    montar(shell(screen_));
    expect(screen.getByText(titulo)).toBeDefined();
  });

  it("abre y cierra la barra lateral", async () => {
    montar(shell("home"));

    fireEvent.click(screen.getByLabelText("Abrir menú"));
    expect(await screen.findByText("Nuevo chat", {}, { timeout: 5000 })).toBeDefined();

    fireEvent.click(screen.getByLabelText("Cerrar menú"));
    await waitFor(() => expect(screen.queryByText("Nuevo chat")).toBeNull());
  });

  it("pide iniciar sesión al entrar a una sección privada sin cuenta", async () => {
    montar(shell("home"));

    fireEvent.click(screen.getByLabelText("Abrir menú"));
    fireEvent.click(await screen.findByText("Historial de pedidos", {}, { timeout: 5000 }));

    expect(useChatStore.getState().authOpen).toBe(true);
    expect(useChatStore.getState().accionPendiente).toBe("/pedidos");
    expect(nav.push).not.toHaveBeenCalled();
  });

  it("navega a la sección privada cuando hay sesión", async () => {
    useChatStore.setState({
      accessToken: "token-vigente",
      expiraEn: Date.now() + 10 * 60_000,
      cliente: { id: "u1", nombreCompleto: "Ana", correo: "ana@ejemplo.pe" } as never,
    });
    montar(shell("home"));

    fireEvent.click(screen.getByLabelText("Abrir menú"));
    fireEvent.click(await screen.findByText("Historial de pedidos", {}, { timeout: 5000 }));

    expect(nav.push).toHaveBeenCalledWith("/pedidos");
    await waitFor(() => expect(screen.queryByText("Nuevo chat")).toBeNull());
  });

  it("lleva al carrito desde el header", () => {
    montar(shell("home"));
    fireEvent.click(screen.getByLabelText("Ver carrito"));
    expect(nav.push).toHaveBeenCalledWith("/carrito");
  });

  it("abre el modal con ?abrirLogin=1 y conserva el destino pendiente", async () => {
    window.history.replaceState(null, "", "/?abrirLogin=1&destino=/checkout");
    montar(shell("home"));

    expect(useChatStore.getState().authOpen).toBe(true);
    expect(useChatStore.getState().accionPendiente).toBe("/checkout");
    expect(window.location.search).toBe("");
    expect(await screen.findByText("Inicia sesión", {}, { timeout: 5000 })).toBeDefined();
  });

  it.each(["//evil.com", "https://evil.example", "javascript:alert(1)", "/\\evil.com"])(
    "descarta el destino externo %s",
    (destino) => {
      window.history.replaceState(null, "", `/?abrirLogin=1&destino=${encodeURIComponent(destino)}`);
      montar(shell("home"));

      expect(useChatStore.getState().authOpen).toBe(true);
      expect(useChatStore.getState().accionPendiente).toBeNull();
      expect(window.location.search).toBe("");
    },
  );

  it("conserva un destino interno con query string", () => {
    window.history.replaceState(null, "", `/?abrirLogin=1&destino=${encodeURIComponent("/pedidos?x=1")}`);
    montar(shell("home"));

    expect(useChatStore.getState().accionPendiente).toBe("/pedidos?x=1");
  });

  it("abre el modal sin destino y limpia el parámetro de la URL", () => {
    window.history.replaceState(null, "", "/?abrirLogin=1&otros=1");
    montar(shell("home"));

    expect(useChatStore.getState().authOpen).toBe(true);
    expect(useChatStore.getState().accionPendiente).toBeNull();
    expect(window.location.search).toBe("?otros=1");
  });

  it("sin el parámetro no abre el modal", () => {
    window.history.replaceState(null, "", "/?otros=1");
    montar(shell("home"));
    expect(useChatStore.getState().authOpen).toBe(false);
  });

  it("restaura la sesión al arrancar sin token", async () => {
    api.refreshSession.mockResolvedValue({
      accessToken: "jwt-nuevo",
      expiresIn: 900,
      usuario: { id: "u1", nombreCompleto: "Ana Torres", correo: "ana@ejemplo.pe" },
    });
    api.fetchProfile.mockResolvedValue({
      id: "u1",
      nombreCompleto: "Ana Torres",
      correo: "ana@ejemplo.pe",
      celularVerificado: true,
      ultimoDocumento: null,
    });

    montar(shell("home"));

    await waitFor(() => expect(useChatStore.getState().cliente?.correo).toBe("ana@ejemplo.pe"));
    expect(useChatStore.getState().accessToken).toBe("jwt-nuevo");
    expect(api.fetchProfile).toHaveBeenCalledTimes(1);
  });

  it("cierra la sesión si la renovación falla", async () => {
    useChatStore.setState({ cliente: { id: "u1", nombreCompleto: "Ana", correo: "ana@ejemplo.pe" } as never });
    montar(shell("home"));

    // El cliente empieza con sesión: esperar el token (ya null) no probaría nada.
    await waitFor(() => expect(useChatStore.getState().cliente).toBeNull());
    expect(useChatStore.getState().accessToken).toBeNull();
  });

  it("con un token vigente no renueva contra el backend", () => {
    useChatStore.setState({ accessToken: "jwt-vigente", expiraEn: Date.now() + 10 * 60 * 1000 });
    montar(shell("home"));

    expect(api.refreshSession).not.toHaveBeenCalled();
  });

  it("rehidrata el perfil al recargar con token vigente y sin cliente", async () => {
    useChatStore.setState({
      accessToken: "jwt-vigente",
      expiraEn: Date.now() + 10 * 60 * 1000,
      cliente: null,
    });
    montar(shell("home"));

    await waitFor(() => expect(useChatStore.getState().cliente?.correo).toBe("ana@ejemplo.pe"));
    expect(api.fetchProfile).toHaveBeenCalledTimes(1);
    expect(api.refreshSession).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Abrir menú de cuenta")).toBeDefined();
    expect(screen.queryByRole("button", { name: "INICIAR SESIÓN" })).toBeNull();
  });

  it("renueva el token cuando está por expirar", async () => {
    useChatStore.setState({ accessToken: "jwt-por-expirar", expiraEn: Date.now() + 10_000 });
    api.refreshSession.mockResolvedValue({
      accessToken: "jwt-renovado",
      expiresIn: 900,
      usuario: { id: "u1", nombreCompleto: "Ana", correo: "ana@ejemplo.pe" },
    });
    api.fetchProfile.mockResolvedValue({
      id: "u1",
      nombreCompleto: "Ana",
      correo: "ana@ejemplo.pe",
      celularVerificado: true,
      ultimoDocumento: null,
    });

    montar(shell("home"));

    await waitFor(() => expect(useChatStore.getState().accessToken).toBe("jwt-renovado"));
    expect(api.refreshSession).toHaveBeenCalledTimes(1);
  });

  it("tolera fallo 503 en fetchProfile conservando la sesión activa y exponiendo errorPerfil (SPEC-03)", async () => {
    api.refreshSession.mockResolvedValue({
      accessToken: "jwt-sesion-activa",
      expiresIn: 900,
      usuario: { id: "u1", nombreCompleto: "Ana", correo: "ana@ejemplo.pe" },
    });
    api.fetchProfile.mockRejectedValue({ status: 503 });

    montar(shell("home"));

    await waitFor(() => expect(useChatStore.getState().accessToken).toBe("jwt-sesion-activa"));
    expect(useChatStore.getState().errorPerfil).toBe("No pudimos cargar tus datos en este momento");
  });

  it("propaga 401 en fetchProfile y limpia la sesión activa (SPEC-03 :141)", async () => {
    api.refreshSession.mockResolvedValue({
      accessToken: "jwt-invalido",
      expiresIn: 900,
      usuario: { id: "u1", nombreCompleto: "Ana", correo: "ana@ejemplo.pe" },
    });
    api.fetchProfile.mockRejectedValue({ status: 401 });

    montar(shell("home"));

    await waitFor(() => expect(api.fetchProfile).toHaveBeenCalled());
    await waitFor(() => expect(useChatStore.getState().accessToken).toBeNull());
    expect(useChatStore.getState().cliente).toBeNull();
  });

  it("recuerda la conversación abierta para ubicar el carrito anónimo", async () => {
    montar(shell("chat", "11111111-1111-4111-8111-111111111111"));
    await waitFor(() =>
      expect(useChatStore.getState().ultimaConversacionId).toBe("11111111-1111-4111-8111-111111111111")
    );
  });

  it("ignora conversaciones que no son UUID al ubicar el carrito", async () => {
    montar(shell("chat", "fixture"));
    await waitFor(() => expect(api.refreshSession).toHaveBeenCalled());
    expect(useChatStore.getState().ultimaConversacionId).toBeNull();
  });
});
