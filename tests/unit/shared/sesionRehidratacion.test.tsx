// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement, type ReactNode } from "react";
import { AppShell } from "@/shared/ui/shell/AppShell";
import { MiCuentaPage } from "@/modules/mod-auth/public";
import { CartPage } from "@/modules/mod-cart/public";
import { useChatStore } from "@/shared/auth/chatStore";

const h = vi.hoisted(() => {
  const CARRITO = {
    lineas: [
      {
        item_id: "l1",
        sku: "SKU-1",
        nombre: "Zapatilla",
        variante: "42 / Negro",
        cantidad: 1,
        precio: 100,
        disponible: true,
      },
    ],
    subtotal: 100,
    descuentos: [] as { nombre: string; monto: number }[],
    costoEnvio: null,
    total: 100,
    avisos: [] as string[],
    promociones_ok: true,
  };
  return {
    push: vi.fn(),
    refreshSession: vi.fn(),
    fetchProfile: vi.fn(),
    logout: vi.fn(),
    authFetchProfile: vi.fn(),
    authLogout: vi.fn(),
    CARRITO,
  };
});

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: h.push }) }));
vi.mock("@/shared/di/container", () => ({
  container: {
    api: {
      refreshSession: h.refreshSession,
      fetchProfile: h.fetchProfile,
      logout: h.logout,
      listarConversaciones: vi.fn(),
    },
    auth: { fetchProfile: h.authFetchProfile, logout: h.authLogout },
    carrito: {},
    stream: {},
  },
}));
vi.mock("@/modules/mod-cart/application/useCarrito", () => ({
  useCarrito: () => ({
    query: { data: h.CARRITO, isPending: false, isError: false, refetch: vi.fn() },
    queryKey: ["carrito", "cliente"],
    conversacion: "conv-rehidratada",
    dueno: "cliente",
  }),
}));

const PERFIL = {
  id: "u1",
  nombreCompleto: "Ana Torres",
  correo: "ana@ejemplo.pe",
  celularVerificado: true,
  ultimoDocumento: null,
};

function montar(initialScreen: Parameters<typeof AppShell>[0]["initialScreen"], children: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    createElement(
      QueryClientProvider,
      { client: queryClient },
      createElement(AppShell, { initialScreen }, children)
    )
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  h.refreshSession.mockRejectedValue(new Error("sin refresh"));
  h.fetchProfile.mockResolvedValue(PERFIL);
  h.logout.mockResolvedValue({ ok: true });
  useChatStore.setState({
    accessToken: "jwt-vigente",
    expiraEn: Date.now() + 10 * 60 * 1000,
    cliente: null,
    errorPerfil: null,
    authOpen: false,
    accionPendiente: null,
    carrito: { lineas: [], subtotal: 0, count: 0 },
  });
});

afterEach(cleanup);

/**
 * Regresión de #213: el token vive en localStorage pero `cliente` ya no.
 * Al recargar, AppShell debe rehidratar el perfil para que header, /cuenta y
 * el paso al checkout no traten al usuario con sesión como anónimo.
 */
describe("rehidratación de sesión con token vigente (#210)", () => {
  it("muestra el header y /cuenta con el perfil recuperado, sin renovar el token", async () => {
    montar("cuenta", createElement(MiCuentaPage));

    await waitFor(() => expect(useChatStore.getState().cliente?.nombreCompleto).toBe("Ana Torres"));

    expect(h.fetchProfile).toHaveBeenCalledTimes(1);
    expect(h.refreshSession).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Abrir menú de cuenta" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "INICIAR SESIÓN" })).toBeNull();
    expect(screen.getByText("Ana Torres")).toBeDefined();
    expect(screen.queryByText("No pudimos cargar tus datos en este momento")).toBeNull();
  });

  it("desde /carrito permite pagar sin pedir login porque el cliente ya está rehidratado", async () => {
    montar("carrito", createElement(CartPage));

    await waitFor(() => expect(useChatStore.getState().cliente?.correo).toBe("ana@ejemplo.pe"));

    fireEvent.click(screen.getByTestId("btn-ir-a-pagar"));

    expect(h.push).toHaveBeenCalledWith("/checkout");
    expect(useChatStore.getState().authOpen).toBe(false);
    expect(useChatStore.getState().accionPendiente).toBeNull();
  });
});
