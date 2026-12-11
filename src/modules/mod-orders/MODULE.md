# `mod-orders` — Pedidos y seguimiento

- **Owner:** @Taller-SW-Web/chatbot
- **Frontend:** carpeta `mod-orders`, rutas `[/pedidos, /pedidos/[tab], /pedido, /seguimiento]`
- **Depende de:** `mod-checkout`
- **Contrato:** `GET /pedidos`, `GET /pedidos/{pedidoId}`, `GET /pedidos/{pedidoId}/seguimiento`, `POST /pedidos/{pedidoId}/reenviar-confirmacion`

## Responsabilidad

Historial de pedidos por estado, detalle, seguimiento del despacho y reenvío de confirmación. El CSAT de la entrega es de `mod-postventa`: se inyecta como slot (`csatSlot`) desde `app/pedido/page.tsx` solo cuando el pedido está `ENTREGADO` y `csatEnviado` es falso, así que `mod-orders` no conoce `mod-postventa`. Las pestañas de devoluciones y reclamos se inyectan igual desde `app/pedidos/page.tsx`.

El detalle del pedido ofrece "Crear reclamo" (frontend#254) para todo pedido que no
esté `CREADO`: navega a `/reclamo?pedidoId=…` por ruta, sin importar `mod-postventa`.
La regla vive en `domain/utils/elegibilidadReclamo.ts` y se publica en `public.ts`;
para `CREADO` el botón queda deshabilitado con el motivo visible ("Podrás crear un
reclamo cuando se confirme el pago del pedido"). Ventas valida el resto de casos al
registrar (SPEC-19 Req. 4).

## Filtro por fechas (RN-SGT-15, frontend#251)

`OrderHistoryPage` muestra los campos nativos "Desde"/"Hasta" solo en las pestañas
"En proceso" y "Finalizados". `listarPedidos` acepta `desde`/`hasta` (`YYYY-MM-DD`)
y los reenvía sin transformación a `GET /pedidos`; el BFF los propaga a
`GET /api/v1/pedidos/me` de Ventas. Un rango invertido (`desde > hasta`) se valida
en el formulario, muestra un error asociado a ambos campos y **no** dispara la
consulta. "Limpiar" vuelve al listado completo.

Decisión de alcance: el filtro se conserva al alternar entre "En proceso" y
"Finalizados" (es el mismo listado con otro agrupamiento) y se limpia al entrar a
"Reembolso/Cambio" o "Reclamos", porque esos listados (`/devoluciones/me` y
`/reclamos/me`) no publican `desde`/`hasta` y no deben arrastrar un rango oculto.
El rango aplicado forma parte de la `queryKey`, así que al cambiarlo la paginación
infinita vuelve a la página 1.

## Capacidades (specs)

`modules.manifest.json` declara `consulta-estado-pedido`, `seguimiento-despacho`, `notificacion-confirmacion`, `grabacion-pedido` y `retroalimentacion-cliente`. La última se declara porque `mod-orders` decide **cuándo** renderizar el slot CSAT del detalle (`OrderDetailPage.tsx`); el dueño canónico de la capacidad sigue siendo `mod-postventa`, que aporta el componente `DeliveryRating`, el endpoint `POST /pedidos/{pedidoId}/csat` y su estado. Declararla aquí mantiene la matriz módulo→spec alineada con la UI que ya se renderiza, sin mover la propiedad.

## Superficie pública

| Tipo | Archivo | Qué expone |
|---|---|---|
| Frontend | `public.ts` | `OrderHistoryPage` (+ `OrderHistorySlots`), `TabHistorial` y helpers de ruta (`RUTA_HISTORIAL_INICIAL`, `tabHistorialDeRuta`), `OrderDetailPage` (+ `csatSlot`), `SeguimientoPage`, `ConfirmacionPedido`, `ListaPedidos`, `EstadoPedido`, `pedidosPort`, regla de elegibilidad de reclamo, casos de uso y tipos |

Los bloques `ListaPedidos` y `EstadoPedido` siguen el contrato de `datos` del delta M5
(`pedidoId`, `fecha`, `total`, `estado`, `estadoEtiqueta`, `canal`; `hitos` y `seguimiento`), y sus
tipos se publican para que `mod-chat` los use sin importar el interior del módulo.
`EstadoPedido` acepta además `talla`, `color` y `variante` opcionales por línea de producto
(backend #365); hasta que el BFF los publique, las líneas duplicadas se diferencian con el `sku`.
El hito actual se marca con `aria-current="step"` y un subrayado, para no repetir el estado
junto al título (#256).

## Rutas

| Método | Ruta | Caso de uso |
|---|---|---|
| GET | `/pedidos` | Historial por pestañas (redirige a `/pedidos/proceso`) |
| GET | `/pedidos/[tab]` | Historial filtrado por estado (`proceso`, `entregados`, `reembolso`, `reclamos`) |
| GET | `/pedido?pedidoId=` | Detalle del pedido; el CSAT se inyecta como slot |
| GET | `/seguimiento` | Hitos del despacho |

Las pestañas viven en la URL: al cambiarlas, `OrderHistoryPage` usa
`router.replace("/pedidos/<tab>", { scroll: false })` para no apilar historial.
La ruta entrega la pestaña inicial y una pestaña desconocida redirige a
`/pedidos/proceso`. Al abrir el detalle o el seguimiento desde una pestaña, el
enlace agrega `?volver=/pedidos/<tab>`; el "Volver" de esas pantallas usa
`router.back()` solo si el parámetro apunta a una pestaña válida y hay historial,
y en un enlace directo navega a `/pedidos/<tab>` o `/pedidos/proceso`. Un
`?volver=` externo o manipulado se descarta. Así se conserva la pestaña
"Finalizados" (`/pedidos/entregados`) al volver (frontend#252).

## Endpoints

`GET /pedidos`, `GET /pedidos/{pedidoId}`, `GET /pedidos/{pedidoId}/seguimiento`, `POST /pedidos/{pedidoId}/reenviar-confirmacion`.

`POST /pedidos/{pedidoId}/csat` pertenece a `mod-postventa` desde la decisión #186.

## Desglose de pago (`pago`)

`OrderDetailPage` muestra la sección **Resumen de pago** (subtotal, descuento, envío y total) solo cuando el detalle trae al menos un campo de desglose. Si solo llega `pago.total`, no se pinta: el total ya está en la cabecera y no se duplica. El adapter acepta montos `number` o string decimal (G5 serializa `Decimal`), descarta valores inválidos y no rellena ceros.

Dependencia externa:

- G5 sí publica `PedidoDetalle.pago` con `subtotal` (nullable), `descuentoCupon` (siempre, `0` sin cupón), `costoEnvio` (nullable) y `total` (`ventas.yaml` v1.11.0; `PedidoDetalle.Pago`).
- El BFF todavía no lo proyecta: `OrderDetailResponse` no declara `pago` y valida con `extra="ignore"`, así que el frontend no lo recibe y la sección queda inerte. Seguimiento en **backend#361**.
- El fixture `tests/contract/shared/fixtures/g5_pedido_detalle.json` está desactualizado (solo `total`, `moneda`, `metodoPago` y `estado`); no es prueba de que G5 no exponga el desglose.

Mientras backend#361 no esté mergeado, la UI no inventa el desglose ni duplica el total. El delta de `consulta-estado-pedido` para esta sección se propone en el PR de frontend #270.

## Dependencias externas

`mod-checkout` (declarada en el manifiesto; hoy solo comparte tipos de pedido). Expone `pedidosPort` para que `mod-postventa` consulte el pedido sin tocar el adapter.

## Pruebas

- Unitarias: `tests/unit/mod_orders/` (15 archivos)

## Reglas

- No importar `domain/`, `application/` ni `adapters/` de otro módulo.
- No tocar `shared/` sin label `cross-modulo`.
- Un PR de este módulo no modifica archivos de otro `mod-*`.
