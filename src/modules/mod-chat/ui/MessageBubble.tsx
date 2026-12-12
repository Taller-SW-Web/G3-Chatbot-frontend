"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type {
  Bloque,
  BloqueCarritoResumen,
  BloqueCarrusel,
  BloqueConfirmacion,
  BloqueConstanciaDevolucion,
  BloqueConstanciaReclamo,
  BloqueDetalle,
  BloqueError,
  BloqueEstadoDevolucion,
  BloqueEstadoPedido,
  BloqueEstadoReclamo,
  BloqueFormulario,
  BloqueListaDevoluciones,
  BloqueListaPedidos,
  BloqueListaReclamos,
  BloqueResumenCheckout,
  BloqueSelectorVariante,
  BloqueTexto,
  PromotionsBlock,
} from "@/modules/mod-chat/domain/entities/Bloque";
import {
  accionAgregarDeTarjeta,
  accionAgregarDesdeDetalle,
  accionVerDetalle,
  datosDeCarrito,
  detalleDeBloque,
  esFormularioRegistro,
  faltantesDeSelector,
  productosDeCarrusel,
  carouselMetadata,
  parseQuickActions,
  puedeComprarDesdeDetalle,
  sinPromocionesVaciasConOfertas,
} from "@/modules/mod-chat/domain/utils/bloquesChat";
import { sanitize } from "@/shared/security/sanitize";
import { parsePromotions } from "@/modules/mod-catalog/public";
import type { CatalogDetail } from "@/modules/mod-catalog/public";
import { ListaPromociones } from "@/modules/mod-catalog/public";
import { AccionesRapidas } from "@/modules/mod-chat/ui/blocks/AccionesRapidas";
import { AvisoDegradado } from "@/modules/mod-chat/ui/blocks/AvisoDegradado";
import { BloqueError as BloqueErrorView } from "@/shared/ui/BloqueError";
import { CarritoChat, FormularioRegistroChat, SelectorVarianteChat } from "@/modules/mod-chat/ui/blocks/BloquesContenedores";
import { FormularioLoginChat, FormularioReenvioVerificacionChat } from "@/modules/mod-chat/ui/blocks/FormulariosAuthChat";
import { FormularioDevolucionChat, FormularioReclamoChat } from "@/modules/mod-chat/ui/blocks/FormulariosPostventaChat";
import { OtpCelularChatBlock } from "@/modules/mod-chat/ui/blocks/OtpCelularChatBlock";
import { CarruselProductos } from "@/modules/mod-catalog/public";
import { ConfirmacionPedido, EstadoPedido, ListaPedidos } from "@/modules/mod-orders/public";
import {
  ConstanciaDevolucion,
  ConstanciaReclamo,
  EstadoDevolucion,
  EstadoReclamo,
  ListaDevoluciones,
  ListaReclamos,
} from "@/modules/mod-postventa/public";
import { DetalleProducto } from "@/modules/mod-catalog/public";
import { ResumenCheckout } from "@/modules/mod-checkout/public";
import { mensajePorCodigo } from "@/modules/mod-chat/ui/chatPresentacion";
import { dividirResaltado } from "@/modules/mod-chat/ui/resaltadoChat";
import { TextoMarkdown } from "@/modules/mod-chat/ui/TextoMarkdown";
import { MessageAttachments } from "@/modules/mod-chat/ui/MessageAttachments";
import type { AdjuntoMensaje } from "@/modules/mod-chat/domain/entities/Adjunto";
import type { AccionRapidaChat } from "@/modules/mod-chat/ui/ChatWindow";

type Props = {
  texto: string;
  rol: "user" | "bot";
  /** Bloques del turno (SPEC-05 Req. 4); los tipos sin componente no se pintan. */
  bloques?: Bloque[];
  /** Imágenes del mensaje (SPEC-23). */
  adjuntos?: AdjuntoMensaje[];
  /** Respuesta en construcción: tokens llegando por SSE (efecto de escritura en vivo). */
  streaming?: boolean;
  /** First bot reply: Botleta introduction. */
  isFirstAssistant?: boolean;
  degradado?: boolean;
  motivoDegradado?: string;
  actionsBusy?: boolean;
  /** The last action failed: submitted selectors may be used again. */
  actionFailed?: boolean;
  /** Se está agregando al carrito desde el carrusel de este mensaje (issue #238). */
  agregandoCarrito?: boolean;
  onQuickAction?: (accion: AccionRapidaChat) => void;
};

