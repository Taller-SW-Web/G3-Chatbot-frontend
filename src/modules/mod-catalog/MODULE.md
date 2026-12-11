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

## Dependencias externas

Ninguna.

## Composición

`HomePage` no conoce el carrito ni el chat: recibe `onAgregar`, `onAbrirChat` y
`mensajeMaxCaracteres`. El composition root `app/page.tsx` los cablea con
`useHomeActions` (carrito, conversación anónima y navegación al chat). Sin
excepciones de frontera.

## Pruebas

- Unitarias: `tests/unit/mod_catalog/` (9 archivos)

## Reglas

- No importar `domain/`, `application/` ni `adapters/` de otro módulo.
- No tocar `shared/` sin label `cross-modulo`.
- Un PR de este módulo no modifica archivos de otro `mod-*`.
