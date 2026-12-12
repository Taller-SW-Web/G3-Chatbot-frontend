# `mod-chat` — Chat

- **Owner:** @Taller-SW-Web/chatbot
- **Frontend:** carpeta `mod-chat`, rutas `[/chat/[id], /buscar, /sugerencias]`
- **Depende de:** todos los módulos de negocio (orquestador)
- **Contrato:** `/chat/conversaciones*` (REST + SSE)

## Responsabilidad

Conversación, historial, stream SSE del turno, render de bloques, sidebar de conversaciones y sugerencias. Es el único módulo que puede depender de todos; ningún módulo depende de `chat`.

## Superficie pública

| Tipo | Archivo | Qué expone |
|---|---|---|
| Frontend | `public.ts` | `ChatPage`, `Sidebar`, `SearchChatsPage`, `SugerenciasPage`, `MessageBubble`, `ChatWindow`, `useChat`, `crearConversacionUseCase`, `MENSAJE_MAX_CARACTERES` y tipos de chat/stream |

El store de sesión (`useChatStore`) vive en `shared/auth/chatStore` porque lo usan todas las pantallas.

## Rutas

| Método | Ruta | Caso de uso |
|---|---|---|
| GET | `/chat/[id]` | Historial y turno en vivo |
| GET | `/buscar?q=` | Búsqueda de conversaciones por título y mensajes |
| GET | `/sugerencias` | Formulario de sugerencias |

## Endpoints

`GET|POST /chat/conversaciones`, `GET /chat/conversaciones/buscar`, `POST /chat/conversaciones/{conversacionId}/mensajes` (REST y `text/event-stream`), `POST /chat/conversaciones/{conversacionId}/adjuntos`, `DELETE /chat/conversaciones/{conversacionId}/adjuntos/{adjuntoId}`, `GET /chat/adjuntos/{adjuntoId}`.

### Retroalimentación (SPEC-24)

- `POST /mensajes/{mensajeId}/reaccion`: pulgares solo en la última respuesta consolidada, con estado optimista y reintento silencioso (decisión D6). Las respuestas anteriores conservan "Copiar" y una reacción ya registrada queda como estado estático, sin botones para cambiarla. Copiar no llama al backend.
- `POST /sugerencias`: formulario de `/sugerencias` conectado, con captura JPG/PNG opcional y `Idempotency-Key`; muestra el código de seguimiento que devuelve el backend.

### Adjuntos (SPEC-23)

El compositor acepta hasta 3 imágenes JPG/PNG/WebP de 5 MB (`validateImageFile`), muestra el aviso de privacidad una vez por dispositivo, sube cada imagen con progreso y permite quitarla o reintentarla. El mensaje viaja con `adjuntoIds` y el historial muestra miniaturas con las URLs firmadas del backend; si una URL caduca se pide una nueva y, si falla, se muestra "Imagen no disponible". PDF queda fuera del alcance de SPEC-23.

## Dependencias externas

`mod-catalog`, `mod-cart`, `mod-checkout`, `mod-orders` y `mod-postventa` para renderizar sus bloques dentro de la conversación, siempre por `public.ts`. `mod-auth`, `mod-shipping` y `mod-postventa` están declarados para futuros bloques.

### Bloques de pedidos y postventa (delta M5)

`MessageBubble` renderiza `LISTA_PEDIDOS`, `ESTADO_PEDIDO`, `LISTA_RECLAMOS`, `ESTADO_RECLAMO`,
`CONSTANCIA_RECLAMO`, `LISTA_DEVOLUCIONES`, `ESTADO_DEVOLUCION` y `CONSTANCIA_DEVOLUCION` con los
componentes publicados por `mod-orders` y `mod-postventa`. `FORMULARIO/LOGIN` abre el `AuthModal`
global y `FORMULARIO/REENVIO_VERIFICACION` reutiliza `ReenviarVerificacionForm` de `mod-auth`.

Las acciones de cliente `IR_A_CHECKOUT`, `CERRAR_SESION`, `NUEVO_CHAT` y `BUSCAR_CHATS` se
interceptan en `ChatPage` antes de `ejecutarAccionChatUseCase`: una sola vez por turno, nunca al
rehidratar el historial. `/buscar` recibe el término en `payload.q`.

`VER_DETALLE_PRODUCTO` no se resuelve en el cliente: viaja por REST con el resto de acciones
(SPEC-05 Req. 8), queda registrada en el historial y el `ChatPage` abre `ProductDetailModal` con el
`product_id` del bloque `DETALLE_PRODUCTO` o, en su defecto, del payload. La ficha incluye su propio
CTA `AGREGAR AL CARRITO` (#296): envía `AGREGAR_AL_CARRITO` con `origen: "detalle"`, muestra
`AGREGANDO…` mientras la acción está en curso y `✓ AGREGADO AL CARRITO` al confirmar; si falla,
vuelve a habilitarse. `AGREGAR_AL_CARRITO` desde el modal se espera antes de cerrarlo; si el chat está
ocupado o la acción falla, el modal sigue abierto con un aviso `role="alert"`. Al agregar desde el "+"
de un `CARRUSEL_PRODUCTOS` (`origen: "carrusel"`), solo ese carrusel queda inerte y muestra un overlay
"Agregando…" (`role="status"`, `aria-busy="true"`) hasta que la acción termina; la ficha y el modal
conservan su propio estado.

## Accesibilidad

- El historial es una región viva `role="log"` (`aria-live="polite"`, `aria-relevant="additions"`) y el indicador de escritura `role="status"`; con `prefers-reduced-motion: reduce` los puntos de `.tdot` dejan de animarse.
- Las acciones de feedback (`BotFeedback`) son un `role="group"`: "Calificar respuesta" en la última respuesta y "Acciones de respuesta" en las anteriores. La reacción registrada de una respuesta anterior se anuncia como imagen con nombre accesible "Reacción registrada: me sirvió / no me sirvió".
- Los títulos de error usan `text-error-strong` sobre `bg-error-background` (5,10:1) para cumplir WCAG 1.4.3; el placeholder global sale del token `--color-text-placeholder` (5,39:1 sobre blanco).

## Pruebas

- Unitarias: `tests/unit/mod_chat/` (31 archivos)

## Reglas

- No importar `domain/`, `application/` ni `adapters/` de otro módulo.
- No tocar `shared/` sin label `cross-modulo`.
- Un PR de este módulo no modifica archivos de otro `mod-*`.
