"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Cliente } from "@/shared/auth/Cliente";
import type { CarritoUI } from "@/modules/mod-cart/public";
import { isTokenExpiringSoon, sincronizarCookieSesion } from "@/shared/auth/sesion";
import { syncCartPresenceCookie } from "@/shared/auth/cartPresence";
import { maskCelular } from "@/shared/security/sanitize";
import { queryClient } from "@/shared/di/queryClient";

type ChatState = {
  accessToken: string | null;
  /** Epoch ms when the access token expires (SPEC-03: 15 min lifetime). */
  expiraEn: number | null;
  chatSid: string | null;
  cliente: Cliente | null;
  /** Error al consultar el perfil (503 / red) manteniendo la sesión activa (SPEC-03 :199-202). */
  errorPerfil: string | null;
  /** Aviso de fusión del carrito anónimo tras login/MFA (SPEC-03 Req. 4). */
  avisoCarrito: string | null;
  carrito: CarritoUI;
  accionPendiente: string | null;
  /** Abre el modal de login/registro global (AppShell). */
  authOpen: boolean;
  /** Pestaña con la que abre el modal de acceso (no se persiste). */
  authVista: "login" | "registro";
    /** Resumen del último pedido confirmado (pantalla /exito). */
  ultimoPedido: UltimoPedido;
  /**
   * Primer mensaje que deja otra pantalla (Home o tarjetas de pedidos/postventa)
   * para la conversación recién creada; el chat lo envía una sola vez y lo limpia.
   * Es transitorio: no se persiste.
   */
  primerMensaje: string | null;
  /**
   * Acción directa inicial que deja otra pantalla para una conversación nueva;
   * el chat la ejecuta una sola vez y la limpia. Es transitoria: no se persiste.
   */
  primeraAccion: PrimeraAccionChat | null;
  /** Última conversación abierta: ubica el carrito anónimo desde /carrito. */
  ultimaConversacionId: string | null;
  setUltimaConversacionId: (id: string | null) => void;
  setToken: (t: string | null) => void;
  setCliente: (c: Cliente | null) => void;
  setErrorPerfil: (err: string | null) => void;
  setAvisoCarrito: (aviso: string | null) => void;
  setExpiraEn: (v: number | null) => void;
  /** Stores a freshly opened session (SPEC-03 Req. 1/2/5). */
  applySession: (token: string, expiresIn: number, cliente?: Cliente | null) => void;
  /** True when the token expires within the next 60 s (SPEC-03 Req. 5). */
  isTokenExpiringSoon: () => boolean;
  setCarrito: (c: CarritoUI) => void;
  setAccionPendiente: (a: string | null) => void;
  setAuthOpen: (v: boolean) => void;
  /** Abre el modal de acceso directamente en la pestaña de registro. */
  abrirRegistro: () => void;
  setUltimoPedido: (p: UltimoPedido) => void;
  setPrimerMensaje: (m: string | null) => void;
  setPrimeraAccion: (a: PrimeraAccionChat | null) => void;
  logout: () => void;
};

const carritoVacio: CarritoUI = { lineas: [], subtotal: 0, count: 0 };

/** Acción directa inicial para una conversación nueva (sin persistencia). */
export type PrimeraAccionChat = {
  tipo: string;
  payload?: Record<string, unknown>;
};

/** Resumen del último pedido confirmado (pantalla /exito). */
export type UltimoPedido = {
  orderId?: string;
  total?: number;
  subtotal: number;
  costoEnvio?: number;
  lineas: { nombre: string; cantidad: number; precio: number }[];
  direccion: string;
  distrito: string;
  nombre: string;
  tarjetaMarca?: string;
  tarjetaLast4: string;
  correoEnmascarado?: string;
  mensajeConfirmacion?: string;
} | null;

// Los mensajes del chat viven en el backend (historial) y en el estado local del turno.
// Minimización de datos (Issue #210): cliente y ultimoPedido viven en memoria, nunca en localStorage.
export function migrateChatStore(persistido: unknown): ChatState {
  const resto = { ...(persistido as Record<string, unknown>) };
  delete resto.mensajes;
  delete resto.escribiendo;
  delete resto.mensajePendiente;
  delete resto.cliente;
  delete resto.ultimoPedido;
  return resto as unknown as ChatState;
}

