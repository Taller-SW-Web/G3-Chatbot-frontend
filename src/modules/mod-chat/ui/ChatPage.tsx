"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpIcon } from "@/shared/ui/icons";
import { isUnavailable, problemCode } from "@/shared/api/httpError";
import { ChatWindow, type AccionRapidaChat } from "@/modules/mod-chat/ui/ChatWindow";
import { AccionesRapidas } from "@/modules/mod-chat/ui/blocks/AccionesRapidas";
import {
  avisoDeTurno,
  construirItemsChat,
  historialFallido,
  mensajePorCodigo,
  mostrarEscribiendo,
  puedeEnviar,
} from "@/modules/mod-chat/ui/chatPresentacion";
import { useChat } from "@/modules/mod-chat/application/useChat";
import { useAdjuntosChat } from "@/modules/mod-chat/application/useAdjuntosChat";
import { useChatStore } from "@/shared/auth/chatStore";
import { ejecutarAccionChatUseCase } from "@/modules/mod-chat/application/ejecutarAccionChatUseCase";
import { crearConversacionUseCase } from "@/modules/mod-chat/application/crearConversacionUseCase";
import {
  accionesClienteDeBloques,
  esAccionCliente,
  terminoDeBusqueda,
  type AccionClienteChat,
} from "@/modules/mod-chat/domain/utils/accionesCliente";
import { detalleDeBloque } from "@/modules/mod-chat/domain/utils/bloquesChat";
import type { Bloque, BloqueDetalle, BloqueError } from "@/modules/mod-chat/domain/entities/Bloque";
import { container } from "@/shared/di/container";
import { sanitize } from "@/shared/security/sanitize";
import { MENSAJE_MAX_CARACTERES } from "@/modules/mod-chat/application/enviarMensajeUseCase";
import { ADJUNTOS_MAX_POR_MENSAJE } from "@/modules/mod-chat/domain/entities/Adjunto";
import { AttachmentButton } from "@/modules/mod-chat/ui/AttachmentButton";
import { AttachmentPreviewList } from "@/modules/mod-chat/ui/AttachmentPreviewList";
import { AttachmentPrivacyNotice } from "@/modules/mod-chat/ui/AttachmentPrivacyNotice";
import { AttachmentSourceSheet } from "@/modules/mod-chat/ui/AttachmentSourceSheet";
import {
  ModalShell,
  PriceTag,
  ProductDetailModal,
  ProductImage,
  consultarDisponibilidadUseCase,
  toAvailabilityState,
  verDetalleProductoUseCase,
  type CatalogCardItem,
  type CatalogDetail,
} from "@/modules/mod-catalog/public";

const CLAVE_AVISO_ADJUNTOS = "chat-adjunto-privacidad";

const SUGERENCIAS = ["Ver ofertas", "Rastrear pedido", "Ayuda con devolución"];
const CATEGORIAS = ["zapatillas", "polos", "chimpunes"];
const CAMBIAN_CARRITO = new Set(["AGREGAR_AL_CARRITO", "CAMBIAR_CANTIDAD", "QUITAR_DEL_CARRITO", "VACIAR_CARRITO"]);

/** Disponibilidad del SKU elegido en el detalle, traducida al estado de la UI. */
function consultarDisponibilidadDetalle(sku: string) {
  return consultarDisponibilidadUseCase(container.catalogo, { sku }).then((r) =>
    toAvailabilityState(r.status)
  );
}

/** Error visible del detalle según lo que respondió el catálogo. */
function mensajeErrorDetalle(error: unknown): string {
  if (problemCode(error) === "PRODUCTO_NO_DISPONIBLE") return "Producto no disponible.";
  if (isUnavailable(error)) {
    return "No pudimos cargar el detalle. Revisa tu conexión e intenta de nuevo.";
  }
  return "No pudimos cargar el detalle del producto.";
}

/** Resultado de una acción rápida: `ocupado` distingue «no se intentó» de «falló». */
type ResultadoAccionRapida =
  | { ok: true }
  | { ok: false; ocupado: boolean; mensaje?: string };

/**
 * `product_id` para abrir el detalle: el del bloque `DETALLE_PRODUCTO` que devolvió
 * el backend o, como respaldo, el que viajó en el payload de la acción.
 */
