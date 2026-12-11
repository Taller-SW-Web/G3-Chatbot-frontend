"use client";

import { useEffect, useRef } from "react";
import { OrderHistoryPage } from "@/modules/mod-orders/public";
import type { TabHistorial } from "@/modules/mod-orders/public";
import { HistorialDevoluciones, HistorialReclamos } from "@/modules/mod-postventa/public";
import { useAbrirChat } from "@/modules/mod-chat/public";

/**
 * Composition root cliente de `/pedidos` y `/pedidos/[tab]`: inyecta las pestañas
 * de `mod-postventa` y la apertura de chat de `mod-chat` (RN-CNV-31) sin acoplar
 * `mod-orders` ni `mod-postventa` con `mod-chat` (ADR-0024).
 */
export function PedidosContent({ initialTab }: { initialTab?: TabHistorial }) {
  const { abrirConMensaje, abrirConAccion, abriendo, error } = useAbrirChat();
  const alertaRef = useRef<HTMLDivElement>(null);
  // The alert sits at the top of the page; bring it into view after a failure on a lower card.
  useEffect(() => {
    if (error) alertaRef.current?.focus();
  }, [error]);
  const preguntarEnChat = (mensaje: string) => {
    void abrirConMensaje(mensaje);
  };
  const consultarAsistente = (accion: string) => {
    void abrirConAccion(accion);
  };

  return (
    <>
      {error && (
        <div
          ref={alertaRef}
          tabIndex={-1}
          role="alert"
          className="mx-4 mt-3 rounded-md bg-error-background border border-error-default p-3 text-[13px] text-error-strong focus:outline-none"
        >
          {error}
        </div>
      )}
      <OrderHistoryPage
        initialTab={initialTab}
        onPreguntarEnChat={preguntarEnChat}
        onConsultarAsistente={consultarAsistente}
        chatOcupado={abriendo}
        slots={{
          reembolso: (
            <HistorialDevoluciones
              onPreguntarEnChat={preguntarEnChat}
              onConsultarAsistente={consultarAsistente}
              chatOcupado={abriendo}
            />
          ),
          reclamos: (
            <HistorialReclamos
              onPreguntarEnChat={preguntarEnChat}
              onConsultarAsistente={consultarAsistente}
              chatOcupado={abriendo}
            />
          ),
        }}
      />
    </>
  );
}
