"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { CheckIcon } from "@/shared/ui/icons";
import { problemCode, httpStatus } from "@/shared/api/httpError";
import {
  RatingPopup,
  calificacionCompraDescartada,
} from "@/modules/mod-checkout/ui/RatingPopup";
import {
  vistaDesdeDetallePedido,
  vistaDesdeUltimoPedido,
  type PedidoDetalleExito,
} from "@/modules/mod-checkout/domain/pedidoExito";
import { useChatStore } from "@/shared/auth/chatStore";
import { maskEmail } from "@/shared/security/sanitize";

const sinSuscripcion = () => () => {};

/** Aviso textual sobre el envío del correo de confirmación (SPEC-16). */
export function avisoConfirmacion(correoEnmascarado?: string, fallbackEmail?: string): string {
  if (correoEnmascarado) {
    const emailConPuntos = correoEnmascarado.endsWith("…") || correoEnmascarado.endsWith(".")
      ? correoEnmascarado
      : `${correoEnmascarado}.`;
    return `Te enviaremos la confirmación a ${emailConPuntos}`;
  }
  if (fallbackEmail) {
    return `Te enviaremos la confirmación a ${maskEmail(fallbackEmail)}.`;
  }
  return "Te enviaremos la confirmación a tu correo.";
}

/**
 * `/exito?pedidoId=...`: pedido confirmado + detalle + calificación con estrellas.
 *
 * SPEC-14 Req. 7: si `ultimoPedido` sigue en memoria se usa ese resumen; tras
 * recargar se recupera el pedido con `GET /pedidos/{pedidoId}` (SPEC-17) a
 * través de `cargarPedido`, inyectado por el composition root de la ruta. La
 * recarga nunca repite `POST /checkout` ni el pago (RN-CHK-19) y no persiste
 * PII: el pedido no se guarda en `localStorage` (frontend#210).
 */