function productIdDelResultado(bloques: Bloque[], payload?: Record<string, unknown>): string | null {
  const bloqueDetalle = bloques.find((bloque) => bloque.tipo === "DETALLE_PRODUCTO");
  if (bloqueDetalle) {
    const detalle = detalleDeBloque(bloqueDetalle as BloqueDetalle);
    if (detalle?.product_id.trim()) return detalle.product_id;
  }
  const delPayload = payload?.product_id;
  return typeof delPayload === "string" && delPayload.trim() ? delPayload.trim() : null;
}

/** Primer error del resultado REST; el detalle no se abre si el backend lo rechazó. */
function errorDelResultado(bloques: Bloque[]): string | null {
  const bloqueError = bloques.find((bloque) => bloque.tipo === "ERROR") as BloqueError | undefined;
  if (!bloqueError) return null;
  if (bloqueError.code === "PRODUCTO_NO_DISPONIBLE") return "Producto no disponible.";
  return mensajePorCodigo(bloqueError.code);
}

/**
 * `/chat/[id]`: historial y turno en vivo de una conversación real (ADR-0021).
 * El estado del turno vive en `useChat`; esta página solo lo presenta y envía texto.
 * Nunca importa Axios/fetch.
 */
export function ChatPage({ conversationId }: { conversationId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const setPrimerMensaje = useChatStore((s) => s.setPrimerMensaje);
  const setPrimeraAccion = useChatStore((s) => s.setPrimeraAccion);
  const {
    mensajes,
    borrador,
    estado,
    error,
    incompleto,
    historialCargado,
    ultimoTexto,
    enviar,
    reintentar,
    recargar,
    recargarSilencioso,
  } = useChat(conversationId);

  const [composer, setComposer] = useState("");
  const [errorVisto, setErrorVisto] = useState(error);
  const [pendingActionId, setPendingActionId] = useState<string | null>(null);
  const accionOcupada = pendingActionId !== null;
  const [eligeCategoria, setEligeCategoria] = useState(false);
  const [errorAccion, setErrorAccion] = useState<string | null>(null);
  /** True only when the last action itself failed (not when only the history reload failed). */
  const [accionFallida, setAccionFallida] = useState(false);
  const [avisoAdjuntos, setAvisoAdjuntos] = useState(false);
  const [origenAdjuntos, setOrigenAdjuntos] = useState(false);
  /** Producto cuyo detalle se muestra en el modal (el `product_id` lo fija la acción REST). */
  const [detalleId, setDetalleId] = useState<string | null>(null);
  /** Datos de la tarjeta tocada: el modal los muestra mientras carga el detalle (#295). */
  const [vistaPreviaDetalle, setVistaPreviaDetalle] = useState<CatalogCardItem | null>(null);
  /** Producto abierto de forma optimista; se limpia si el cliente cierra antes de la respuesta. */
  const detalleOptimistaRef = useRef<string | null>(null);
  /** Error de «Agregar» visible sobre el modal; el modal no se cierra si falla. */
  const [detalleAviso, setDetalleAviso] = useState<string | null>(null);
  const archivoAdjuntoRef = useRef<HTMLInputElement>(null);
  const camaraAdjuntoRef = useRef<HTMLInputElement>(null);
  const adjuntos = useAdjuntosChat(conversationId);
  const detalleQuery = useQuery({
    queryKey: ["catalogo", "detalle", detalleId],
    queryFn: () => verDetalleProductoUseCase(container.catalogo, detalleId as string),
    enabled: detalleId != null,
    retry: false,
  });
  const detalle: CatalogDetail | null = detalleQuery.data ?? null;
  const accionOcupadaRef = useRef(false);
  const agregandoDetalleRef = useRef(false);
  /** Claves `mensajeId:acción:índice` ya ejecutadas; evita repetir al rehidratar. */
  const accionesClienteHechasRef = useRef<Set<string>>(new Set());
  /** Mensajes que ya existían al cargar el historial: no disparan acciones de cliente. */
  const mensajesVistosRef = useRef<Set<string>>(new Set());
  const historialBaseHechoRef = useRef(false);
  const adjuntosBloquean =
    adjuntos.pendientes.length > 0 && !adjuntos.puedeEnviarAdjuntos;

  // Cambiar de conversación convierte la carga siguiente en historial, nunca en un turno nuevo.
  useEffect(() => {
    accionesClienteHechasRef.current = new Set();
    mensajesVistosRef.current = new Set();
    historialBaseHechoRef.current = false;
  }, [conversationId]);

  // Si el mensaje no llegó a aceptarse (error previo al stream) el texto vuelve al campo.
  if (error !== errorVisto) {
    setErrorVisto(error);
    if (error?.status !== undefined && ultimoTexto) setComposer(ultimoTexto);
  }

  /**
   * Las cuatro acciones de cliente las ejecuta el navegador (SPEC-05 · delta M5).
   * `IR_A_CHECKOUT` sin sesión abre el login y conserva `INICIAR_CHECKOUT`.
   */
  const ejecutarAccionCliente = useCallback(
    async (accion: AccionClienteChat) => {
      const store = useChatStore.getState();
      switch (accion.id) {
        case "IR_A_CHECKOUT":
          if (!store.accessToken) {
            store.setAccionPendiente("INICIAR_CHECKOUT");
            store.setAuthOpen(true);
            return;
          }
          router.push("/checkout#direccion");
          return;
        case "CERRAR_SESION":
          try {
            await container.auth.logout();
          } catch {
            // `authApi.logout` limpia el token local en `finally`: la sesión ya quedó cerrada.
          }
          return;
        case "NUEVO_CHAT": {
          const { conversacionId } = await crearConversacionUseCase(container.chat);
          await queryClient.invalidateQueries({ queryKey: ["conversaciones"] });
          router.push(`/chat/${conversacionId}`);
          return;
        }
        case "BUSCAR_CHATS": {
          const q = terminoDeBusqueda(accion.payload);
          router.push(q ? `/buscar?q=${encodeURIComponent(q)}` : "/buscar");
          return;
        }
      }
    },
    [queryClient, router]
  );

  // Ejecuta una acción de cliente una sola vez por turno. El historial inicial solo se
  // marca como visto: rehidratar nunca dispara navegación, logout ni creación de chats.
  useEffect(() => {
    if (!historialCargado) return;
    if (!historialBaseHechoRef.current) {
      historialBaseHechoRef.current = true;
      for (const mensaje of mensajes) mensajesVistosRef.current.add(mensaje.id);
      return;
    }
    if (estado === "enviando" || estado === "cargando" || accionOcupadaRef.current) return;
    const ultimo = mensajes[mensajes.length - 1];
    if (!ultimo || ultimo.rol !== "bot" || mensajesVistosRef.current.has(ultimo.id)) return;
    mensajesVistosRef.current.add(ultimo.id);
    const [accion] = accionesClienteDeBloques(ultimo.bloques);
    if (!accion) return;
    const clave = `${ultimo.id}:${accion.id}:${accion.indice}`;
    if (accionesClienteHechasRef.current.has(clave)) return;
    accionesClienteHechasRef.current.add(clave);
    void ejecutarAccionCliente(accion).catch(() => {
      setErrorAccion("No se pudo completar la acción. Inténtalo de nuevo.");
    });
  }, [ejecutarAccionCliente, estado, historialCargado, mensajes, pendingActionId]);

  function enviarTexto(texto: string) {
    if (accionOcupadaRef.current || adjuntosBloquean) return;
    const limpio = texto.trim();
    const conAdjuntos = adjuntos.puedeEnviarAdjuntos;
    if (!conAdjuntos && !puedeEnviar(texto, estado)) return;
    if (conAdjuntos && limpio.length > MENSAJE_MAX_CARACTERES) return;
    setComposer("");
    if (eligeCategoria && !conAdjuntos) {
      setEligeCategoria(false);
      void ejecutarAccionRapida({
        id: "BUSCAR_POR_CATEGORIA",
        etiqueta: "Buscar por categoría",
        payload: { categoria: limpio },
      });
      return;
    }
    if (eligeCategoria) setEligeCategoria(false);
    if (conAdjuntos) {
      const enviados = adjuntos.listos
        .map((a) => a.adjunto)
        .filter((a): a is NonNullable<typeof a> => Boolean(a));
      void enviar(limpio, enviados);
      adjuntos.limpiar();
      return;
    }
    void enviar(limpio);
  }

  function abrirSelectorAdjuntos() {
    const confirmado =
      typeof window !== "undefined" && window.localStorage.getItem(CLAVE_AVISO_ADJUNTOS) === "1";
    if (!confirmado) {
      setAvisoAdjuntos(true);
      return;
    }
    setOrigenAdjuntos(true);
  }

  function aceptarAvisoAdjuntos() {
    try {
      window.localStorage.setItem(CLAVE_AVISO_ADJUNTOS, "1");
    } catch {
      // Sin localStorage el aviso vuelve a mostrarse: no bloquea el chat.
    }
    setAvisoAdjuntos(false);
    setOrigenAdjuntos(true);
  }

  const cerrarOrigenAdjuntos = useCallback(() => setOrigenAdjuntos(false), []);

  // Galería y cámara entran por el mismo `agregarArchivos`: mismas validaciones y el mismo límite.
  function elegirOrigenAdjunto(origen: "galeria" | "camara") {
    setOrigenAdjuntos(false);
    (origen === "camara" ? camaraAdjuntoRef : archivoAdjuntoRef).current?.click();
  }

  /** Cierra el modal abierto de forma optimista cuando la acción REST no lo confirma. */
  const cerrarDetalleOptimista = useCallback(() => {
    detalleOptimistaRef.current = null;
    setDetalleId(null);
    setVistaPreviaDetalle(null);
  }, []);

  const ejecutarAccionRapida = useCallback(
    async (accion: AccionRapidaChat): Promise<ResultadoAccionRapida> => {
      if (estado === "enviando" || estado === "cargando" || accionOcupadaRef.current) {
        return { ok: false, ocupado: true };
      }
      if (
        accion.id === "BUSCAR_POR_CATEGORIA" &&
        !String(accion.payload?.categoria ?? "").trim()
      ) {
        setErrorAccion(null);
        setEligeCategoria(true);
        return { ok: true };
      }

      if (esAccionCliente(accion.id)) {
        if (accionOcupadaRef.current) return { ok: false, ocupado: true };
        accionOcupadaRef.current = true;
        setPendingActionId(accion.id);
        setErrorAccion(null);
        try {
          await ejecutarAccionCliente({
            id: accion.id,
            etiqueta: accion.etiqueta,
            payload: accion.payload ?? {},
            indice: 0,
          });
          setEligeCategoria(false);
          return { ok: true };
        } catch {
          setErrorAccion("No se pudo completar la acción. Inténtalo de nuevo.");
          return { ok: false, ocupado: false };
        } finally {
          accionOcupadaRef.current = false;
          setPendingActionId(null);
        }
      }

      accionOcupadaRef.current = true;
      setPendingActionId(accion.id);
      setErrorAccion(null);
      setAccionFallida(false);
      // El modal se abre al instante con el product_id de la tarjeta y sus datos visibles;
      // la acción REST sigue registrándose en paralelo (RN-CNV-13) y confirma o cierra (#295).
      const idOptimista = accion.id === "VER_DETALLE_PRODUCTO" ? productIdDelResultado([], accion.payload) : null;
      if (idOptimista) {
        detalleOptimistaRef.current = idOptimista;
        setDetalleAviso(null);
        setVistaPreviaDetalle(accion.vistaPrevia?.product_id === idOptimista ? accion.vistaPrevia : null);
        setDetalleId(idOptimista);
      }
      try {
        // Toda acción de botón viaja por REST al mismo caso de uso que usa el LLM
        // (SPEC-05 Req. 8). El detalle se abre después, con el `product_id` del resultado:
        // la tarjeta no se resuelve en el cliente ni pasa por el LLM (RN-CNV-13).
        const resultado = await ejecutarAccionChatUseCase(container.chat, {
          conversacionId: conversationId,
          accion: { tipo: accion.id, payload: accion.payload ?? {} },
        });
        const bloques = resultado?.bloques ?? [];
        const error = errorDelResultado(bloques);
        setEligeCategoria(false);
        // Any REST action that returns an ERROR block failed: the variant selector
        // must not show a false "Agregado" confirmation (#300).
        if (error) {
          setErrorAccion(error);
          setAccionFallida(true);
        }
        // Cart-changing actions: refresh the cart cache so the header badge matches the server.
        if (CAMBIAN_CARRITO.has(accion.id)) {
          void queryClient.invalidateQueries({ queryKey: ["carrito"] });
        }
        if (accion.id === "VER_DETALLE_PRODUCTO") {
          const productId = productIdDelResultado(bloques, accion.payload);
          // Si el cliente ya cerró el modal optimista, la respuesta no lo vuelve a abrir.
          const sigueAbierto = idOptimista === null || detalleOptimistaRef.current === idOptimista;
          if (error) {
            if (idOptimista && sigueAbierto) cerrarDetalleOptimista();
          } else if (!productId) {
            if (idOptimista && sigueAbierto) cerrarDetalleOptimista();
            setErrorAccion("No pudimos cargar el detalle del producto.");
          } else if (sigueAbierto) {
            detalleOptimistaRef.current = null;
            setDetalleAviso(null);
            if (productId !== idOptimista) setVistaPreviaDetalle(null);
            setDetalleId(productId);
          }
        }
        // El backend ya registró el mensaje de herramienta y la respuesta: recargar
        // el historial deja visible la acción directa en la conversación.
        try {
          await recargarSilencioso();
        } catch {
          if (!error) setErrorAccion("La acción se completó, pero no se pudo actualizar el historial.");
        }
        if (error) return { ok: false, ocupado: false, mensaje: error };
        return { ok: true };
      } catch {
        const mensaje = "No se pudo completar la acción. Inténtalo de nuevo.";
        if (idOptimista && detalleOptimistaRef.current === idOptimista) cerrarDetalleOptimista();
        setErrorAccion(mensaje);
        setAccionFallida(true);
        return { ok: false, ocupado: false, mensaje };
      } finally {
        accionOcupadaRef.current = false;
        setPendingActionId(null);
      }
    },
    [cerrarDetalleOptimista, conversationId, ejecutarAccionCliente, estado, queryClient, recargarSilencioso]
  );

  // Primer mensaje o acción inicial que dejó otra pantalla (Home, tarjetas, estados vacíos):
  // se dispara una sola vez cuando el historial ya cargó y el chat puede ejecutar turnos.
  // Si el estado está cargando/enviando o hay una acción en curso, no se consume todavía
  // para no perderla silenciosamente; si ya había mensajes, se descarta sin ejecutar.
  useEffect(() => {
    if (!historialCargado) return;
    const { primerMensaje, primeraAccion } = useChatStore.getState();
    if (primerMensaje === null && primeraAccion === null) return;
    if (mensajes.length > 0) {
      if (primerMensaje !== null) setPrimerMensaje(null);
      if (primeraAccion !== null) setPrimeraAccion(null);
      return;
    }
    if (estado === "cargando" || estado === "enviando" || accionOcupada || accionOcupadaRef.current) {
      return;
    }
    if (primerMensaje !== null) {
      setPrimerMensaje(null);
      void enviar(primerMensaje);
      return;
    }
    if (primeraAccion !== null) {
      setPrimeraAccion(null);
      void ejecutarAccionRapida({
        id: primeraAccion.tipo,
        etiqueta: primeraAccion.tipo,
        payload: primeraAccion.payload ?? {},
      });
    }
  }, [
    accionOcupada,
    ejecutarAccionRapida,
    enviar,
    estado,
    historialCargado,
    mensajes.length,
    setPrimeraAccion,
    setPrimerMensaje,
  ]);

  /** Cierra el detalle y limpia el aviso de «Agregar» para que no reaparezca al reabrir. */
  const cerrarDetalle = useCallback(() => {
    detalleOptimistaRef.current = null;
    setDetalleId(null);
    setVistaPreviaDetalle(null);
    setDetalleAviso(null);
  }, []);

  /**
   * Agrega la variante elegida por REST y espera la confirmación antes de cerrar.
   * Si el chat está ocupado o la acción falla, el modal sigue abierto con un aviso visible:
   * el clic nunca se pierde en silencio.
   */
  async function agregarDesdeDetalle(
    producto: CatalogDetail,
    sel: { sku: string | null; talla: string | null; color: string | null }
  ) {
    if (agregandoDetalleRef.current) return;
    const payload: Record<string, unknown> = { product_id: producto.product_id };
    if (sel.sku) payload.sku = sel.sku;
    if (sel.talla) payload.talla = sel.talla;
    if (sel.color) payload.color = sel.color;

    if (estado === "enviando" || estado === "cargando" || accionOcupadaRef.current) {
      setDetalleAviso("Espera a que termine la acción en curso para agregar el producto.");
      return;
    }

    agregandoDetalleRef.current = true;
    setDetalleAviso(null);
    try {
      const resultado = await ejecutarAccionRapida({
        id: "AGREGAR_AL_CARRITO",
        etiqueta: "Agregar al carrito",
        payload,
      });
      if (resultado.ok) {
        cerrarDetalle();
      } else if (resultado.ocupado) {
        setDetalleAviso("Espera a que termine la acción en curso para agregar el producto.");
      } else {
        setDetalleAviso(resultado.mensaje ?? "No se pudo agregar el producto. Inténtalo de nuevo.");
      }
    } finally {
      agregandoDetalleRef.current = false;
    }
  }

  if (historialFallido(estado, error)) {
    return (
      <div className="h-full overflow-y-auto p-4 flex flex-col gap-3" data-testid="chat-error-historial">
        <div role="alert" className="rounded-md bg-error-background border border-error-default p-4 flex flex-col gap-3">
          <p className="text-[14px] font-bold text-error-strong">
            {mensajePorCodigo(error?.code ?? "")}
          </p>
          <p className="text-[13px] text-text-primary">
            Puede que el enlace ya no sea válido o que el servidor no responda.
          </p>
          <div className="flex flex-wrap gap-2">
            <button onClick={recargar} className="wf-btn px-4 py-2.5 text-[12px] font-bold bg-action-primary text-surface-ink hover:bg-action-primary-hover">
              REINTENTAR
            </button>
            <button onClick={() => router.push("/")} className="wf-btn px-4 py-2.5 text-[12px] font-bold bg-white border border-border-default">
              VOLVER AL INICIO
            </button>
          </div>
        </div>
      </div>
    );
  }

  const cargando = estado === "cargando" || !historialCargado;
  const bloqueado = !historialCargado || estado === "enviando" || estado === "cargando" || accionOcupada;
  const aviso = avisoDeTurno(estado, error, incompleto);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar">
        {cargando && mensajes.length === 0 ? (
          <p role="status" className="p-4 text-sm text-text-secondary text-center">
            Cargando conversación…
          </p>
        ) : (
          <ChatWindow
            items={construirItemsChat(mensajes, borrador)}
            typing={mostrarEscribiendo(estado, borrador)}
            pendingActionId={pendingActionId}
            actionsBusy={bloqueado}
            actionFailed={accionFallida}
            aviso={aviso}
            onReintentar={() => void reintentar()}
            onQuickAction={bloqueado ? undefined : ejecutarAccionRapida}
          />
        )}
        {eligeCategoria && (
          <div className="px-3" data-testid="selector-categoria">
            <AccionesRapidas
              pregunta="Elige una categoría o escríbela en el campo de mensaje."
              acciones={CATEGORIAS.map((categoria) => ({
                id: "BUSCAR_POR_CATEGORIA",
                etiqueta: categoria,
                payload: { categoria },
              }))}
              busy={bloqueado}
              onAccion={
                bloqueado
                  ? undefined
                  : (accion) => {
                      void ejecutarAccionRapida(accion);
                    }
              }
            />
          </div>
        )}
        {errorAccion && (
          <p className="px-3 text-[13px] text-error-default" role="alert" data-testid="error-accion">
            {errorAccion}
          </p>
        )}
        <div className="px-3 flex flex-wrap gap-2 pb-4">
          {SUGERENCIAS.map((q) => (
            <button
              key={q}
              onClick={() => enviarTexto(q)}
              disabled={bloqueado}
              className="wf-chip px-3 py-1.5 text-[12px] font-semibold bg-white text-text-primary hover:border-accent-signal disabled:opacity-60"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      <div data-testid="chat-composer" className="mx-3 mb-3 rounded-[28px] border border-border-default bg-surface-cloud/95 backdrop-blur px-2 py-2 flex flex-col gap-1 shadow-[0_8px_24px_rgba(0,0,0,0.18)]">
        {adjuntos.error && (
          <p role="alert" className="px-2 pt-1 text-[12px] text-error-default">
            {adjuntos.error}
          </p>
        )}
        <AttachmentPreviewList
          pendientes={adjuntos.pendientes}
          onQuitar={adjuntos.quitar}
          onReintentar={adjuntos.reintentar}
        />
        <div className="flex items-center gap-2">
          <input
            ref={archivoAdjuntoRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="hidden"
            aria-label="Adjuntar imagen"
            onChange={(e) => {
              if (e.target.files) adjuntos.agregarArchivos(e.target.files);
              e.target.value = "";
            }}
          />
          <input
            ref={camaraAdjuntoRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            className="hidden"
            aria-label="Tomar foto con la cámara"
            onChange={(e) => {
              // Sin cámara o con el permiso denegado no llega archivo: no se adjunta nada.
              if (e.target.files) adjuntos.agregarArchivos(e.target.files);
              e.target.value = "";
            }}
          />
          <AttachmentButton
            onClick={abrirSelectorAdjuntos}
            disabled={bloqueado}
            lleno={adjuntos.pendientes.length >= ADJUNTOS_MAX_POR_MENSAJE}
          />
          <input
            value={composer}
            maxLength={MENSAJE_MAX_CARACTERES}
            disabled={bloqueado}
            aria-label="Mensaje"
            onChange={(e) => setComposer(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") enviarTexto(composer);
            }}
            placeholder={eligeCategoria ? "Escribe una categoría…" : "Pregunta por zapatillas, tallas, pedidos…"}
            className="flex-1 wf-chip px-4 py-2.5 text-sm outline-none min-w-0 bg-white text-text-primary placeholder:text-text-secondary disabled:opacity-60"
          />
          <button
            aria-label="Enviar"
            disabled={bloqueado || adjuntosBloquean || (!adjuntos.puedeEnviarAdjuntos && !puedeEnviar(composer, estado))}
            onClick={() => enviarTexto(composer)}
            className="w-10 h-10 wf-btn flex items-center justify-center bg-surface-ink-soft text-text-inverse border border-border-inverse disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <ArrowUpIcon size={20} />
          </button>
        </div>
      </div>
      {detalleId != null && detalle == null && (
        <ModalShell title="Detalle de producto" onClose={cerrarDetalle}>
          {detalleQuery.isError ? (
            <>
              <p
                data-testid="detalle-error"
                role="alert"
                className="text-[13px] text-text-secondary"
              >
                {mensajeErrorDetalle(detalleQuery.error)}
              </p>
              <button
                onClick={() => void detalleQuery.refetch()}
                className="wf-chip py-2 text-[13px] font-bold text-text-primary"
              >
                Reintentar
              </button>
            </>
          ) : (
            <>
              {vistaPreviaDetalle && (
                <div data-testid="detalle-vista-previa" className="flex flex-col gap-2">
                  <ProductImage
                    src={vistaPreviaDetalle.image}
                    alt={sanitize(vistaPreviaDetalle.name)}
                    className="h-40 w-full"
                    emojiClassName="text-[36px]"
                  />
                  <p className="font-heading text-[20px] uppercase">{sanitize(vistaPreviaDetalle.name)}</p>
                  <div className="text-[14px] text-text-secondary"><PriceTag {...vistaPreviaDetalle} /></div>
                </div>
              )}
              <p
                data-testid="detalle-cargando"
                role="status"
                className="flex items-center gap-2 text-[13px] text-text-secondary"
              >
                <span
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-border-default border-t-action-primary motion-reduce:animate-none"
                />
                {vistaPreviaDetalle
                  ? vistaPreviaDetalle.hasVariants
                    ? "Cargando tallas y disponibilidad…"
                    : "Cargando disponibilidad…"
                  : "Cargando detalle…"}
              </p>
            </>
          )}
        </ModalShell>
      )}
      {detalleId != null && detalle != null && pendingActionId !== "VER_DETALLE_PRODUCTO" && (
        <ProductDetailModal
          key={detalle.product_id}
          p={detalle}
          onClose={cerrarDetalle}
          onAdd={(sel) => void agregarDesdeDetalle(detalle, sel)}
          consultarDisponibilidad={consultarDisponibilidadDetalle}
        />
      )}
      {detalleId != null && pendingActionId === "AGREGAR_AL_CARRITO" && !detalleAviso && (
        <p
          data-testid="detalle-agregando"
          role="status"
          className="fixed inset-x-4 bottom-4 z-50 rounded-md border border-border-default bg-white p-3 text-[13px] text-text-secondary shadow-lg"
        >
          Agregando al carrito…
        </p>
      )}
      {detalleAviso && (
        <p
          data-testid="detalle-aviso"
          role="alert"
          className="fixed inset-x-4 bottom-4 z-50 rounded-md border border-error-default bg-error-background p-3 text-[13px] text-error-strong shadow-lg"
        >
          {detalleAviso}
        </p>
      )}
      {avisoAdjuntos && (
        <AttachmentPrivacyNotice
          onAceptar={aceptarAvisoAdjuntos}
          onCerrar={() => setAvisoAdjuntos(false)}
        />
      )}
      {origenAdjuntos && (
        <AttachmentSourceSheet
          onGaleria={() => elegirOrigenAdjunto("galeria")}
          onCamara={() => elegirOrigenAdjunto("camara")}
          onCerrar={cerrarOrigenAdjuntos}
        />
      )}
    </div>
  );
}
