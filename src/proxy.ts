import { NextResponse, type NextRequest } from "next/server";
import { applyGatewayApiKeyHeader } from "./shared/config/gatewayApiKey";

/**
 * Inyecta la API Key de consumidor de Kong Konnect (`GATEWAY_API_KEY`) solo en el
 * servidor (Next.js 16 `proxy`, runtime Node.js) antes de que `rewrites()` reenvíe
 * `/api/v1/*` al gateway (#234).
 * No toca rutas locales como `/api/csp-report` ni bufferiza streaming SSE.
 */
export function proxy(request: NextRequest): NextResponse {
  const headers = applyGatewayApiKeyHeader(request.headers, process.env);
  if (!headers) {
    return NextResponse.next();
  }
  return NextResponse.next({
    request: { headers },
  });
}

export const config = {
  matcher: ["/api/v1/:path*"],
};
