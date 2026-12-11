"use client";

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useChatStore, type PrimeraAccionChat } from "@/shared/auth/chatStore";
import { container } from "@/shared/di/container";
import { abrirChatUseCase, type InicioChat } from "@/modules/mod-chat/application/abrirChatUseCase";

/**
 * Abre una conversación nueva con un primer mensaje (RN-CNV-31) o una acción
 * directa. Evita aperturas duplicadas mientras crea la conversación y expone
 * el estado de carga y error recuperable.
 */
export function useAbrirChat() {
  const router = useRouter();
  const setPrimerMensaje = useChatStore((s) => s.setPrimerMensaje);
  const setPrimeraAccion = useChatStore((s) => s.setPrimeraAccion);
  const [abriendo, setAbriendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const enCursoRef = useRef(false);

  const abrirChat = useCallback(
    async (inicio: InicioChat): Promise<string | null> => {
      if (enCursoRef.current) return null;
      enCursoRef.current = true;
      setAbriendo(true);
      setError(null);
      try {
        // On success `abriendo` stays true: the page unmounts on navigation, so a second
        // click cannot create a second conversation before the route changes.
        return await abrirChatUseCase(container.chat, inicio, {
          setPrimerMensaje,
          setPrimeraAccion,
          navegar: (ruta) => router.push(ruta),
        });
      } catch {
        enCursoRef.current = false;
        setAbriendo(false);
        setError("No pudimos abrir el chat en este momento. Intenta de nuevo.");
        return null;
      }
    },
    [router, setPrimerMensaje, setPrimeraAccion]
  );

  const abrirConMensaje = useCallback(
    (texto: string) => abrirChat({ tipo: "mensaje", texto }),
    [abrirChat]
  );

  const abrirConAccion = useCallback(
    (tipo: string, payload?: Record<string, unknown>) => {
      const accion: PrimeraAccionChat = payload ? { tipo, payload } : { tipo };
      return abrirChat({ tipo: "accion", accion });
    },
    [abrirChat]
  );

  return { abrirChat, abrirConMensaje, abrirConAccion, abriendo, error };
}
