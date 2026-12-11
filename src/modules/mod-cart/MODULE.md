# `mod-cart` — Carrito

- **Owner:** @Taller-SW-Web/chatbot
- **Frontend:** carpeta `mod-cart`, rutas `[/carrito]`
- **Depende de:** `mod-catalog`
- **Contrato:** `/carrito/*`

## Responsabilidad

Líneas del carrito, cantidades, cupón, totales, bloque `CARRITO` del chat, el hook `useCarrito` del badge y la resolución del carrito anónimo por conversación (`conversacionParaCarrito`). No incluye el pago ni el envío.

## Superficie pública

| Tipo | Archivo | Qué expone |
|---|---|---|
| Frontend | `public.ts` | `CartPage`, `BloqueCarrito`, `useCarrito`, `conversacionParaCarrito`, casos de uso de carrito/cupón, `mensajeCarrito`, `parseCartDiscounts`, tipos del wire |

## Rutas

| Método | Ruta | Caso de uso |
|---|---|---|
| GET | `/carrito` | Ver líneas, cambiar cantidades, aplicar cupón, ir a pagar |

## Endpoints

`GET /carrito`, `POST /carrito/items`, `PATCH|DELETE /carrito/items/{itemId}`, `POST|DELETE /carrito/cupon`.

## Precios por línea (opcionales)

`GET /carrito` y el bloque `CARRITO` del chat comparten criterio de precio. El backend (`G3-Chatbot-backend#353`) añade por línea cuatro claves **aditivas y opcionales**; sin ellas se pinta `precio` exactamente como antes.

| Clave | Tipo | Uso en la UI |
|---|---|---|
| `precio_final` | `number \| null` | Precio efectivo de la línea; si falta o no es válido, se usa `precio`. |
| `precio_regular` | `number \| null` | Precio de lista; se pinta tachado solo si es mayor que `precio_final`. |
| `ahorro_pct` | `number \| null` | Badge de ahorro tal como lo calcula el backend; el front no deriva porcentajes. |
| `oferta_hasta` | `string \| null` | Vigencia ISO-8601 de la oferta; `PriceTag` oculta tachado y ahorro cuando ya venció. |

- La decisión vive en `domain/utils/precioLinea.ts` (`desglosePrecioLinea`) y la comparten `CartPage` y `BloqueCarrito`: una sola regla de oferta, sin duplicarla en cada superficie.
- `CartPage` muestra el precio unitario; el bloque del chat conserva el importe de la línea (precio efectivo × `cantidad`).
- Con `promociones_ok: false` el backend manda `precio_final` igual al regular y `ahorro_pct`/`oferta_hasta` en `null`: la UI no anuncia un ahorro que el carrito no cobra.
- El delta de la spec `gestion-carrito` lo publica el PR de specs del coordinador; este módulo no edita `openspec/`.

## Dependencias externas

`mod-catalog` (tipos y piezas de presentación: `PriceTag`, `ProductImage`, `PromocionesUI`), siempre por `public.ts`.

## Pruebas

- Unitarias: `tests/unit/mod_cart/` (9 archivos)

## Reglas

- No importar `domain/`, `application/` ni `adapters/` de otro módulo.
- No tocar `shared/` sin label `cross-modulo`.
- Un PR de este módulo no modifica archivos de otro `mod-*`.
