import type { TipoDocumento } from "@/shared/auth/Cliente";

export type UltimoDocumentoCheckout = {
  tipo: TipoDocumento;
  numero: string;
};

// Minimización de datos (Issue #210) y RN-CHK-02: el último documento usado en
// checkout se recuerda solo en memoria de la sesión SPA, nunca en localStorage
// ni en el perfil de Seguridad.
let cached: { customerKey: string; doc: UltimoDocumentoCheckout } | null = null;

export function rememberLastCheckoutDocument(
  customerKey: string | undefined,
  doc: UltimoDocumentoCheckout
): void {
  const key = customerKey?.trim();
  if (!key || !doc.numero.trim()) return;
  cached = { customerKey: key, doc: { tipo: doc.tipo, numero: doc.numero.trim() } };
}

export function getLastCheckoutDocument(
  customerKey: string | undefined
): UltimoDocumentoCheckout | null {
  const key = customerKey?.trim();
  if (!key || !cached || cached.customerKey !== key) return null;
  return cached.doc;
}

export function clearLastCheckoutDocument(): void {
  cached = null;
}
