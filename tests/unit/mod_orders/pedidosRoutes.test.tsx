// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const redirect = vi.hoisted(() =>
  vi.fn((url: string): never => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  })
);

vi.mock("next/navigation", () => ({ redirect }));
vi.mock("@/shared/ui/shell/AppShell", () => ({ AppShell: () => null }));
vi.mock("@/shared/auth/AuthGuard", () => ({ AuthGuard: () => null }));
vi.mock("@/app/pedidos/PedidosContent", () => ({ PedidosContent: () => null }));

import PedidosRoute from "@/app/pedidos/page";
import PedidosTabRoute from "@/app/pedidos/[tab]/page";

beforeEach(() => {
  redirect.mockClear();
});

describe("rutas del historial de pedidos", () => {
  it("/pedidos canonicaliza a la pestaña por defecto", () => {
    expect(() => PedidosRoute()).toThrow("NEXT_REDIRECT:/pedidos/proceso");
    expect(redirect).toHaveBeenCalledWith("/pedidos/proceso");
  });

  it("/pedidos/[tab] abre la pestaña indicada por la ruta", async () => {
    const pagina = await PedidosTabRoute({ params: Promise.resolve({ tab: "entregados" }) });

    const authGuard = pagina.props.children as {
      props: { children: { props: { initialTab?: string } } };
    };
    expect(authGuard.props.children.props.initialTab).toBe("entregados");
    expect(redirect).not.toHaveBeenCalled();
  });

  it("/pedidos/[tab] cae en la pestaña por defecto si la pestaña no existe", async () => {
    await expect(
      PedidosTabRoute({ params: Promise.resolve({ tab: "inventada" }) })
    ).rejects.toThrow("NEXT_REDIRECT:/pedidos/proceso");
    expect(redirect).toHaveBeenCalledWith("/pedidos/proceso");
  });
});
