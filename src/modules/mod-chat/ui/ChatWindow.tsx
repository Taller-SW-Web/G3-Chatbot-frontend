"use client";

import { useEffect, useRef, useState } from "react";
import type { CatalogCardItem } from "@/modules/mod-catalog/public";
import { MessageBubble } from "@/modules/mod-chat/ui/MessageBubble";
import { BotFeedback } from "@/modules/mod-chat/ui/BotFeedback";
import type { AvisoChat, ItemChat } from "@/modules/mod-chat/ui/chatPresentacion";

export type AccionRapidaChat = {
  id: string;
  etiqueta: string;
  payload?: Record<string, unknown>;
  /** UI-only origin of an add; the payload sent to the backend stays `{tipo, payload}`. */
  origen?: "carrusel" | "detalle";
  /** Card data already on screen; only the UI uses it, never sent to the backend (#295). */
  vistaPrevia?: CatalogCardItem;
};

function esPromesa(valor: unknown): valor is Promise<unknown> {
  return typeof (valor as { then?: unknown } | null | undefined)?.then === "function";
}

/**
 * Ventana de chat: lista de mensajes, respuesta en construcción, aviso de error e
 * indicador de escritura. El feedback (pulgar arriba/abajo + copiar) solo va bajo el
 * último mensaje del bot ya completo.
 */
export function ChatWindow({
  items,
  typing,
  aviso,
  onReintentar,
  onQuickAction,
  actionsBusy = false,
  actionFailed = false,
  pendingActionId,
}: {
  actionsBusy?: boolean;
  actionFailed?: boolean;
  pendingActionId?: string | null;
  items: ItemChat[];
  typing: boolean;
  aviso?: AvisoChat | null;
  onReintentar?: () => void;
  onQuickAction?: (accion: AccionRapidaChat) => void | Promise<unknown>;
}) {
  // Mantiene visible lo último que llegó (mensaje, token, aviso o indicador).
  const finRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    finRef.current?.scrollIntoView?.({ block: "end" });
  }, [items, typing, aviso, pendingActionId]);

  // Solo la última respuesta consolidada permite votar; el borrador en streaming no
  // cuenta para que los pulgares no salten a un mensaje que aún se está escribiendo.
  const ultimoBotConsolidado = items.reduce<string | null>(
    (clave, m) => (m.rol === "bot" && !m.streaming ? m.clave : clave),
    null
  );
  // El aviso "Agregando…" solo va sobre el carrusel desde el que se pulsó "+",
  // no sobre todo el historial ni cuando el alta salió del modal de detalle.
  const [agregandoEn, setAgregandoEn] = useState<string | null>(null);

  return (
    <div className="p-3 flex flex-col gap-2 pb-4">
      {items.length === 0 && (
        <p className="text-sm text-text-secondary bg-white border border-border-default rounded-md p-4 text-center">
          Nuevo chat. Escribe abajo para empezar.
        </p>
      )}
      {/*
        Región viva del historial (WCAG 2.2 4.1.3). Solo se anuncian nodos nuevos
        (`additions`): la respuesta en construcción permanece oculta al lector y el
        mensaje final se anuncia una sola vez al consolidarse.
      */}
      <div
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        aria-label="Historial de la conversación"
        data-testid="chat-log"
        className="flex flex-col gap-2"
      >
        {items.map((m) => {
          if (m.rol === "user") return <MessageBubble key={m.clave} rol="user" texto={m.texto} adjuntos={m.adjuntos} />;
          return (
            <div key={m.clave} className="self-start w-full max-w-[85%] flex flex-col gap-1.5">
              <MessageBubble
                rol="bot"
                texto={m.texto}
                bloques={m.bloques}
                adjuntos={m.adjuntos}
                streaming={m.streaming}
                degradado={m.degradado}
                motivoDegradado={m.motivoDegradado}
                onQuickAction={
                  onQuickAction
                    ? (accion) => {
                        const resultado = onQuickAction(accion);
                        // Only carousel adds overlay the carousel; the sheet CTA has its own state (#296).
                        if (accion.id !== "AGREGAR_AL_CARRITO" || accion.origen !== "carrusel") return;
                        setAgregandoEn(m.clave);
                        // Al terminar (éxito o fallo) el aviso deja de tapar el carrusel.
                        if (esPromesa(resultado)) {
                          void resultado.finally(() => {
                            setAgregandoEn((actual) => (actual === m.clave ? null : actual));
                          });
                        }
                      }
                    : undefined
                }
                actionsBusy={actionsBusy}
                actionFailed={actionFailed}
                agregandoCarrito={
                  pendingActionId === "AGREGAR_AL_CARRITO" && agregandoEn === m.clave
                }
              />
              {!m.streaming && (
                <BotFeedback
                  text={m.texto}
                  mensajeId={m.clave}
                  permiteVotar={m.clave === ultimoBotConsolidado}
                />
              )}
            </div>
          );
        })}
      </div>
      {pendingActionId === "RECOMENDAR_PRODUCTOS" && (
        <p role="status" aria-live="polite" className="text-[14px] text-text-secondary">Buscando opciones para ti…</p>
      )}
      {typing && (
        <div
          role="status"
          data-testid="chat-typing"
          className="self-start bg-white border border-border-default rounded-full px-3.5 py-2.5 flex items-center gap-1.5"
        >
          <span className="sr-only">Escribiendo…</span>
          <span className="tdot" aria-hidden="true" />
          <span className="tdot" aria-hidden="true" style={{ animationDelay: "0.15s" }} />
          <span className="tdot" aria-hidden="true" style={{ animationDelay: "0.3s" }} />
        </div>
      )}
      {aviso && (
        <div
          role="alert"
          data-testid="aviso-chat"
          className="self-start w-full max-w-[85%] rounded-md bg-error-background border border-error-default p-3 flex flex-col gap-2"
        >
          <p className="text-[13px] text-text-primary">{aviso.texto}</p>
          {aviso.reintentable && onReintentar && (
            <button
              onClick={onReintentar}
              className="wf-btn self-start px-4 py-2 text-[12px] font-bold bg-white border border-border-default"
            >
              REINTENTAR
            </button>
          )}
        </div>
      )}
      {/* El margen evita que el compositor fijo tape el último elemento al desplazar. */}
      <div ref={finRef} aria-hidden className="scroll-mb-24" />
    </div>
  );
}
