"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useInfiniteQuery } from "@tanstack/react-query";
import { TruckIcon, CheckIcon, RefreshIcon, FileAlertIcon, XIcon, MessagePlusIcon } from "@/shared/ui/icons";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { container } from "@/shared/di/container";

type Tab = "proceso" | "entregados" | "reembolso" | "reclamos";

/**
 * Contenido de las pestañas de postventa. Lo inyecta el composition root
 * (`app/pedidos/page.tsx`) con componentes de `mod-postventa/public`, para que
 * `mod-orders` no dependa de `mod-postventa`.
 */
export type OrderHistorySlots = {
  reembolso?: ReactNode;
  reclamos?: ReactNode;
};

const TABS: Tab[] = ["proceso", "entregados", "reembolso", "reclamos"];
const TAB_LABEL: Record<Tab, string> = {
  proceso: "En proceso",
  entregados: "Finalizados",
  reembolso: "Reembolso/Cambio",
  reclamos: "Reclamos",
};

/** Pedidos por página del historial; "Ver más" pide la siguiente (SPEC-17 · alcance). */
export const PEDIDOS_POR_PAGINA = 20;

const DATE = new Intl.DateTimeFormat("es-PE", { day: "2-digit", month: "short", year: "numeric" });

function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : DATE.format(date);
}

