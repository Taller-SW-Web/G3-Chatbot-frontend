# Enrutamiento del frontend por el API Gateway (H5-G2, ADR-0031)

El navegador siempre llama a `/api/v1/*` en el mismo origen del frontend
(`NEXT_PUBLIC_API_BASE_URL` vacía o `/api/v1`), y Next.js reenvía esas rutas
mediante `rewrites` hacia `API_PROXY_TARGET` ([ADR-0023](https://github.com/Taller-SW-Web/G3-Chatbot-specs/blob/development/docs/arquitectura/adr/ADR-0023-proxy-del-frontend-hacia-la-api-mismo-origen.md)).

## Configuración en Vercel (Preview y Production)

1. Abrir **Project Settings → Environment Variables** en Vercel.
2. Configurar `API_PROXY_TARGET` en **Production** y **Preview** con la URL
   pública del servicio Kong Gateway en Railway:
   - `API_PROXY_TARGET=https://<gateway>.up.railway.app`
3. *(Kong Konnect `key-auth`, #234)* Configurar `GATEWAY_API_KEY` (solo servidor,
   **nunca** `NEXT_PUBLIC_*`) con la credencial de `key-auth` del consumidor
   `g3-chatbot-frontend` en Kong Konnect. El proxy de Next.js (`src/proxy.ts`)
   inyecta la cabecera `apikey` únicamente en `/api/v1/*` antes del rewrite sin
   exponerla al navegador ni bufferizar SSE.
   - **Orden sin caída:** desplegar primero `GATEWAY_API_KEY` en Vercel y **después**
     activar el plugin `key-auth` sobre `/api/v1` en Kong Konnect.
4. Verificar que `NEXT_PUBLIC_API_BASE_URL` **no** apunte a una URL directa del
   backend (dejarla sin definir o en `/api/v1` para mantener mismo origen y
   `connect-src 'self'` en la CSP).
4. Redesplegar y comprobar (evidencia manual requerida para cerrar `#142`, ya que el job `e2e` de CI corre sin Kong y solo valida mismo origen):
   - `curl -i https://<frontend>/api/v1/catalogo/productos` → `200` con
     `x-gateway: kong` y `x-request-id`.
   - `PLAYWRIGHT_VERIFY_GATEWAY=true E2E_BASE_URL=https://<frontend> pnpm exec playwright test tests/e2e/gateway.spec.ts`

## Rollback

Si el gateway falla durante una demostración:

1. En Vercel, cambiar `API_PROXY_TARGET` de vuelta a la URL anterior del
   backend (`https://<backend>.up.railway.app`) en **Production** y **Preview**.
2. Redesplegar en Vercel (sin cambios de código ni de CSP).
3. Verificar `GET https://<frontend>/api/v1/catalogo/productos` (`200`).
