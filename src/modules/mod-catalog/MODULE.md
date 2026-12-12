# `mod-catalog` — Catálogo

- **Owner:** @Taller-SW-Web/chatbot
- **Frontend:** carpeta `mod-catalog`, rutas `[/]`
- **Depende de:** ninguno
- **Contrato:** `/catalogo/*`

## Responsabilidad

Home con ofertas, tarjetas de producto, detalle, variantes, disponibilidad y promociones. No incluye el carrito ni la conversación.

## Superficie pública

| Tipo | Archivo | Qué expone |
|---|---|---|
| Frontend | `public.ts` | `HomePage` (+ `HomePageProps`/`HomeAgregarInput`), `ProductCard`, `DetalleProducto`, `CarruselProductos`, `SelectorVariante`, `ListaPromociones`, helpers de `CatalogoUI`/`PromocionesUI` y casos de uso |

## Rutas

| Método | Ruta | Caso de uso |
|---|---|---|
| GET | `/` | Banner de ofertas, selector de orden, grid y detalle de producto |

## Endpoints

`GET /catalogo/productos`, `GET /catalogo/productos/{productId}`, `GET /catalogo/disponibilidad`, `GET /catalogo/promociones` (banner de la home).

El grid de la home acepta `orden` (`relevancia`, `precio_asc`, `precio_desc`, `nombre_asc`, `nombre_desc`) mediante `SelectorOrden`; `relevancia` es el valor por defecto y no se envía al backend.

## Paginación del carrusel (SPEC-06 Req. 4)

`CarruselProductos` pinta hasta 10 tarjetas y muestra «Mostrando X de Y» con
`CARRUSEL_PRODUCTOS.datos.total`; no calcula el total. «Ver más» solo aparece
cuando `datos.siguiente` es un payload válido de `BUSCAR_PAGINA`, y lo envía tal
cual (sin reconstruir filtros). La búsqueda vacía se queda con el bloque
`ACCIONES_RAPIDAS` del backend, que ofrece hasta 3 chips para relajar un filtro.

En `variant="cross_sell"` el carrusel se presenta como una sección plegable
(`<details>`) cerrada por defecto, con contador y una grilla `auto-fill` de hasta
3 candidatos; así los complementos no tapan la confirmación del carrito ni
recortan la tercera tarjeta en pantallas angostas (#299).

## Detalle de producto (SPEC-09)

`mapProductDetail` construye `CatalogDetail` con tres campos nuevos que viajan en el
bloque `DETALLE_PRODUCTO` (sin endpoint nuevo):

| Campo | Tipo | Origen backend | Regla |
|---|---|---|---|
| `description` | `string \| undefined` | `description` | Texto completo; si falta se muestra `short_description`. |
| `images` | `string[]` (obligatorio) | `images[]` | Solo URLs `http/https`, sin duplicados y en orden del backend; si no llega ninguna, cae a `image`. |
| `characteristics` | `{ nombre, valor }[]` (obligatorio) | `characteristics[]` | Descarta filas sin `nombre` o sin `valor`. |

`images` y `characteristics` son obligatorios en el tipo público `CatalogDetail`
(cambio de contrato del módulo); hoy solo los produce `mapProductDetail`, así que no
hay consumidores externos que se rompan. En el bloque del chat, `DetalleProducto`
pinta galería (`role="group"` con nombre accesible), descripción completa,
características y un **resumen** de tallas/colores; el selector interactivo vive en
`ProductDetailModal`, y el selector/cantidad dentro del bloque de texto quedan fuera
de este alcance (#239). Hasta que el backend #344 envíe `description`, `images` y
`characteristics`, la UI cae a `image` + `short_description`.

`ModalShell` guarda el elemento con foco al abrir y lo restaura al cerrar
(WCAG 2.4.3); el foco inicial va al diálogo y Escape cierra.

## Banner de ofertas: avance automático (SPEC-05 Req. 2, decisión D1)

`HomePage` avanza el banner cada 6 s (ventana 5–7 s de la spec) con estas reglas:

- Se pausa con hover, con el foco de teclado dentro del banner y con el toque; se
  reanuda al terminar la interacción, salvo que el cliente haya pulsado «Pausar».
- El control visible de pausa/reanudar expone `aria-label` y `aria-pressed`; la
  elección se guarda en `sessionStorage` y sobrevive a la navegación de la visita.
- Con `prefers-reduced-motion: reduce` no se programa el intervalo y no se muestra
  el control de pausa; los indicadores manuales y el swipe siguen disponibles.
- El intervalo se limpia al desmontar y la lectura de `matchMedia`/`sessionStorage`
  ocurre solo en cliente (`useSyncExternalStore`, sin `window` en el render SSR).

## Feedback de agregado (#238)

`HomePage` comparte el estado `agregandoId` con `ProductCard` (`agregando`) y
`ProductDetailModal` (`agregando`): el botón «+» y el CTA «AGREGAR AL CARRITO»
quedan deshabilitados con `aria-busy="true"` y muestran «Agregando…» mientras el
carrito responde. La confirmación es un toast fijo sobre el compositor
(`role="status"`, `aria-live="polite"`) que se retira a los 4 s; el aviso de error
usa la misma posición con `role="alert"`. `useHomeActions` añade talla y color al
mensaje cuando la variante viene del detalle, sin cambiar `HomeAgregarInput`.


## Dependencias externas

Ninguna.

## Composición

`HomePage` no conoce el carrito ni el chat: recibe `onAgregar`, `onAbrirChat` y
`mensajeMaxCaracteres`. El composition root `app/page.tsx` los cablea con
`useHomeActions` (carrito, conversación anónima y navegación al chat). Sin
excepciones de frontera.

## Pruebas

- Unitarias: `tests/unit/mod_catalog/` (12 archivos)

## Reglas

- No importar `domain/`, `application/` ni `adapters/` de otro módulo.
- No tocar `shared/` sin label `cross-modulo`.
- Un PR de este módulo no modifica archivos de otro `mod-*`.