/** Texto del chat con códigos y promociones en negrita. Sin innerHTML (R7). */
export function renderChatText(texto: string, dark = false): ReactNode {
  const segmentos = dividirResaltado(sanitize(texto));
  return segmentos.map((s, i) =>
    s.resaltado ? (
      <strong key={i} className={`font-bold ${dark ? "text-text-inverse" : "text-text-primary"}`}>{s.texto}</strong>
    ) : (
      <span key={i}>{s.texto}</span>
    )
  );
}

function esBloqueTexto(b: Bloque): b is BloqueTexto {
  return b.tipo === "TEXTO" && typeof (b as BloqueTexto).texto === "string";
}

function esBloqueError(b: Bloque): b is BloqueError {
  return b.tipo === "ERROR" && typeof (b as BloqueError).code === "string";
}

/**
 * CTA "AGREGAR AL CARRITO" de la ficha del chat (#296). Lleva su propio ciclo
 * pendiente/confirmado para que una ficha histórica no muestre "Agregando…"
 * durante turnos ajenos y para no tapar el carrusel de complementos.
 */
function CtaAgregarDesdeDetalle({
  detalle,
  onAccion,
  actionsBusy,
  actionFailed,
}: {
  detalle: CatalogDetail;
  onAccion?: (accion: AccionRapidaChat) => void;
  actionsBusy: boolean;
  actionFailed: boolean;
}) {
  const [enCurso, setEnCurso] = useState(false);
  const [agregado, setAgregado] = useState(false);
  const estadoRef = useRef<HTMLSpanElement>(null);
  const [antesBusy, setAntesBusy] = useState(actionsBusy);
  if (actionsBusy !== antesBusy) {
    setAntesBusy(actionsBusy);
    if (antesBusy && !actionsBusy && enCurso) {
      setEnCurso(false);
      if (!actionFailed) setAgregado(true);
    }
  }
  useEffect(() => {
    if (agregado) estadoRef.current?.focus();
  }, [agregado]);
  const pendiente = enCurso && actionsBusy;
  return (
    <>
      <button
        type="button"
        data-testid="btn-agregar-detalle"
        disabled={!onAccion || actionsBusy || agregado}
        aria-busy={pendiente}
        onClick={() => {
          if (!onAccion || actionsBusy || agregado) return;
          setEnCurso(true);
          onAccion(accionAgregarDesdeDetalle(detalle));
        }}
        className={`mt-3 w-full wf-btn py-3 text-sm font-bold tracking-wide disabled:opacity-40 disabled:cursor-not-allowed ${
          agregado ? "bg-success-background text-success-strong" : "bg-action-primary text-surface-ink"
        }`}
      >
        {pendiente ? "AGREGANDO…" : agregado ? "✓ AGREGADO AL CARRITO" : "AGREGAR AL CARRITO"}
      </button>
      <span
        ref={estadoRef}
        role="status"
        aria-live="polite"
        tabIndex={-1}
        data-testid="detalle-cta-estado"
        className="sr-only"
      >
        {pendiente ? "Agregando al carrito" : agregado ? "Agregado al carrito" : ""}
      </span>
    </>
  );
}

/**
 * Renderiza un bloque por tipo con los componentes existentes. Las acciones de los
 * bloques (agregar, ver detalle, elegir variante) salen por `onQuickAction`; el reenvío del
 * correo de confirmación llama al BFF desde el propio bloque. Los tipos sin forma definida en
 * `Bloque` no se pintan.
 */
