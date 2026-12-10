"use client";

import { SeguimientoPage } from "@/modules/mod-orders/public";
import { useAbrirChat } from "@/modules/mod-chat/public";

/**
 * Composition root cliente de `/seguimiento`: inyecta la apertura de chat
 * de `mod-chat` (RN-CNV-31) sin acoplar `mod-orders` con `mod-chat` (ADR-0024).
 */
export function SeguimientoContent() {
  const { abrirConMensaje, abriendo, error } = useAbrirChat();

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
      <SeguimientoPage
        onPreguntarEnChat={(mensaje) => {
          void abrirConMensaje(mensaje);
        }}
        chatOcupado={abriendo}
      />
    </>
  );
}
