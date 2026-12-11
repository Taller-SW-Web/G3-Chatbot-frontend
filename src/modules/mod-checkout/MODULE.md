# `mod-checkout` — Checkout y pago

- **Owner:** @Taller-SW-Web/chatbot
- **Frontend:** carpeta `mod-checkout`, rutas `[/checkout, /exito]`
- **Depende de:** `mod-cart`, `mod-shipping`
- **Contrato:** `/checkout/*`

## Responsabilidad

Checkout en dos pasos (dirección → tarjeta), temporizador de 15 minutos, intentos de pago, resumen y pantalla de éxito. No incluye el carrito ni la cotización: los consume por `public.ts`.

## Superficie pública

| Tipo | Archivo | Qué expone |
|---|---|---|
| Frontend | `public.ts` | `CheckoutPage`, `OrderSuccessPage`, `ResumenCheckout`, `RatingPopup`, tipos del contrato |

`OrderSuccessPage` acepta `cargarPedido?: (pedidoId) => Promise<PedidoDetalleExito>`. El
composition root `src/app/exito/ExitoContent.tsx` le inyecta `pedidosPort.obtenerPedido` de
`mod-orders` (SPEC-17). No es una dependencia de módulo: el DAG prohíbe que `mod-checkout` importe
`mod-orders` porque `mod-orders` ya depende de `mod-checkout`; la ruta `app/` compone ambos, igual
que el slot CSAT de `/pedido`.

## Rutas

| Método | Ruta | Caso de uso |
|---|---|---|
| GET | `/checkout` | Dirección, cotización, pago simulado |
| GET | `/exito?pedidoId=` | Confirmación y calificación del pedido |

`CheckoutPage` navega a `/exito?pedidoId=<id>` (URL-encoded) tras un pago aprobado. Al recargar,
`OrderSuccessPage` usa `ultimoPedido` si sigue en memoria y coincide con la URL; si no, recupera el
detalle con `GET /pedidos/{pedidoId}` (SPEC-14 Req. 7). Un id ajeno o inexistente muestra el estado
vacío sin revelar datos. La recarga no repite checkout ni pago (RN-CHK-19) y el pedido no se
persiste: nada de PII en `localStorage` (frontend#210).

## Endpoints

`POST /checkout`, `GET /checkout/{checkoutId}`, `POST /checkout/{checkoutId}/pago`.

- `POST /checkout` acepta `guardarDireccion` (checkbox "Guardar esta dirección") y responde `409 CARRITO_DESACTUALIZADO` con el detalle por línea; la pantalla muestra cada cambio y el CTA "VOLVER AL CARRITO" (SPEC-10, SPEC-12).
- Ante `403 CELULAR_NO_VERIFICADO` (SPEC-04), el checkout muestra el flujo `OtpCelularFlow` de `shared/auth`, guarda `accionPendiente = INICIAR_CHECKOUT` y reintenta el checkout al verificar.
- `POST /pedidos/{pedidoId}/valoracion-compra`: `RatingPopup` guarda la valoración de compra (estrellas 1–5) en el chatbot. "Ahora no" se recuerda por pedido en `localStorage`; un `409` se trata como valoración ya registrada.
- `GET /pedidos/{pedidoId}` (tag `mod-orders`) se consume desde `app/exito` para reconstruir `/exito` al recargar; `mod-checkout` solo declara su propio subconjunto estructural.

## Dirección y cotización (SPEC-12)

- `DireccionForm` publica dos validaciones: `onDireccionValid` (destinatario, dirección y distrito)
  apenas esos campos son válidos, y `onValid` (dirección + documento) que habilita el pago.
  `CheckoutPage` cotiza con la primera, así que el costo y el plazo aparecen sin esperar el
  documento (RN-CHK-03) y se recotizan al cambiar de distrito o de carrito (RN-CHK-09).
- El documento solo condiciona "Continuar al pago"; los errores aparecen al tocar el campo.
- **Ubigeo:** `domain/ubicaciones.ts` es la fuente única de los 50 distritos de entrega (43 de la
  provincia de Lima y 7 del Callao, códigos INEI) con `departamento`/`provincia` resueltos. El
  `<select>` nativo los muestra en orden alfabético, usable en móvil con lista larga. No es un
  catálogo de cobertura: Despacho decide al cotizar y un distrito sin cobertura muestra el aviso de
  RN-CHK-06 (`domain/cobertura.ts`) y bloquea el pago.

## Dependencias externas

`mod-cart` (`useCarrito`) y `mod-shipping` (`useCotizacionEnvio`, `CotizacionEnvio`), siempre por `public.ts`.

## Pruebas

- Unitarias: `tests/unit/mod_checkout/` (7 archivos)

## Reglas

- No importar `domain/`, `application/` ni `adapters/` de otro módulo.
- No tocar `shared/` sin label `cross-modulo`.
- Un PR de este módulo no modifica archivos de otro `mod-*`.