export function mergeChatStore(persistido: unknown, actual: ChatState): ChatState {
  const resto = { ...(persistido as Record<string, unknown>) };
  delete resto.cliente;
  delete resto.ultimoPedido;
  const estado = { ...actual, ...resto } as ChatState;
  if (estado.cliente?.celular) {
    estado.cliente = { ...estado.cliente, celularEnmascarado: maskCelular(estado.cliente.celular) };
  }
  return estado;
}

export function partializeChatStore(s: ChatState) {
  return {
    accessToken: s.accessToken,
    expiraEn: s.expiraEn,
    chatSid: s.chatSid,
    carrito: s.carrito,
    accionPendiente: s.accionPendiente,
    authOpen: s.authOpen,
    // El carrito anónimo vive por conversación: sobrevive a un recargado de /carrito.
    ultimaConversacionId: s.ultimaConversacionId,
  };
}

export const useChatStore = create<ChatState>()(
  persist(
    (set, get) => ({
      accessToken: null,
      expiraEn: null,
      chatSid: null,
      cliente: null,
      errorPerfil: null,
      avisoCarrito: null,
      carrito: carritoVacio,
      accionPendiente: null,
      authOpen: false,
      authVista: "login",
      ultimoPedido: null,
      primerMensaje: null,
      primeraAccion: null,
      ultimaConversacionId: null,
      setUltimaConversacionId: (ultimaConversacionId) => set({ ultimaConversacionId }),
      setToken: (accessToken) => {
        sincronizarCookieSesion(Boolean(accessToken));
        return set({
          accessToken,
          expiraEn: accessToken ? Date.now() + 15 * 60 * 1000 : null,
        });
      },
      setCliente: (cliente) => set({ cliente }),
      setErrorPerfil: (errorPerfil) => set({ errorPerfil }),
      setAvisoCarrito: (avisoCarrito) => set({ avisoCarrito }),
      setExpiraEn: (expiraEn) => set({ expiraEn }),
      applySession: (accessToken, expiresIn, cliente) => {
        sincronizarCookieSesion(true);
        return set((s) => ({
          accessToken,
          expiraEn: Date.now() + expiresIn * 1000,
          cliente: cliente === undefined ? s.cliente : cliente,
        }));
      },
      isTokenExpiringSoon: () => {
        const { accessToken, expiraEn } = get();
        if (!accessToken) return false;
        return isTokenExpiringSoon(expiraEn);
      },
      setCarrito: (carrito) => {
        syncCartPresenceCookie(carrito.lineas.length > 0 || carrito.count > 0);
        set({ carrito });
      },
      setAccionPendiente: (accionPendiente) => set({ accionPendiente }),
      setAuthOpen: (authOpen) => set({ authOpen, authVista: "login" }),
      abrirRegistro: () => set({ authOpen: true, authVista: "registro" }),
      setUltimoPedido: (ultimoPedido) => set({ ultimoPedido }),
      setPrimerMensaje: (primerMensaje) => set({ primerMensaje }),
      setPrimeraAccion: (primeraAccion) => set({ primeraAccion }),
      logout: () => {
        sincronizarCookieSesion(false);
        syncCartPresenceCookie(false);
        // Pedidos y carrito cacheados en memoria pertenecen al usuario que sale.
        // El catálogo es público: borrarlo también cancelaría su carga en curso al arrancar
        // (el refresh de arranque de un visitante anónimo termina en logout) y dejaría la home cargando.
        queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== "catalogo" });
        return set({
          accessToken: null,
          expiraEn: null,
          cliente: null,
          errorPerfil: null,
          avisoCarrito: null,
          carrito: carritoVacio,
          accionPendiente: null,
          ultimoPedido: null,
          primerMensaje: null,
          primeraAccion: null,
          ultimaConversacionId: null,
          chatSid: null,
        });
      },
    }),
    {
      name: "g3-chat-storage", // LocalStorage, token 15 min (refresh en cookie httpOnly backend)
      version: 2,
      onRehydrateStorage: () => (state) => {
        if (state?.accessToken) {
          sincronizarCookieSesion(true);
        }
      },
      migrate: migrateChatStore,
      merge: mergeChatStore,
      partialize: partializeChatStore,
    }
  )
);
