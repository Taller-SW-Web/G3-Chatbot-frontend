"use client";

import { lazy, Suspense, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftIcon, Menu2Icon, ShoppingCartIcon, XIcon } from "@/shared/ui/icons";
import { BrandLogo } from "@/shared/ui/BrandLogo";
import { LegalLinks } from "@/shared/ui/shell/LegalLinks";
import { SesionIndicator } from "@/shared/auth/SesionIndicator";
import { useChatStore } from "@/shared/auth/chatStore";
import { container } from "@/shared/di/container";
import { clienteDesdePerfil, clienteDesdeUsuario } from "@/shared/auth/sesion";
import { conversacionParaCarrito, useCarrito } from "@/modules/mod-cart/public";
import { safeInternalPath } from "@/shared/security/safeInternalPath";

// Chunks bajo demanda: el sidebar del chat y el modal de auth no son parte del
// render inicial de ninguna pantalla y suman JS que bloquea la hidratación.
const Sidebar = lazy(() =>
  import("@/modules/mod-chat/public").then((m) => ({ default: m.Sidebar }))
);
const AuthModal = lazy(() =>
  import("@/modules/mod-auth/public").then((m) => ({ default: m.AuthModal }))
);

export type ScreenKind =
  | "home" | "chat" | "buscar" | "carrito" | "checkout" | "exito"
  | "pedidos" | "pedido" | "seguimiento" | "reclamo" | "devolucion"
  | "cuenta" | "sugerencias" | "verificar-correo";

const PADRE_LOGICO: Partial<Record<ScreenKind, string>> = {
  carrito: "/",
  checkout: "/carrito",
  exito: "/pedidos",
  buscar: "/",
  pedidos: "/",
  pedido: "/pedidos",
  seguimiento: "/pedidos",
  reclamo: "/pedidos",
  devolucion: "/pedidos",
  cuenta: "/",
  sugerencias: "/cuenta",
  "verificar-correo": "/",
};

function padreLogico(screen: ScreenKind): string {
  return PADRE_LOGICO[screen] ?? "/";
}

function tieneHistorialInterno(): boolean {
  if (typeof window === "undefined") return false;
  if (window.history.length <= 1) return false;
  if (document.referrer === "") return true;
  try {
    return new URL(document.referrer).origin === window.location.origin;
  } catch {
    return false;
  }
}