/** `/pedidos` pestañas En proceso/Finalizados/Reembolsos/Reclamos. SPEC-17,18,21,22 */
export function OrderHistoryPage({
  initialTab = "proceso",
  slots,
  onPreguntarEnChat,
  onConsultarAsistente,
  chatOcupado = false,
}: {
  initialTab?: Tab;
  slots?: OrderHistorySlots;
  /** Abre una conversación nueva sobre el pedido (SPEC-05 Req. 13, RN-CNV-31). */
  onPreguntarEnChat?: (mensaje: string) => void;
  /** Abre una conversación nueva ejecutando la acción directa del estado vacío (SPEC-05 Req. 13, #253). */
  onConsultarAsistente?: (accion: string) => void;
  chatOcupado?: boolean;
}) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const router = useRouter();

  const pedidos = useInfiniteQuery({
    queryKey: ["pedidos", "historial"],
    queryFn: ({ pageParam }) =>
      container.pedidos.listarPedidos({ page: pageParam, pageSize: PEDIDOS_POR_PAGINA }),
    initialPageParam: 1,
    getNextPageParam: (ultima) =>
      ultima.page * ultima.pageSize < ultima.total ? ultima.page + 1 : undefined,
    enabled: tab === "proceso" || tab === "entregados",
    retry: false,
  });

  const allOrders = pedidos.data?.pages.flatMap((p) => p.items) ?? [];
  const inProcess = allOrders.filter((o) => o.estado !== "ENTREGADO" && o.estado !== "ANULADO");
  // "Finalizados" también muestra los anulados para que el cliente los encuentre;
  // las acciones de postventa solo aplican a ENTREGADO.
  const delivered = allOrders.filter((o) => o.estado === "ENTREGADO" || o.estado === "ANULADO");
  const visibleOrders = tab === "proceso" ? inProcess : delivered;

  return (
    <div className="p-4 flex flex-col gap-3">
      <div className="grid grid-cols-4 gap-1 bg-white border border-border-default rounded-md p-1">
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)} aria-pressed={tab === t}
            className={`rounded-sm py-2 text-[10px] font-bold tracking-wide transition-colors ${tab === t ? "bg-surface-ink text-text-inverse" : "text-text-secondary"}`}>
            {TAB_LABEL[t]}
          </button>
        ))}
      </div>

      {(tab === "proceso" || tab === "entregados") && (
        <div className="flex flex-col gap-3">
          {pedidos.isLoading && (
            <div role="status" aria-label="Cargando pedidos" className="flex flex-col gap-3 screen-enter">
              <p className="sr-only">Cargando pedidos…</p>
              {[1, 2, 3].map((n) => (
                <div key={n} className="rounded-md bg-white border border-border-default p-3.5 flex flex-col gap-2.5 wf-card">
                  <div className="flex justify-between items-center">
                    <div className="h-4 w-32 rounded shimmer" />
                    <div className="h-6 w-24 rounded-full shimmer" />
                  </div>
                  <div className="flex justify-between items-center py-0.5">
                    <div className="h-4 w-12 rounded shimmer" />
                    <div className="h-4 w-20 rounded shimmer" />
                  </div>
                  <div className="flex justify-between items-center py-0.5">
                    <div className="h-4 w-16 rounded shimmer" />
                    <div className="h-4 w-24 rounded shimmer" />
                  </div>
                  <div className="h-9 w-full rounded shimmer mt-1" />
                  <div className="grid grid-cols-2 gap-2 mt-1">
                    <div className="h-9 rounded shimmer" />
                    <div className="h-9 rounded shimmer" />
                  </div>
                </div>
              ))}
            </div>
          )}
          {pedidos.isError && (
            <div role="alert" className="flex flex-col items-center gap-3 bg-white p-5 rounded-md border border-border-default text-center">
              <p className="text-[14px] text-error-default font-medium">
                No puedo consultar tus pedidos en este momento.
              </p>
              <p className="text-[13px] text-text-secondary">
                Revisa tu conexión o intenta nuevamente.
              </p>
              <button
                type="button"
                onClick={() => void pedidos.refetch()}
                className="wf-btn px-6 py-2.5 text-[12px] font-bold bg-action-primary text-surface-ink rounded-sm"
              >
                REINTENTAR
              </button>
            </div>
          )}
          {!pedidos.isLoading && !pedidos.isError && visibleOrders.length === 0 && !pedidos.hasNextPage && (
            <div className="py-10 px-4 flex flex-col items-center justify-center text-center gap-3.5 bg-white rounded-md border border-border-default screen-enter my-1">
              <div className="w-14 h-14 rounded-full bg-surface-cloud flex items-center justify-center text-text-secondary border border-border-default">
                {tab === "proceso" ? <TruckIcon size={24} /> : <CheckIcon size={24} />}
              </div>
              <div className="flex flex-col gap-1 items-center max-w-[280px]">
                <h3 className="font-heading text-[16px] tracking-wide text-text-primary uppercase">
                  {tab === "proceso" ? "NO TIENES PEDIDOS EN PROCESO" : "NO TIENES PEDIDOS FINALIZADOS"}
                </h3>
                <p className="text-[13px] text-text-secondary leading-relaxed">
                  {tab === "proceso"
                    ? "Aún no tienes pedidos en esta pestaña. ¿Buscas tu próxima compra o necesitas ayuda con un pedido?"
                    : "Aún no tienes pedidos finalizados registrados en tu cuenta."}
                </p>
              </div>
              <button
                type="button"
                disabled={chatOcupado}
                onClick={() =>
                  onConsultarAsistente ? onConsultarAsistente("MIS_PEDIDOS") : router.push("/")
                }
                className="wf-btn px-6 py-2.5 text-[12px] font-bold bg-action-primary text-surface-ink hover:bg-action-primary-hover active:scale-95 transition-all shadow-sm rounded-sm tracking-wide uppercase mt-1 inline-flex items-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                CONSULTAR CON EL ASISTENTE
              </button>
            </div>
          )}
          {visibleOrders.map((order) => {
            const esAnulado = order.estado === "ANULADO";

            return (
              <div key={order.pedidoId} className="rounded-md bg-white border border-border-default p-3 flex flex-col gap-2 wf-card">
                <div className="flex justify-between items-center">
                  <span className="text-[13px] text-text-secondary">Pedido {order.pedidoId}</span>
                  <StatusBadge
                    variant={order.estado === "ENTREGADO" ? "success" : esAnulado ? "error" : "warning"}
                    icon={order.estado === "ENTREGADO" ? <CheckIcon size={16} /> : esAnulado ? <XIcon size={16} /> : <TruckIcon size={16} />}
                  >
                    {order.estadoEtiqueta}
                  </StatusBadge>
                </div>
                <div className="flex justify-between text-[14px]">
                  <span className="text-text-secondary">Total</span>
                  <span>S/ {order.total.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-[14px]">
                  <span className="text-text-secondary">Creado</span>
                  <span>{formatDate(order.fechaCreacion)}</span>
                </div>

                <button onClick={() => router.push(`/pedido?pedidoId=${encodeURIComponent(order.pedidoId)}`)}
                  className="wf-btn py-2.5 text-[11px] font-bold bg-white border border-border-default text-text-primary">
                  VER DETALLE
                </button>
                <div className="grid grid-cols-2 gap-2 mt-1">
                  <button onClick={() => router.push(`/seguimiento?pedidoId=${encodeURIComponent(order.pedidoId)}`)}
                    className="wf-btn py-2.5 text-[11px] font-bold bg-action-primary text-surface-ink inline-flex items-center justify-center gap-1">
                    <TruckIcon size={16} />VER SEGUIMIENTO
                  </button>
                  {tab === "entregados" && order.estado === "ENTREGADO" ? (
                    <button onClick={() => router.push(`/reclamo?pedidoId=${encodeURIComponent(order.pedidoId)}`)}
                      className="wf-btn py-2.5 text-[11px] font-bold bg-white border border-border-default text-text-primary inline-flex items-center justify-center gap-1">
                      <FileAlertIcon size={16} />REPORTAR PROBLEMA
                    </button>
                  ) : (
                    <span />
                  )}
                </div>
                {tab === "entregados" && order.estado === "ENTREGADO" ? (
                  <button onClick={() => router.push(`/devolucion?pedidoId=${encodeURIComponent(order.pedidoId)}`)}
                    className="wf-btn py-2.5 px-3 text-[11px] font-bold bg-white border border-border-default text-text-primary inline-flex items-center justify-center gap-2 text-center">
                    <RefreshIcon size={16} className="shrink-0 ml-1" />SOLICITAR CAMBIO O DEVOLUCIÓN
                  </button>
                ) : null}
                {onPreguntarEnChat ? (
                  <button
                    type="button"
                    disabled={chatOcupado}
                    onClick={() => onPreguntarEnChat(`Tengo una consulta sobre mi pedido ${order.pedidoId}`)}
                    aria-label={`Preguntar en el chat sobre el pedido ${order.pedidoId}`}
                    className="wf-btn py-2.5 px-3 text-[11px] font-bold bg-white border border-border-default text-text-primary hover:bg-surface-cloud inline-flex items-center justify-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <MessagePlusIcon size={16} className="shrink-0" />
                    PREGUNTAR EN EL CHAT
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {(tab === "proceso" || tab === "entregados") && pedidos.hasNextPage && (
        <button
          type="button"
          onClick={() => void pedidos.fetchNextPage()}
          disabled={pedidos.isFetchingNextPage}
          className="wf-btn py-2.5 text-[12px] font-bold bg-white border border-border-default text-text-primary disabled:opacity-60"
        >
          {pedidos.isFetchingNextPage ? "CARGANDO…" : "VER MÁS"}
        </button>
      )}
      {pedidos.isFetchNextPageError && (
        <p role="alert" className="text-[13px] text-error-default text-center">
          No pudimos cargar más pedidos.{" "}
          <button type="button" onClick={() => void pedidos.fetchNextPage()} className="font-bold underline">
            Reintentar
          </button>
        </p>
      )}

      {tab === "reembolso" ? slots?.reembolso ?? null : null}

      {tab === "reclamos" ? slots?.reclamos ?? null : null}
    </div>
  );
}
