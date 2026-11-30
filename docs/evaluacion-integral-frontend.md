# Evaluación Integral del Frontend (H5-F1)

> **Tarea:** H5-F1 de [`odd/tasks/hito-5.md`](../../G3-Chatbot-specs/odd/tasks/hito-5.md).  
> **Issue de seguimiento:** [#145](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/issues/145) — **cerrada el 2026-11-28**.  
> **Responsable:** Diego (auditoría inicial, 2026-11-26); Nikol (consolidación 8/8 y seguimiento, 2026-11-27).  
> **Fecha de auditoría:** 2026-11-26; actualizada el 2026-11-27 contra `development` `16b5fee`; **cerrada el 2026-11-28** e informe actualizado el 2026-11-30 contra `development` `6109b47`.  
> **Estado:** ✅ **H5-F1 cerrada**. Los P1 se corrigieron, los PRs están mergeados y la evidencia quedó enlazada en [`evidencia-hito-5.md` §4.1](https://github.com/Taller-SW-Web/G3-Chatbot-specs/blob/development/docs/evidencia-hito-5.md#41-evaluación-integral-del-frontend-h5-f1) (specs #141).

---

## 1. Objetivo y Criterios de Evaluación

Esta evaluación cubre los 8 módulos del cliente web en Next.js identificando el estado de implementación y áreas de mejora contra las especificaciones de OpenSpec (`G3-Chatbot-specs/openspec/specs/`). La primera pasada aplicó las mejoras de `mod-catalog` (PR #158). La pasada completa del 2026-11-27 abrió un issue por módulo con sus hallazgos (#182 a #191); la sección 5 resume el estado final de cada uno, sus PRs mergeados y su evidencia. **H5-F1 cerró el 2026-11-28** con todos los P1 corregidos y el informe consolidado en el PR [#198](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/198).

Cada flujo fue evaluado en 5 dimensiones fundamentales:
1. **Coherencia con Specs y Backend:** Rutas, payloads, DTOs y manejo de códigos `problem+json`.
2. **Consistencia Visual:** Adherencia al sistema de diseño Inka Athletics (tipografía, tokens de color, botones `wf-btn`, tarjetas `wf-card`).
3. **Responsive y Mobile-First:** Adaptabilidad en viewports desde 360 px hasta 1280 px, sin scroll horizontal espurio y con zonas táctiles mínimas de 44x44 px.
4. **Accesibilidad (a11y):** Roles semánticos WAI-ARIA, navegación por teclado (`Tab`, `Escape`), gestión de foco en modales y contrastes de color WCAG 2.1 AA.
5. **Estados de UI:** Estados de carga (esqueletos con `.shimmer`), estados vacíos informativos con llamada a la acción y estados de error con opción de reintento.

---

## 2. Matriz de Evaluación por Módulo

| Módulo | Flujos y Pantallas Auditadas | Coherencia con Spec / Backend | Diseño & Responsive | Accesibilidad (a11y) | Estados Carga / Vacío / Error | Estado General y Evidencia |
|---|---|:---:|:---:|:---:|:---:|:---:|
| **`mod-catalog`** | `/` (Home), `ProductCard`, `ProductDetailModal`, selector de orden | ✅ Rutas `/catalogo/productos`, `/productos/{id}`, `/disponibilidad` conformes con SPEC-06..09. | ✅ Grid flexible en 2 columnas móvil. | ✅ Enlace accesible `<Link href="/privacidad">` con foco visible implementado. | ✅ Grilla esqueleto accesible con animación `.shimmer` para eliminar CLS. | ✅ **Conforme**<br>(PR [#158](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/158), banner y limpieza en [#197](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/197), contador y chips en [#207](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/207); suite en `tests/unit/mod_catalog/`) |
| **`mod-chat`** | `/chat/[id]`, `Sidebar`, `MessageBubble`, bloques interactivos | ✅ Streaming SSE (`text/event-stream`), acciones de cliente M5 y bloques interactivos conformes con SPEC-05. | ✅ Burbujas fluidas, scroll automático respetando interacción del usuario. | ✅ Mensajes con roles de lectura, `aria-live` y atajos de teclado (issue [#211](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/issues/211), PR [#216](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/216)). | ✅ Skeletons en historial de conversaciones y feedback contextual. | ✅ **Corregido**<br>(PR [#193](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/193); P2 de región viva en [#216](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/216)) |
| **`mod-cart`** | `/carrito`, `BloqueCarrito`, aplicación y retiro de cupones | ✅ Conforme con SPEC-10 y SPEC-11 (`/carrito`, `/carrito/cupon`). | ✅ Responsive limpio, resumen flotante en mobile y drawer. | ✅ Anuncios `aria-live` en cambios de cantidad y alertas de stock. | ✅ Skeletons con `.shimmer` implementados en `CartPage.tsx`. | ✅ **Corregido**<br>(PR [#200](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/200); aviso de fusión del carrito en [#205](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/205)) |
| **`mod-checkout`** | `/checkout`, `/exito`, `DireccionForm`, `PagoForm` | ✅ Conforme con SPEC-12 y SPEC-14 (`/checkout`, `/checkout/{id}/pago`). | ✅ Stepper visual claro, campos agrupados y tipografía Inka. | ✅ Formularios controlados con `aria-invalid` y mensajes descriptivos; `RatingPopup` con flechas y roving tabindex ([#212](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/212)). | ✅ Indicador de carga durante procesamiento del pago. | ✅ **Corregido**<br>(PR [#201](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/201); P2 de teclado en [#212](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/212)) |
| **`mod-orders`** | `/pedidos`, `/pedido`, `/seguimiento` | ✅ `consulta-estado-pedido` con motivo de anulación y reembolso (backend #182, specs #132); pestaña "Finalizados" con `ENTREGADO` + `ANULADO`. | ✅ Pestañas "En proceso", "Finalizados"; desacople canónico de CSAT integrado hacia `mod-postventa` ([PR #153](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/153)). | ✅ Badges de estado con variantes accesibles. | ✅ Skeletons en lista de pedidos, paginación con "Ver más" y reintento en detalle. | ✅ **Corregido**<br>(PR [#192](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/192) y [#204](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/204)) |
| **`mod-postventa`** | `/devolucion`, `/reclamo`, `HistorialPostventa` | ✅ Conforme con SPEC-19..22 (`/devoluciones`, `/reclamos`, `/evidencias`). Dueño canónico de CSAT (`DeliveryRating`). | ✅ Formularios paso a paso con carga de adjuntos y vista previa. | ✅ Atrapamiento de foco en `AttachmentPopup` y `ModalShell`. | ✅ Estado vacío centrado con acción de chat y skeletons en historial. | ✅ **Corregido**<br>(PR [#202](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/202)) |
| **`mod-shipping`** | `CotizacionEnvio` dentro de `/checkout` | ✅ La cotización se recotiza al cambiar el carrito (SPEC-12 Req. 5, #185). | ✅ Firma estable del carrito y clave de caché por contenido. | ✅ No recotiza en cada tecla. | ✅ Sin hallazgo propio. | ✅ **Corregido**<br>(PR [#195](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/195)) |
| **`mod-auth`** | `/cuenta`, `AuthModal`, `LoginForm`, `RegistroForm`, `MiCuentaPage` | ✅ Conforme con SPEC-01..04 (`/sesion`, `/perfil`, `/registro`, OTP celular opcional); perfil resiliente ante 503 y recuperación de contraseña. | ✅ Modal responsive centrado en desktop y bottom sheet en mobile. | ✅ Contraseñas con botón de visibilidad `aria-pressed` y checklist de política. | ✅ Spinner de envío y retroalimentación de error por campo. | ✅ **Corregido**<br>(PR [#199](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/199)) |

---

## 3. Hallazgos y Mejoras Aplicadas

### Módulo `mod-catalog` (PR #158)
1. **Esqueleto de Carga en Home:**
   * **Antes:** Al cargar ofertas (`catalogo.isPending`), se mostraba únicamente `<p>Cargando productos…</p>`, provocando saltos de maquetación (CLS) cuando la respuesta del backend llegaba.
   * **Mejora:** Se implementó una grilla de 4 tarjetas esqueleto con animación `.shimmer` y `role="status"` con texto oculto accesible `Cargando productos…`, asegurando consistencia visual con `mod-cart` y `mod-orders`.
2. **Navegabilidad y Accesibilidad en Aviso Legal:**
   * **Antes:** El texto *"Conversas con un asistente virtual... Política de privacidad"* usaba un elemento `<span className="underline">` que simulaba ser un enlace sin ser interactivo.
   * **Mejora:** Se reemplazó por un enlace accesible `<Link href="/privacidad">` con foco visible y destino real.
3. **Microcopy y Semántica de Banner:**
   * Se enriqueció el carrusel de banners con `title` y descripción para lectores de pantalla.

---

## 4. Pendientes resueltos y bloqueos externos

* **[Pedidos] Anulación por falta de stock y aviso de reembolso (Issue #143):** ✅ resuelto en el PR [#192](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/192) (`d7f6d22`), mergeado el 2026-11-28. El backend expone `motivo` y `reembolso` desde backend [#182](https://github.com/Taller-SW-Web/G3-Chatbot-backend/issues/182).
* **[Pedidos] Desacople de CSAT a `mod-postventa`:** ✅ integrado en `development` vía PR [#153](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/153); `DeliveryRating` reside en `mod-postventa`.
* **[Catálogo] Contador «Mostrando 10 de N», «Ver más» y chips de relajación (#183, hallazgo 1):** ✅ resuelto por backend [#259](https://github.com/Taller-SW-Web/G3-Chatbot-backend/issues/259) (cerrada) y frontend [#207](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/207); el banner y la limpieza de `mockData` venían en [#197](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/197).
* **[Pedidos] `ANULADO` en la pestaña «Finalizados» (#187, hallazgo 2):** ✅ aplicado en el PR [#204](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/204), que continuó el trabajo de #196 (cerrado al eliminarse su rama base). La pestaña conserva `ENTREGADO` + `ANULADO`, según specs [#121](https://github.com/Taller-SW-Web/G3-Chatbot-specs/issues/121).
* **[P2 del bot] #209, #210 y #211:** ✅ cerrados el 2026-11-29/30 con [#212](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/212) (teclado en `RatingPopup`), [#213](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/213) (PII fuera de `localStorage`) y [#216](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/216) (región viva del chat). No quedan P1 ni P2 abiertos de H5-F1.

---

## 5. Pasada completa 8/8 (2026-11-27, cerrada el 2026-11-28)

Revisión por módulo contra las specs y el backend. Cada hallazgo tiene un issue con su repro y responsable; este informe no duplica los fixes, solo enlaza su estado final. **Todos los PRs listados están mergeados en `development`.**

| Módulo | Issue de hallazgos | Prioridad | Responsable | PR final | Estado final (2026-11-30) |
|---|---|---|---|---|---|
| `mod-auth` | [#182](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/issues/182) perfil, recuperación y cuenta | P1 | Diego | [#199](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/199) | ✅ Mergeado `40315bf`; issue cerrada |
| `mod-catalog` | [#183](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/issues/183) paginación, banner y `mockData` | P2 | Nikol | [#197](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/197) + [#207](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/207) | ✅ Mergeados `573af05`/`7522b3e`; backend #259 cerrada; issue cerrada |
| `mod-cart` | [#184](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/issues/184) CTA de pago con stock, promociones y vacío | P1 | Diego | [#200](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/200) + [#205](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/205) | ✅ Mergeados `267f5a2`/`dcb0ce1`; issue cerrada |
| `mod-shipping` | [#185](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/issues/185) recotizar al cambiar el carrito | P2 | Nikol | [#195](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/195) | ✅ Mergeado `8dde09d`; issue cerrada |
| `mod-checkout` | [#186](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/issues/186) confirmación, expiración y prellenado | P1 | Diego | [#201](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/201) | ✅ Mergeado `786876b`; issue cerrada |
| `mod-orders` | [#187](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/issues/187) historial y detalle | P2 | Nikol | [#204](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/204) (reemplaza #196) | ✅ Mergeado `712d949`; issue cerrada |
| `mod-postventa` | [#188](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/issues/188) formularios e historial | P1 | Diego | [#202](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/202) | ✅ Mergeado `5f2a0ae`; issue cerrada |
| `mod-chat` | [#189](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/issues/189) sugerencias, feedback y cámara | P1 | Nikol | [#193](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/193) | ✅ Mergeado `82de59a`; issue cerrada |
| `shared` | [#190](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/issues/190) modales y drawers accesibles | P1 | Nikol | [#194](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/194) | ✅ Mergeado `9d57cec`; issue cerrada |
| `shared` | [#191](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/issues/191) manifiestos, docs y CSP | P2 | Lume03 | [#206](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/206) | ✅ Mergeado `a7acfb1`; issue cerrada |
| `mod-checkout` | [#209](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/issues/209) teclado en `RatingPopup` | P2 (bot) | — | [#212](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/212) | ✅ Mergeado `13de638`; issue cerrada |
| `shared` | [#210](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/issues/210) PII en `localStorage` | P2 (bot) | — | [#213](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/213) | ✅ Mergeado `7f0f18a`; issue cerrada |
| `mod-chat` | [#211](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/issues/211) anuncios al lector de pantalla | P2 (bot) | — | [#216](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/216) | ✅ Mergeado `2ccb744`; issue cerrada |

### Evidencia automatizada

| Verificación | Resultado | Ejecución |
|---|---|---|
| CI de `development` (lint, tipos, unitarias, build, E2E con fakes, SonarCloud, auditoría) | ✅ | [run 46329392449](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/actions/runs/46329392449), commit `6109b47` |
| Lighthouse CI móvil (rendimiento y accesibilidad, H5-P4) | ✅ | Job `Lighthouse CI` del mismo run; mejoras de carga en PR [#164](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/164)/[#181](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/181). No audita modales: los cubrió #190 |
| E2E nocturno con LLM real | ✅ (histórico 2026-11-27) | [run 46051984732](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/actions/runs/46051984732); cerró el fallo de #157 |
| Mobile-first 390, 820 y 1280 px (`tests/e2e/mobile-first.spec.ts`) | ✅ | Job `E2E` del CI de `development` ([run 46329392449](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/actions/runs/46329392449)) |

### Criterio de cierre de H5-F1

H5-F1 **se cerró el 2026-11-28**: los hallazgos P1 (#182, #184, #186, #188, #189 y #190) se corrigieron con los PRs #199, #200, #201, #202, #193 y #194; los P2 de la misma pasada (#183, #185, #187 y #191) cerraron con #197/#207, #195, #204 y #206; y los P2 del bot (#209, #210 y #211) con #212, #213 y #216. El informe consolidado se mergeó en el PR [#198](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/pull/198) (`cad0d6e`), la issue [#145](https://github.com/Taller-SW-Web/G3-Chatbot-frontend/issues/145) quedó cerrada y la evidencia está enlazada en specs #141 y en [`evidencia-hito-5.md` §4.1](https://github.com/Taller-SW-Web/G3-Chatbot-specs/blob/development/docs/evidencia-hito-5.md#41-evaluación-integral-del-frontend-h5-f1).

El único seguimiento abierto es de **producción**, no de H5-F1: el catálogo real depende de G6 (503) y el E2E real está en 1/3. Ver [`estado-produccion.md`](https://github.com/Taller-SW-Web/G3-Chatbot-specs/blob/development/docs/operacion/estado-produccion.md).