/** Layout raíz único (decisión: no duplicar layout.tsx). Orquesta UI. */
export function AppShell({
  initialScreen,
  conversationId,
  children,
}: {
  initialScreen: ScreenKind;
  conversationId?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [sidebar, setSidebar] = useState(false);
  const [badgeAnimated, setBadgeAnimated] = useState(false);
  // El badge del header es siempre verdad del servidor (no del store inventado).
  useCarrito();
  const carrito = useChatStore((s) => s.carrito);
  const authOpen = useChatStore((s) => s.authOpen);
  const avisoCarrito = useChatStore((s) => s.avisoCarrito);
  const setAvisoCarrito = useChatStore((s) => s.setAvisoCarrito);
  const setUltimaConversacionId = useChatStore((s) => s.setUltimaConversacionId);

  useEffect(() => {
    if (carrito.count > 0) {
      const animTimer = setTimeout(() => {
        setBadgeAnimated(true);
      }, 0);
      const resetTimer = setTimeout(() => {
        setBadgeAnimated(false);
      }, 350);
      return () => {
        clearTimeout(animTimer);
        clearTimeout(resetTimer);
      };
    }
  }, [carrito.count]);

  // La conversación abierta ubica el carrito anónimo en cualquier pantalla.
  useEffect(() => {
    const id = conversacionParaCarrito(conversationId);
    if (id) setUltimaConversacionId(id);
  }, [conversationId, setUltimaConversacionId]);

  useEffect(() => {
    const {
      accessToken,
      cliente,
      isTokenExpiringSoon,
      applySession,
      setCliente,
      logout,
      setErrorPerfil,
    } = useChatStore.getState();

    const cargarPerfil = () =>
      container.api
        .fetchProfile()
        .then((perfil) => {
          setCliente(clienteDesdePerfil(perfil, ""));
          setErrorPerfil(null);
        })
        .catch((err: unknown) => {
          const status =
            (err as { response?: { status?: number }; status?: number })?.response?.status ??
            (err as { status?: number })?.status;
          if (status === 401) {
            logout();
            return;
          }
          // Un fallo 503/red al consultar el perfil no cierra la sesión activa (SPEC-03 :199-202).
          setErrorPerfil("No pudimos cargar tus datos en este momento");
        });

    // El token vive en localStorage, pero el perfil no: tras recargar con un
    // token vigente hay que rehidratar `cliente` sin volver a renovar la sesión.
    if (accessToken && !isTokenExpiringSoon()) {
      if (!cliente) void cargarPerfil();
      return;
    }

    container.api
      .refreshSession()
      .then((opened) => {
        applySession(opened.accessToken, opened.expiresIn);
        return cargarPerfil();
      })
      .catch(() => {
        // Sin sesión previa (ni token ni cliente) no hay nada que cerrar: el
        // 401 de refresh es el estado normal de un visitante anónimo. Llamar a
        // logout() aquí borraba `ultimaConversacionId` y con él el carrito
        // anónimo al recargar /carrito.
        if (accessToken || cliente) logout();
      });
  }, []);

  // Deep-link del correo de recuperación/verificación: `?abrirLogin=1` abre el modal (SPEC-02).
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("abrirLogin") !== "1") return;
    useChatStore.getState().setAuthOpen(true);
    const destino = safeInternalPath(params.get("destino"));
    if (destino) {
      useChatStore.getState().setAccionPendiente(destino);
    }
    params.delete("destino");
    params.delete("abrirLogin");
    const query = params.toString();
    window.history.replaceState(
      null,
      "",
      query ? `${window.location.pathname}?${query}` : window.location.pathname
    );
  }, []);

  const titulo =
    initialScreen === "carrito" ? "CARRITO" :
    initialScreen === "checkout" ? "CHECKOUT" :
    initialScreen === "exito" ? "PEDIDO" :
    initialScreen === "buscar" ? "BUSCAR CHATS" :
    initialScreen === "pedidos" ? "HISTORIAL DE PEDIDOS" :
    initialScreen === "pedido" ? "DETALLE DEL PEDIDO" :
    initialScreen === "seguimiento" ? "SEGUIMIENTO" :
    initialScreen === "reclamo" ? "RECLAMO" :
    initialScreen === "devolucion" ? "DEVOLUCIÓN" :
    initialScreen === "cuenta" ? "MI CUENTA" :
    initialScreen === "sugerencias" ? "SUGERENCIAS" :
    initialScreen === "verificar-correo" ? "VERIFICAR CORREO" : "LOGO";

  const esHomeChat = initialScreen === "home" || initialScreen === "chat";

  function volver() {
    if (tieneHistorialInterno()) {
      router.back();
      return;
    }
    router.push(padreLogico(initialScreen));
  }

  return (
    <div className="app-shell">
      <header className="sticky top-0 z-20 border-b border-border-inverse bg-surface-ink text-text-inverse">
        <div className="mx-auto flex w-full max-w-app items-center gap-2 px-3 py-2 sm:px-4">
          <div className="flex shrink-0 items-center">
            {esHomeChat ? (
              <button aria-label="Abrir menú" onClick={() => setSidebar(true)}
                className="w-10 h-10 wf-btn flex items-center justify-center bg-surface-ink-soft text-text-inverse border border-border-inverse text-lg leading-none hover:bg-surface-ink">
                <Menu2Icon size={20} />
              </button>
            ) : (
              <button aria-label="Volver" onClick={volver}
                className="w-10 h-10 wf-btn flex items-center justify-center bg-surface-ink-soft text-text-inverse border border-border-inverse text-lg leading-none hover:bg-surface-ink">
                <ArrowLeftIcon size={20} />
              </button>
            )}
          </div>
          <div className="flex min-w-0 flex-1 items-center justify-center">
            {esHomeChat ? (
              <button onClick={() => router.push("/")} aria-label="Ir a inicio" className="flex max-w-full items-center justify-center rounded-sm px-1 py-1">
                <BrandLogo variant="volt" className="h-8 w-auto max-w-full object-contain sm:h-11" />
              </button>
            ) : (
              <p className="min-w-0 truncate text-center font-heading uppercase tracking-[0.08em] text-[13px] sm:text-[16px]">{titulo}</p>
            )}
          </div>
          <div className="relative flex shrink-0 items-center gap-1.5 sm:gap-2">
            <SesionIndicator />
            <button aria-label="Ver carrito" onClick={() => router.push("/carrito")}
              className="w-10 h-10 wf-btn flex shrink-0 items-center justify-center bg-surface-ink-soft text-text-inverse border border-border-inverse text-lg leading-none hover:bg-surface-ink">
              <ShoppingCartIcon size={20} />
            </button>
            {carrito.count > 0 && (
              <span className={`absolute -bottom-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-accent-volt text-surface-ink text-[11px] font-bold flex items-center justify-center border border-surface-ink ${badgeAnimated ? "badge-pop" : ""}`}>
                {carrito.count}
              </span>
            )}
          </div>
        </div>
      </header>

      {avisoCarrito && (
        <div
          role="status"
          className="border-b border-border-default bg-accent-volt-soft text-accent-volt-ink"
        >
          <div className="mx-auto flex w-full max-w-app items-start gap-2 px-4 py-3 text-[12px]">
            <p className="flex-1">{avisoCarrito}</p>
            <button
              type="button"
              aria-label="Cerrar aviso de carrito"
              onClick={() => setAvisoCarrito(null)}
              className="shrink-0"
            >
              <XIcon size={16} />
            </button>
          </div>
        </div>
      )}

      {/* `max-w-app` (1200 px) acota la lectura en escritorio; en móvil ocupa todo. */}
      <main key={initialScreen} className={`mx-auto w-full max-w-app flex-1 min-h-0 bg-surface-cloud screen-enter ${esHomeChat ? "overflow-hidden" : "overflow-y-auto no-scrollbar"}`}>
        {children}
      </main>

      {/* Pie legal visible sin sesión (frontend#241) y último tramo del orden de Tab. */}
      {initialScreen === "home" && (
        <LegalLinks className="border-t border-border-default bg-surface-cloud" />
      )}

      {sidebar && (
        <Suspense fallback={null}>
          <Sidebar
            onClose={() => setSidebar(false)}
            onNavigate={(href) => { setSidebar(false); router.push(href); }}
            conversacionActual={conversationId}
          />
        </Suspense>
      )}

      {authOpen && (
        <Suspense fallback={null}>
          <AuthModal />
        </Suspense>
      )}
    </div>
  );
}

export function IconBtn({ children, onClick, label }: { children: ReactNode; onClick?: () => void; label: string }) {
  return (
    <button aria-label={label} onClick={onClick}
      className="w-10 h-10 wf-btn flex items-center justify-center bg-surface-ink-soft text-text-inverse border border-border-inverse text-lg leading-none hover:bg-surface-ink">
      {children}
    </button>
  );
}

export function CloseBtn({ onClick }: { onClick: () => void }) {
  return (
    <IconBtn label="Cerrar" onClick={onClick}><XIcon size={20} /></IconBtn>
  );
}
