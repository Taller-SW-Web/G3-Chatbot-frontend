"use client";

import { OrderHistoryPage } from "@/modules/mod-orders/public";
import { HistorialDevoluciones, HistorialReclamos } from "@/modules/mod-postventa/public";
import { useAbrirChat } from "@/modules/mod-chat/public";

type Tab = "proceso" | "entregados" | "reembolso" | "reclamos";

/**
 * Composition root cliente de `/pedidos` y `/pedidos/[tab]`: inyecta las pestañas
 * de `mod-postventa` y la apertura de chat de `mod-chat` (RN-CNV-31) sin acoplar
 * `mod-orders` ni `mod-postventa` con `mod-chat` (ADR-0024).
 */
export function PedidosContent({ initialTab }: { initialTab?: Tab }) {
  const { abrirConMensaje, abrirConAccion, abriendo, error } = useAbrirChat();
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
          role="alert"
          className="mx-4 mt-3 rounded-md bg-error-background border border-error-default p-3 text-[13px] text-error-strong"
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
