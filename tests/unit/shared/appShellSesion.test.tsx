// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { AppShell } from "@/shared/ui/shell/AppShell";
import { useChatStore } from "@/shared/auth/chatStore";

const h = vi.hoisted(() => ({ refresh: vi.fn(), perfil: vi.fn(), push: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: h.push }) }));
vi.mock("@/shared/di/container", () => ({
  container: { api: { refreshSession: h.refresh, fetchProfile: h.perfil } },
}));
vi.mock("@/modules/mod-cart/public", () => ({
  useCarrito: () => undefined,
  conversacionParaCarrito: () => undefined,
}));

beforeEach(() => {
  vi.clearAllMocks();
  h.refresh.mockRejectedValue(new Error("401"));
});
afterEach(cleanup);

describe("AppShell sesión anónima (#214)", () => {
  it("un 401 de refresh sin token no borra el carrito anónimo", async () => {
    useChatStore.setState({
      accessToken: null,
      cliente: null,
      ultimaConversacionId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
      carrito: {
        lineas: [
          {
            producto: { sku: "ADI-42", nombre: "adidas Duramo SL", categoria: "", talla: "42", color: "", precio: 229 },
            cantidad: 1,
          },
        ],
        subtotal: 229,
        count: 1,
      },
    });

    render(
      <AppShell initialScreen="carrito">
        <div />
      </AppShell>
    );

    await waitFor(() => expect(h.refresh).toHaveBeenCalled());
    await act(async () => {
      await Promise.resolve();
    });

    const estado = useChatStore.getState();
    expect(estado.ultimaConversacionId).toBe("aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee");
    expect(estado.carrito.count).toBe(1);
  });

  it("un 401 de refresh con token sí cierra la sesión", async () => {
    useChatStore.setState({
      accessToken: "token-viejo",
      expiraEn: Date.now() + 1000, // a punto de expirar: fuerza el refresh
      cliente: { id: "u1", correo: "ana@ejemplo.pe" } as never,
      ultimaConversacionId: null,
      carrito: { lineas: [], subtotal: 0, count: 0 },
    });

    render(
      <AppShell initialScreen="carrito">
        <div />
      </AppShell>
    );

    await waitFor(() => expect(h.refresh).toHaveBeenCalled());
    await waitFor(() => expect(useChatStore.getState().accessToken).toBeNull());
  });
});