export function renderBloque(
  bloque: Bloque,
  clave: number,
  onQuickAction?: (accion: AccionRapidaChat) => void,
  actionsBusy = false,
  actionFailed = false,
  agregandoCarrito = false
): ReactNode {
  if (!bloque || typeof bloque !== "object") return null;
  if (esBloqueTexto(bloque)) {
    return <p key={clave} data-testid="bloque-texto">{renderChatText(bloque.texto)}</p>;
  }
  if (esBloqueError(bloque)) {
    return (
      <BloqueErrorView
        key={bloque.id || clave}
        code={bloque.code}
        mensaje={mensajePorCodigo(bloque.code)}
      />
    );
  }
  switch (bloque.tipo) {
    case "ACCIONES_RAPIDAS": {
      const b = parseQuickActions(bloque);
      if (!b || b.acciones.length === 0) return null;
      return (
        <div key={clave} data-testid="bloque-acciones-rapidas" className="mt-2">
          <AccionesRapidas
            pregunta={b.pregunta}
            acciones={b.acciones}
            onAccion={onQuickAction}
            busy={actionsBusy}
          />
        </div>
      );
    }
    case "LISTA_PROMOCIONES": {
      const items = parsePromotions((bloque as PromotionsBlock).datos?.promociones);
      return <div key={clave} className="mt-2"><ListaPromociones promos={items} unavailable={(bloque as PromotionsBlock).datos?.unavailable === true} /></div>;
    }
    case "DETALLE_PRODUCTO": {
      const detalle = detalleDeBloque(bloque as BloqueDetalle);
      if (!detalle) return null;
      return (
        <div key={clave} data-testid="bloque-detalle-producto" className="mt-2">
          <DetalleProducto p={detalle} />
          {/* CTA de la ficha (SPEC-09 Req. 3, #296): va antes de los complementos. */}
          {puedeComprarDesdeDetalle(detalle) && (
            <CtaAgregarDesdeDetalle
              detalle={detalle}
              onAccion={onQuickAction}
              actionsBusy={actionsBusy}
              actionFailed={actionFailed}
            />
          )}
        </div>
      );
    }
    case "RESUMEN_CHECKOUT": {
      const b = bloque as BloqueResumenCheckout;
      return (
        <div key={clave} data-testid="bloque-resumen-checkout" className="mt-2">
          <ResumenCheckout
            total={b.total}
            direccion={b.direccion}
            tarjetaLast4={String(b.tarjetaEnmascarada ?? "").slice(-4)}
          />
        </div>
      );
    }
    case "CARRUSEL_PRODUCTOS": {
      const productos = productosDeCarrusel(bloque as BloqueCarrusel);
      if (!productos) return null;
      return (
        <div
          key={clave}
          data-testid="bloque-carrusel-productos"
          className="relative mt-2"
          aria-busy={agregandoCarrito || undefined}
        >
          {/* Inerte mientras otra acción está en curso (`onQuickAction` ausente). */}
          <div inert={!onQuickAction}>
            <CarruselProductos
              {...carouselMetadata(bloque as BloqueCarrusel)}
              productos={productos}
              onAdd={(p) => onQuickAction?.(accionAgregarDeTarjeta(p))}
              onDetalle={(p) => onQuickAction?.(accionVerDetalle(p))}
              onSiguiente={(payload) => onQuickAction?.({ id: "BUSCAR_PAGINA", etiqueta: "Ver más", payload })}
            />
          </div>
          {agregandoCarrito && (
            // Fuera del subárbol inerte para que el lector sí anuncie el estado.
            <div
              role="status"
              aria-live="polite"
              data-testid="carrusel-agregando"
              className="absolute inset-0 z-10 flex items-center justify-center gap-2 rounded-md bg-white/85 backdrop-blur-[1px]"
            >
              <span
                aria-hidden="true"
                className="h-4 w-4 animate-spin rounded-full border-2 border-border-default border-t-action-primary motion-reduce:animate-none"
              />
              <span className="text-[13px] font-semibold text-text-primary">Agregando…</span>
            </div>
          )}
        </div>
      );
    }
    case "CARRITO": {
      const datos = datosDeCarrito(bloque as BloqueCarritoResumen);
      if (!datos) return null;
      return (
        <div key={clave} data-testid="bloque-carrito-chat" className="mt-2">
          <CarritoChat datos={datos} />
        </div>
      );
    }
    case "SELECTOR_VARIANTE": {
      const pedido = faltantesDeSelector(bloque as BloqueSelectorVariante);
      if (!pedido) return null;
      return (
        <div key={clave} className="mt-2">
          <SelectorVarianteChat
            productId={pedido.productId}
            name={pedido.name}
            image={pedido.image}
            busy={actionsBusy}
            failed={actionFailed}
            faltantes={pedido.faltantes}
            seleccionInicial={pedido.seleccion}
            cantidad={pedido.cantidad}
            variantes={pedido.variantes}
            onAccion={onQuickAction}
          />
        </div>
      );
    }
    case "FORMULARIO": {
      const formulario = bloque as BloqueFormulario;
      if (formulario.formulario === "OTP_CELULAR") {
        return (
          <div key={clave} className="mt-2" data-testid="bloque-otp-celular">
            <OtpCelularChatBlock celularEnmascarado={formulario.celularEnmascarado} />
          </div>
        );
      }
      if (formulario.formulario === "LOGIN") {
        return (
          <div key={clave} className="mt-2">
            <FormularioLoginChat />
          </div>
        );
      }
      if (formulario.formulario === "REENVIO_VERIFICACION") {
        return (
          <div key={clave} className="mt-2">
            <FormularioReenvioVerificacionChat />
          </div>
        );
      }
      if (formulario.formulario === "RECLAMO") {
        return (
          <div key={clave} className="mt-2" data-testid="bloque-formulario-reclamo">
            <FormularioReclamoChat
              datos={formulario.datos}
              onAccion={onQuickAction}
              busy={actionsBusy}
            />
          </div>
        );
      }
      if (formulario.formulario === "DEVOLUCION") {
        return (
          <div key={clave} className="mt-2" data-testid="bloque-formulario-devolucion">
            <FormularioDevolucionChat
              datos={formulario.datos}
              onAccion={onQuickAction}
              busy={actionsBusy}
            />
          </div>
        );
      }
      if (!esFormularioRegistro(formulario)) return null;
      return (
        <div key={clave} className="mt-2">
          <FormularioRegistroChat />
        </div>
      );
    }
    case "LISTA_PEDIDOS": {
      const b = bloque as BloqueListaPedidos;
      if (!Array.isArray(b.datos?.pedidos)) return null;
      return (
        <div key={clave} className="mt-2">
          <ListaPedidos
            pedidos={b.datos.pedidos}
            mensaje={b.datos.mensaje}
            onSeleccionar={onQuickAction
              ? (pedidoId) => onQuickAction({ id: "CONSULTAR_PEDIDOS", etiqueta: "Ver pedido", payload: { pedidoId } })
              : undefined}
          />
        </div>
      );
    }
    case "ESTADO_PEDIDO": {
      const b = bloque as BloqueEstadoPedido;
      if (!b.datos || !Array.isArray(b.datos.hitos)) return null;
      const seguimiento = b.datos.seguimiento && Array.isArray(b.datos.seguimiento.hitos)
        ? b.datos.seguimiento
        : undefined;
      return (
        <div key={clave} className="mt-2">
          <EstadoPedido pedido={b.datos.pedido} hitos={b.datos.hitos} seguimiento={seguimiento} />
        </div>
      );
    }
    case "LISTA_RECLAMOS": {
      const b = bloque as BloqueListaReclamos;
      if (!Array.isArray(b.datos?.reclamos)) return null;
      return (
        <div key={clave} className="mt-2">
          <ListaReclamos
            reclamos={b.datos.reclamos}
            onSeleccionar={onQuickAction
              ? (codigoSeguimiento) => onQuickAction({ id: "CONSULTAR_RECLAMO", etiqueta: "Ver reclamo", payload: { codigoSeguimiento } })
              : undefined}
          />
        </div>
      );
    }
    case "ESTADO_RECLAMO": {
      const b = bloque as BloqueEstadoReclamo;
      if (!b.datos || typeof b.datos.codigoSeguimiento !== "string") return null;
      return (
        <div key={clave} className="mt-2">
          <EstadoReclamo datos={b.datos} />
        </div>
      );
    }
    case "CONSTANCIA_RECLAMO": {
      const b = bloque as BloqueConstanciaReclamo;
      if (!b.datos || typeof b.datos.codigoSeguimiento !== "string") return null;
      return (
        <div key={clave} className="mt-2">
          <ConstanciaReclamo datos={b.datos} />
        </div>
      );
    }
    case "LISTA_DEVOLUCIONES": {
      const b = bloque as BloqueListaDevoluciones;
      if (!Array.isArray(b.datos?.devoluciones)) return null;
      return (
        <div key={clave} className="mt-2">
          <ListaDevoluciones
            devoluciones={b.datos.devoluciones}
            onSeleccionar={onQuickAction
              ? (devolucionId) => onQuickAction({ id: "CONSULTAR_DEVOLUCION", etiqueta: "Ver solicitud", payload: { devolucionId } })
              : undefined}
          />
        </div>
      );
    }
    case "ESTADO_DEVOLUCION": {
      const b = bloque as BloqueEstadoDevolucion;
      if (!b.datos || typeof b.datos.devolucionId !== "string") return null;
      return (
        <div key={clave} className="mt-2">
          <EstadoDevolucion datos={b.datos} />
        </div>
      );
    }
    case "CONSTANCIA_DEVOLUCION": {
      const b = bloque as BloqueConstanciaDevolucion;
      if (!b.datos || typeof b.datos.devolucionId !== "string") return null;
      return (
        <div key={clave} className="mt-2">
          <ConstanciaDevolucion datos={b.datos} />
        </div>
      );
    }
    case "CONFIRMACION_PEDIDO": {
      const b = bloque as BloqueConfirmacion;
      const pedidoId = b.datos?.pedidoId ?? b.pedidoId ?? "";
      const correoEnmascarado = b.datos?.correoEnmascarado ?? b.correoEnmascarado ?? "";
      return (
        <div key={clave} data-testid="bloque-confirmacion-pedido" className="mt-2">
          <ConfirmacionPedido pedidoId={pedidoId} correoEnmascarado={correoEnmascarado} />
        </div>
      );
    }
    default:
      return null;
  }
}

