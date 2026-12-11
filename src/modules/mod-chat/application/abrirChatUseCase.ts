import type { ChatApiPort } from "@/modules/mod-chat/ports/chatApiPort";
import type { PrimeraAccionChat } from "@/shared/auth/chatStore";
import { crearConversacionUseCase } from "@/modules/mod-chat/application/crearConversacionUseCase";

/** Forma de abrir una conversación nueva desde otra pantalla (SPEC-05 Req. 13). */
export type InicioChat =
  | { tipo: "mensaje"; texto: string }
  | { tipo: "accion"; accion: PrimeraAccionChat };

export type AbrirChatDeps = {
  setPrimerMensaje: (texto: string | null) => void;
  setPrimeraAccion: (accion: PrimeraAccionChat | null) => void;
  navegar: (ruta: string) => void;
};

/**
 * Crea una conversación real, registra el primer mensaje o la acción directa
 * en el store transitorio y navega a `/chat/[id]`.
 */
export async function abrirChatUseCase(
  api: ChatApiPort,
  inicio: InicioChat,
  deps: AbrirChatDeps
): Promise<string> {
  const { conversacionId } = await crearConversacionUseCase(api);
  if (inicio.tipo === "mensaje") {
    deps.setPrimeraAccion(null);
    deps.setPrimerMensaje(inicio.texto);
  } else {
    deps.setPrimerMensaje(null);
    deps.setPrimeraAccion(inicio.accion);
  }
  deps.navegar(`/chat/${encodeURIComponent(conversacionId)}`);
  return conversacionId;
}
