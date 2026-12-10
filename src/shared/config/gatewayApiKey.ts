/**
 * Credencial server-side del consumidor `g3-chatbot-frontend` en Kong Konnect (#234).
 *
 * Solo variable de servidor (`GATEWAY_API_KEY`, nunca `NEXT_PUBLIC_*`): el navegador
 * jamás conoce esta clave; el proxy de Next.js (`src/proxy.ts`) la inyecta antes del rewrite a Kong.
 */
export const GATEWAY_API_KEY_HEADER = "apikey";

export function resolveGatewayApiKey(
  env: Record<string, string | undefined>,
): string | undefined {
  const key = env.GATEWAY_API_KEY?.trim();
  return key ? key : undefined;
}

/**
 * Devuelve una copia de los headers con `apikey` configurada (sobrescribiendo cualquier
 * valor enviado por el cliente), o `null` si `GATEWAY_API_KEY` no está definida.
 */
export function applyGatewayApiKeyHeader(
  incoming: Headers,
  env: Record<string, string | undefined>,
): Headers | null {
  const apiKey = resolveGatewayApiKey(env);
  if (!apiKey) return null;
  const headers = new Headers(incoming);
  headers.set(GATEWAY_API_KEY_HEADER, apiKey);
  return headers;
}