/** Burbuja de mensaje. Todo texto pasa por sanitize (R7). */
export function MessageBubble({
  texto,
  rol,
  bloques = [],
  adjuntos = [],
  streaming = false,
  isFirstAssistant = false,
  degradado = false,
  motivoDegradado,
  onQuickAction,
  actionsBusy = false,
  actionFailed = false,
  agregandoCarrito = false,
}: Props) {
  if (rol === "user") {
    return (
      <div
        data-testid="message-bubble"
        data-rol="user"
        className="msg-in self-end max-w-[80%] rounded-md rounded-br-xs px-3 py-2 text-[14px] leading-5 bg-surface-ink text-text-inverse"
      >
        {texto && <p>{renderChatText(texto, true)}</p>}
        {adjuntos.length > 0 && <MessageAttachments adjuntos={adjuntos} />}
      </div>
    );
  }
  return (
    <div
      data-testid="message-bubble"
      data-rol="bot"
      className="msg-in self-start max-w-[85%] rounded-md rounded-bl-xs px-3 py-2 text-[14px] leading-5 bg-white text-text-primary border border-border-default"
    >
      {/*
        Mientras llega el stream el contenido queda `inert`: no entra a la región
        viva (anunciar cada token satura al lector) y los botones de los bloques
        tampoco reciben foco. El mensaje final se anuncia una vez cuando
        `streaming` pasa a false y la burbuja se consolida en el log.
      */}
      <div inert={streaming || undefined}>
        {isFirstAssistant && (
          <p data-testid="presentacion-botleta">
            Soy Botleta, asistente virtual. Conversas con un asistente virtual con IA.
            No compartas contraseñas ni datos de tarjeta.
          </p>
        )}
        {degradado && <AvisoDegradado motivo={motivoDegradado} />}
        {texto && <TextoMarkdown texto={sanitize(texto)} />}
        {adjuntos.length > 0 && <MessageAttachments adjuntos={adjuntos} />}
        {sinPromocionesVaciasConOfertas(bloques).map((bloque, i) => renderBloque(bloque, i, onQuickAction, actionsBusy, actionFailed, agregandoCarrito))}
      </div>
      {streaming && (
        <span data-testid="typing-indicator" role="status" className="inline-flex items-center gap-1 ml-1.5 align-middle">
          <span className="sr-only">Escribiendo…</span>
          <span className="tdot" aria-hidden="true" style={{ animationDelay: "0ms" }} />
          <span className="tdot" aria-hidden="true" style={{ animationDelay: "200ms" }} />
          <span className="tdot" aria-hidden="true" style={{ animationDelay: "400ms" }} />
        </span>
      )}
    </div>
  );
}