export function OrderSuccessPage({
  cargarPedido,
}: {
  /** Detalle del pedido propio (`pedidosPort.obtenerPedido`, SPEC-17). */
  cargarPedido?: (pedidoId: string) => Promise<PedidoDetalleExito>;
} = {}) {
  const router = useRouter();
  const params = useSearchParams();
  const pedidoId = params.get("pedidoId") ?? "";
  const ultimoPedido = useChatStore((s) => s.ultimoPedido);
  const accessToken = useChatStore((s) => s.accessToken);
  const cliente = useChatStore((s) => s.cliente);
  const [showRating, setShowRating] = useState(true);

  // El resumen en memoria solo aplica si la URL no trae otro pedido.
  const enMemoria =
    ultimoPedido && (!pedidoId || ultimoPedido.orderId === pedidoId)
      ? vistaDesdeUltimoPedido(ultimoPedido)
      : null;

  // Sin sesión no se consulta el pedido (SPEC-14 Req. 7 · Scenario: Sin sesión).
  const debeConsultar = Boolean(pedidoId) && !enMemoria && Boolean(accessToken) && Boolean(cargarPedido);

  const consulta = useQuery({
    // Comparte caché con `/pedido?pedidoId=` (SPEC-17).
    queryKey: ["pedido", pedidoId],
    queryFn: () => cargarPedido!(pedidoId),
    enabled: debeConsultar,
    retry: false,
    staleTime: 30_000,
  });

  const pedido = enMemoria ?? (consulta.data ? vistaDesdeDetallePedido(consulta.data) : null);
  const orderId = pedido?.pedidoId ?? "";

  // SPEC-24: "Ahora no" se recuerda por pedido en este navegador.
  const descartada = useSyncExternalStore(
    sinSuscripcion,
    () => (orderId ? calificacionCompraDescartada(orderId) : true),
    () => false
  );

  if (debeConsultar && consulta.isPending) {
    return (
      <div
        role="status"
        aria-live="polite"
        data-testid="pedido-cargando"
        className="relative min-h-full p-6 flex flex-col items-center justify-center gap-3 text-center"
      >
        <p className="text-[14px] text-text-secondary">Cargando tu pedido…</p>
      </div>
    );
  }

  if (!pedido) {
    const noEncontrado =
      Boolean(pedidoId) &&
      (problemCode(consulta.error) === "RECURSO_NO_ENCONTRADO" || httpStatus(consulta.error) === 404);
    const falloConsulta = Boolean(pedidoId) && consulta.isError && !noEncontrado;

    return (
      <div
        className="relative min-h-full p-6 flex flex-col items-center justify-center gap-4 text-center"
        data-testid="pedido-no-encontrado"
      >
        <h2 className="font-heading text-[20px] leading-7">
          {noEncontrado ? "No encontré ese pedido en tu cuenta" : "No se encontró información del pedido"}
        </h2>
        <p className="text-[14px] text-text-secondary">
          {noEncontrado
            ? "El pedido no existe o no pertenece a tu cuenta."
            : falloConsulta
              ? "No pudimos consultar el pedido. Revisa tu conexión e inténtalo de nuevo."
              : "No hay un pedido confirmado en esta sesión. Si acabas de realizar una compra, revisa tu historial o tu correo."}
        </p>
        {falloConsulta && (
          <button
            onClick={() => void consulta.refetch()}
            className="wf-btn w-full px-4 py-3 text-sm font-bold tracking-wide whitespace-nowrap bg-white border border-border-default"
          >
            REINTENTAR
          </button>
        )}
        <button
          onClick={() => router.push("/pedidos")}
          className="wf-btn w-full px-4 py-3 text-sm font-bold tracking-wide whitespace-nowrap bg-action-primary text-surface-ink hover:bg-action-primary-hover"
        >
          {noEncontrado ? "IR A MIS PEDIDOS" : "VER MIS PEDIDOS"}
        </button>
        <button
          onClick={() => router.push("/")}
          className="wf-btn w-full px-4 py-3 text-sm font-bold tracking-wide whitespace-nowrap bg-white border border-border-default"
        >
          SEGUIR COMPRANDO
        </button>
      </div>
    );
  }

  const correo = cliente?.correo;
  const last4 = pedido.tarjetaLast4;
  const marca = pedido.tarjetaMarca || "Tarjeta";
  const total = pedido.total;
  const aviso = avisoConfirmacion(pedido.correoEnmascarado, correo);
  const esConfirmado = pedido.confirmado;
  const plazoDias = pedido.plazoEstimadoDias;
  const textoPlazo = plazoDias
    ? `Entrega estimada en ${plazoDias} ${plazoDias === 1 ? "día hábil" : "días hábiles"}.`
    : "";

  return (
    <div className="relative min-h-full p-6 flex flex-col items-center gap-3 text-center">
      <div className="wf-check w-16 h-16 rounded-full flex items-center justify-center bg-success-background text-success-default"><CheckIcon size={24} /></div>
      <h2 className="font-heading text-[24px] leading-8">
        {esConfirmado ? "¡PEDIDO CONFIRMADO!" : "PAGO RECIBIDO"}
      </h2>
      <p className="text-[14px] text-text-secondary">
        {esConfirmado
          ? `Pedido ${orderId} · ${aviso} ${textoPlazo}`.trim()
          : `Pago recibido. Estamos confirmando tu pedido... ${textoPlazo}`.trim()}
      </p>
      <div className="rounded-md bg-white border border-border-default w-full p-3 text-left flex flex-col gap-2">
        <div className="flex justify-between text-[14px]"><span className="text-text-secondary">Total pagado</span><span className="font-heading text-[18px]">S/ {total.toFixed(2)}</span></div>
        <div className="border-t border-dashed border-border-default pt-2 flex flex-col gap-1 text-[13px]">
          {(pedido.lineas ?? []).map((it) => (
            <div key={it.nombre} className="flex justify-between gap-2"><span className="truncate">{it.nombre} × {it.cantidad}</span><span className="font-semibold shrink-0">S/ {(it.precio * it.cantidad).toFixed(2)}</span></div>
          ))}
          {typeof pedido.costoEnvio === "number" && pedido.costoEnvio > 0 && (
            <div className="flex justify-between gap-2 text-text-secondary"><span>Costo de envío</span><span className="font-semibold shrink-0">S/ {pedido.costoEnvio.toFixed(2)}</span></div>
          )}
        </div>
        <div className="border-t border-dashed border-border-default pt-2 text-[13px] flex flex-col gap-1">
          {last4 && (
            <div className="flex justify-between gap-2"><span className="text-text-secondary">Tarjeta</span><span className="font-semibold">{marca} •••• {last4}</span></div>
          )}
          <div className="flex justify-between gap-2"><span className="text-text-secondary">Entrega</span><span className="font-semibold text-right">{pedido.direccion ? (pedido.distrito ? `${pedido.direccion} · ${pedido.distrito}` : pedido.direccion) : "Dirección registrada"}</span></div>
          {pedido.nombre ? <div className="flex justify-between gap-2"><span className="text-text-secondary">Recibe</span><span className="font-semibold text-right">{pedido.nombre}</span></div> : null}
        </div>
      </div>
      <button onClick={() => router.push(`/pedido?pedidoId=${encodeURIComponent(orderId)}`)} className="wf-btn w-full py-3 text-sm font-bold tracking-wide bg-action-primary text-surface-ink hover:bg-action-primary-hover">VER ESTADO DEL PEDIDO</button>
      <button onClick={() => router.push("/")} className="wf-btn w-full py-3 text-sm font-bold tracking-wide bg-white border border-border-default">SEGUIR COMPRANDO</button>
      <button onClick={() => setShowRating(true)} className="text-[12px] font-semibold underline text-text-secondary">Calificar mi compra</button>

      {showRating && !descartada && (
        <RatingPopup pedidoId={orderId} onClose={() => setShowRating(false)} />
      )}
    </div>
  );
}
