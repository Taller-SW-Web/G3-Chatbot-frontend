"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpIcon, PhotoIcon } from "@/shared/ui/icons";
import { ProductCard } from "@/modules/mod-catalog/ui/ProductCard";
import {
  toAvailabilityState,
  canAddCard,
  type CatalogCardItem,
  type CatalogDetail,
} from "@/modules/mod-catalog/domain/entities/CatalogoUI";
import { isUnavailable, problemCode } from "@/shared/api/httpError";
import {
  ModalShell,
  ProductDetailModal,
} from "@/modules/mod-catalog/ui/blocks/DetalleProducto";
import { buscarProductosUseCase } from "@/modules/mod-catalog/application/buscarProductosUseCase";
import { verDetalleProductoUseCase } from "@/modules/mod-catalog/application/verDetalleProductoUseCase";
import { consultarDisponibilidadUseCase } from "@/modules/mod-catalog/application/consultarDisponibilidadUseCase";
import { listarPromocionesUseCase } from "@/modules/mod-catalog/application/listarPromocionesUseCase";
import { formatPromotionDate } from "@/modules/mod-catalog/domain/entities/PromocionesUI";
import {
  ORDEN_CATALOGO_POR_DEFECTO,
  ordenParaApi,
  type OrdenCatalogo,
} from "@/modules/mod-catalog/domain/entities/OrdenCatalogo";
import { SelectorOrden } from "@/modules/mod-catalog/ui/SelectorOrden";
import { container } from "@/shared/di/container";

/** Slides del banner: una por promoción vigente, hasta 4. */
const MAX_SLIDES_BANNER = 4;

/** SPEC-05 Req. 2 (decisión D1): avance automático dentro de la ventana de 5–7 s. */
const INTERVALO_BANNER_MS = 6000;

/** Confirmación visible: se retira sola para no tapar el compositor. */
const DURACION_TOAST_MS = 4000;

/** La pausa elegida sobrevive a la navegación dentro de la misma visita. */
const CLAVE_PAUSA_BANNER = "mod-catalog:home-banner-pausado";
const CONSULTA_MOVIMIENTO_REDUCIDO = "(prefers-reduced-motion: reduce)";

/** Oyentes de la pausa del banner (misma pestaña; sessionStorage no emite eventos). */
const oyentesPausaBanner = new Set<() => void>();

function leerPausaBanner(): boolean {
  try {
    return window.sessionStorage.getItem(CLAVE_PAUSA_BANNER) === "1";
  } catch {
    return false;
  }
}

function suscribirPausaBanner(oyente: () => void): () => void {
  oyentesPausaBanner.add(oyente);
  return () => {
    oyentesPausaBanner.delete(oyente);
  };
}

function leerPausaEnServidor(): boolean {
  return false;
}

function guardarPausaBanner(pausado: boolean): void {
  try {
    window.sessionStorage.setItem(CLAVE_PAUSA_BANNER, pausado ? "1" : "0");
  } catch {
    // Sin sessionStorage la elección vive solo en este montaje.
  }
  oyentesPausaBanner.forEach((oyente) => oyente());
}

function suscribirMovimientoReducido(oyente: () => void): () => void {
  const mq = window.matchMedia?.(CONSULTA_MOVIMIENTO_REDUCIDO);
  if (!mq) return () => {};
  mq.addEventListener("change", oyente);
  return () => mq.removeEventListener("change", oyente);
}

function leerMovimientoReducido(): boolean {
  return window.matchMedia?.(CONSULTA_MOVIMIENTO_REDUCIDO).matches ?? false;
}

function leerMovimientoReducidoEnServidor(): boolean {
  return false;
}

/** Producto y variante elegidos para agregar desde la home. */
export type HomeAgregarInput = {
  item: CatalogCardItem;
  sel: { sku: string | null; talla: string | null; color: string | null };
};

/** Resultado ya traducido a texto visible por el composition root. */
export type HomeAgregarResultado =
  | { ok: true; mensaje: string }
  | { ok: false; mensaje: string };

export type HomePageProps = {
  /** Agrega al carrito (la conversación anónima la resuelve el route file). */
  onAgregar: (input: HomeAgregarInput) => Promise<HomeAgregarResultado>;
  /** Crea la conversación y navega al chat; rechaza si no se pudo. */
  onAbrirChat: (texto: string) => Promise<void>;
  /** Límite del compositor (hoy vive en el contrato de mod-chat). */
  mensajeMaxCaracteres: number;
};

/** `/`: banner ofertas, grid en oferta, campo chat inferior. SPEC-05 Req.2, SPEC-06,08,09 */
export function HomePage({ onAgregar, onAbrirChat, mensajeMaxCaracteres }: HomePageProps) {
  const [banner, setBanner] = useState(0);
  const [orden, setOrden] = useState<OrdenCatalogo>(ORDEN_CATALOGO_POR_DEFECTO);
  const [detalleId, setDetalleId] = useState<string | null>(null);
  const [composer, setComposer] = useState("");
  const [creando, setCreando] = useState(false);
  /** Texto cuyo intento de crear la conversación falló, para reintentarlo. */
  const [fallido, setFallido] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [agregado, setAgregado] = useState<string | null>(null);
  const [agregandoId, setAgregandoId] = useState<string | null>(null);
  const agregando = agregandoId !== null;
  /** Pausa explícita del cliente: manda sobre hover/foco y persiste en la visita. */
  const pausado = useSyncExternalStore(suscribirPausaBanner, leerPausaBanner, leerPausaEnServidor);
  /** Interacción transitoria (hover, foco dentro o toque) que también pausa. */
  const [interaccionBanner, setInteraccionBanner] = useState(false);
  const movimientoReducido = useSyncExternalStore(
    suscribirMovimientoReducido,
    leerMovimientoReducido,
    leerMovimientoReducidoEnServidor
  );
  const timerToast = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Evita programar el toast si la respuesta del carrito llega tras desmontar. */
  const montado = useRef(true);
  /** Gesto táctil del banner: horizontal cambia de slide, el clic posterior no navega. */
  const swipeBanner = useRef<{ x: number; y: number; id: number } | null>(null);
  const swipeConsumido = useRef(false);

  // Banner alimentado por `GET /catalogo/promociones` (SPEC-05 · Scenario: Primera apertura).
  // Si falla o no hay promociones vigentes, el banner no se muestra y no hay error visible.
  const promociones = useQuery({
    queryKey: ["catalogo", "promociones"],
    queryFn: () => listarPromocionesUseCase(container.catalogo),
    retry: false,
    staleTime: 60_000,
  });
  const slides = (promociones.data ?? []).slice(0, MAX_SLIDES_BANNER);
  const slideActual = slides.length > 0 ? Math.min(banner, slides.length - 1) : 0;
  const promocion = slides[slideActual];

  // WCAG 2.2.2 / D1: sin avance con movimiento reducido ni mientras hay interacción.
  useEffect(() => {
    if (slides.length < 2 || pausado || interaccionBanner || movimientoReducido) return;
    const intervalo = window.setInterval(
      () => setBanner((actual) => (actual + 1) % slides.length),
      INTERVALO_BANNER_MS
    );
    return () => window.clearInterval(intervalo);
  }, [slides.length, pausado, interaccionBanner, movimientoReducido]);

  // El toast no debe sobrevivir al desmontaje ni a un nuevo agregado.
  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
      if (timerToast.current !== null) clearTimeout(timerToast.current);
    };
  }, []);

  // Grid con datos reales (SPEC-06). Sin fallback a mocks en este flujo.
  const catalogo = useQuery({
    queryKey: ["catalogo", "ofertas", orden],
    queryFn: () =>
      buscarProductosUseCase(container.catalogo, {
        pagina: 1,
        tamanio: 10,
        soloOfertas: true,
        ...(ordenParaApi(orden) ? { orden } : {}),
      }),
  });
  const productos: CatalogCardItem[] = catalogo.data?.items ?? [];

  const detalleQuery = useQuery({
    queryKey: ["catalogo", "detalle", detalleId],
    queryFn: () => verDetalleProductoUseCase(container.catalogo, detalleId as string),
    enabled: detalleId != null,
  });
  const detalle: CatalogDetail | null = detalleQuery.data ?? null;

  /** Cancela el retiro programado del toast (nuevo agregado o desmontaje). */
  function detenerToast() {
    if (timerToast.current !== null) {
      clearTimeout(timerToast.current);
      timerToast.current = null;
    }
  }

  function mostrarToast(mensaje: string) {
    if (!montado.current) return;
    detenerToast();
    setAgregado(mensaje);
    timerToast.current = setTimeout(() => {
      setAgregado(null);
      timerToast.current = null;
    }, DURACION_TOAST_MS);
  }

  // SPEC-09 Req. 2 "agregar desde la tarjeta": la línea la crea el backend con
  // nombre, imagen e id reales. El carrito y la conversación anónima los resuelve
  // `app/page.tsx`; aquí solo se pinta el resultado y se cierra el detalle.
  async function agregarItem(input: HomeAgregarInput) {
    if (agregando) return;
    detenerToast();
    setAgregandoId(input.item.product_id);
    try {
      const resultado = await onAgregar(input);
      if (!montado.current) return;
      if (resultado.ok) {
        setAviso(null);
        mostrarToast(resultado.mensaje);
        setDetalleId(null);
      } else {
        setAgregado(null);
        setAviso(resultado.mensaje);
      }
    } finally {
      if (montado.current) setAgregandoId(null);
    }
  }

  /** Pausa/reanudar explícito: se recuerda durante la visita (WCAG 2.2.2). */
  function alternarPausaBanner() {
    if (pausado) setInteraccionBanner(false);
    guardarPausaBanner(!pausado);
  }

  function onBannerBlur(event: React.FocusEvent<HTMLDivElement>) {
    const siguiente = event.relatedTarget as Node | null;
    if (siguiente && event.currentTarget.contains(siguiente)) return;
    setInteraccionBanner(false);
  }

  /** Deja el texto al route file, que crea la conversación y navega al chat. */
  async function irChat(texto?: string) {
    const limpio = texto?.trim();
    if (!limpio || limpio.length > mensajeMaxCaracteres || creando) return;
    setCreando(true);
    setFallido(null);
    try {
      await onAbrirChat(limpio);
      setComposer("");
    } catch {
      setFallido(limpio);
    } finally {
      setCreando(false);
    }
  }

  /** Swipe horizontal sobre el banner: siguiente/anterior slide sin salir de la home. */
  function onBannerPointerDown(e: React.PointerEvent<HTMLButtonElement>) {
    if (e.pointerType === "mouse" && e.buttons !== 1) return;
    swipeBanner.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
  }

  function onBannerPointerUp(e: React.PointerEvent<HTMLButtonElement>) {
    const inicio = swipeBanner.current;
    swipeBanner.current = null;
    if (!inicio || inicio.id !== e.pointerId) return;
    const dx = e.clientX - inicio.x;
    const dy = e.clientY - inicio.y;
    if (Math.abs(dx) < 50 || Math.abs(dx) <= Math.abs(dy)) return;
    swipeConsumido.current = true;
    const total = slides.length;
    if (total < 2) return;
    setBanner((actual) => (dx < 0 ? (actual + 1) % total : (actual + total - 1) % total));
  }

  function abrirOfertas() {
    if (swipeConsumido.current) {
      swipeConsumido.current = false;
      return;
    }
    void irChat("Ver ofertas");
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto no-scrollbar p-4">
        {promociones.isPending && (
          <div
            aria-hidden
            className="min-h-[260px] w-full rounded-lg bg-surface-soft shimmer"
          />
        )}
        {promocion && (
          <div
            data-testid="banner-carrusel"
            className="flex flex-col"
            onMouseEnter={() => setInteraccionBanner(true)}
            onMouseLeave={() => setInteraccionBanner(false)}
            onFocus={() => setInteraccionBanner(true)}
            onBlur={onBannerBlur}
            onTouchStart={() => setInteraccionBanner(true)}
            onTouchEnd={() => setInteraccionBanner(false)}
            onTouchCancel={() => setInteraccionBanner(false)}
          >
            <button onClick={abrirOfertas} disabled={creando}
              data-testid="banner-ofertas"
              onPointerDown={onBannerPointerDown}
              onPointerUp={onBannerPointerUp}
              onPointerCancel={() => { swipeBanner.current = null; }}
              style={{ touchAction: "pan-y" }}
              className="relative min-h-[260px] shrink-0 overflow-hidden rounded-lg w-full text-left bg-surface-ink text-text-inverse px-4 pt-5 pb-6"
              aria-label="Ver ofertas Inka Athletics">
              <span aria-hidden className="absolute inset-0 opacity-60" style={{
                background: "repeating-linear-gradient(115deg, transparent 0 40px, rgba(247,103,7,.14) 40px 42px, transparent 42px 90px, rgba(195,229,4,.10) 90px 92px)",
              }} />
              <span className="relative flex flex-col gap-2">
                <span className="inline-flex w-fit items-center gap-2 rounded-full bg-accent-volt-soft px-2.5 py-1 text-[11px] font-bold text-accent-volt-ink">
                  <span aria-hidden className="w-1.5 h-1.5 rounded-full bg-current" />OFERTAS DE LA SEMANA
                </span>
                <span className="font-heading text-[28px] leading-[32px]">ENCUENTRA TU<br /><span className="text-action-primary">PRÓXIMA META</span></span>
                <span className="inka-energy-bar" aria-hidden />
                <span className="text-[14px] font-bold text-text-inverse" data-testid="banner-promocion">{promocion.name}</span>
                <span className="text-[13px] text-text-inverse-soft">
                  {promocion.valid_until
                    ? `Vigente hasta el ${formatPromotionDate(promocion.valid_until)}.`
                    : "Equípate para dar tu mejor paso. Consulta disponibilidad."}
                </span>
                <span className="mt-1 inline-flex w-fit items-center gap-2 rounded-sm bg-action-primary px-4 py-2.5 text-[13px] font-bold tracking-wide text-surface-ink">VER OFERTAS →</span>
              </span>
              {slides.length > 1 && (
                <span className="absolute bottom-2 right-2 rounded-full bg-surface-ink-soft border border-border-inverse px-2 py-0.5 text-[11px] font-bold text-text-inverse">{slideActual + 1} / {slides.length}</span>
              )}
            </button>
            {/* Un indicador por promoción real: cada uno cambia el contenido del banner. */}
            {slides.length > 1 && (
              // Cada indicador es un objetivo de 24×24 (WCAG 2.5.8): el punto visible
              // sigue midiendo 8×8, pero el botón que lo envuelve da el área táctil.
              <div className="flex items-center justify-center gap-0 -mt-2">
                {slides.map((p, i) => (
                  <button key={p.promotion_id} aria-label={`Banner ${i + 1}: ${p.name}`} aria-pressed={i === slideActual} onClick={() => setBanner(i)}
                    className="flex h-6 min-w-6 items-center justify-center px-2">
                    <span aria-hidden className={`h-2 rounded-full transition-all ${i === slideActual ? "w-6 bg-surface-ink" : "w-2 bg-border-default"}`} />
                  </button>
                ))}
                {!movimientoReducido && (
                  <button
                    type="button"
                    data-testid="banner-pausa"
                    aria-label={pausado ? "Reanudar avance automático del banner" : "Pausar avance automático del banner"}
                    aria-pressed={pausado}
                    onClick={alternarPausaBanner}
                    className="wf-chip ml-2 flex h-6 items-center justify-center px-2 text-[11px] font-bold text-text-primary"
                  >
                    {pausado ? "Reanudar" : "Pausar"}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
        {!promociones.isPending && !promocion && (
          // Sin promociones no se muestra banner, pero se reserva su altura:
          // retirar el skeleton movía la grilla de ofertas y rompía el CLS.
          <div aria-hidden data-testid="banner-reservado" className="min-h-[260px] w-full" />
        )}

        <div className="flex items-end justify-between">
          <h2 className="font-heading text-[24px] leading-[32px]">PRODUCTOS EN OFERTA</h2>
          <button className="text-[12px] font-semibold underline text-text-secondary" disabled={creando} onClick={() => void irChat("Ver todo en oferta")}>Ver todo</button>
        </div>
        <SelectorOrden
          value={orden}
          onChange={setOrden}
          disabled={catalogo.isFetching || catalogo.isPending}
        />

        {/* Altura estable solo al cargar o sin ofertas: el skeleton mide 464 px,
            así que el estado vacío reserva lo mismo y no hay CLS. Con productos
            no se reserva altura y desaparece el hueco de H-01. */}
        <div
          className={`flex flex-col gap-3 ${
            catalogo.isPending || (!catalogo.isError && productos.length === 0)
              ? "min-h-[464px]"
              : ""
          }`}
        >
        {catalogo.isPending && (
          <div
            role="status"
            className="grid min-h-[464px] grid-cols-2 gap-3 screen-enter"
          >
            <p className="sr-only">Cargando productos…</p>
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="rounded-md bg-white border border-border-default p-2 flex flex-col gap-2 wf-card"
              >
                <div className="h-28 w-full rounded-md shimmer" />
                <div className="h-3 w-16 rounded shimmer" />
                <div className="h-5 w-3/4 rounded shimmer" />
                <div className="h-4 w-20 rounded shimmer" />
                <div className="h-4 w-14 rounded-full shimmer" />
              </div>
            ))}
          </div>
        )}
        {catalogo.isError && (
          <div role="alert" className="text-[13px] text-text-secondary rounded-md bg-white border border-border-default p-3 flex flex-col gap-2">
            <p>
              {isUnavailable(catalogo.error)
                ? "El catálogo no está disponible ahora (servicio o red). Revisa tu conexión e intenta de nuevo."
                : "No pudimos cargar el catálogo."}
            </p>
            <button
              onClick={() => void catalogo.refetch()}
              className="wf-chip w-fit px-3 py-1.5 text-[12px] font-semibold text-text-primary"
            >
              Reintentar
            </button>
          </div>
        )}
        {catalogo.data?.partial && (
          <p role="status" className="text-[13px] text-text-secondary">Mostramos parte de los resultados. No pudimos consultar todos los datos ahora.</p>
        )}
        {!catalogo.isPending && !catalogo.isError && !catalogo.data?.partial && productos.length === 0 && (
          <p className="text-[13px] text-text-secondary rounded-md bg-white border border-border-default p-3">
            No hay productos en oferta ahora mismo.
          </p>
        )}

        <div className="grid grid-cols-2 gap-3">
          {productos.map((p) => (
            <ProductCard key={p.product_id} producto={p} agregando={agregandoId === p.product_id}
              onDetalle={(item) => setDetalleId(item.product_id)}
              onAdd={(item) => {
                if (canAddCard(item) && item.sku && !agregando) {
                  void agregarItem({ item, sel: { sku: item.sku, talla: null, color: null } });
                }
              }} />
          ))}
        </div>
        </div>

        <p className="text-[12px] text-text-secondary rounded-md bg-white border border-border-default p-3">
          Conversas con un asistente virtual con IA. No compartas contraseñas ni datos de tarjeta en el chat.{" "}
          <Link href="/privacidad" className="underline hover:text-text-primary transition-colors">
            Política de privacidad
          </Link>
        </p>

        <div className="rounded-md bg-white border border-border-default p-3 flex flex-col gap-2">
          <p className="font-heading text-[15px] tracking-[0.06em] uppercase text-text-primary">Acciones rápidas</p>
          <p className="text-[14px] text-text-secondary">Todo listo para seguir avanzando.</p>
          <div className="flex flex-wrap gap-2">
            {["Ver ofertas", "Rastrear pedido", "Ayuda con devolución"].map((q) => (
              <button key={q} onClick={() => void irChat(q)} disabled={creando} className="wf-chip px-3 py-1.5 text-[12px] font-semibold text-text-primary hover:border-accent-signal disabled:opacity-60">{q}</button>
            ))}
          </div>
        </div>
        <p className="text-[12px] text-text-secondary">Toca + para agregar. Si el producto tiene opciones, elige talla y color.</p>
      </div>

      {(creando || fallido !== null) && (
        <div className="px-3 pt-2">
          {creando ? (
            <p role="status" className="rounded-md bg-white border border-border-default p-3 text-[13px] text-text-secondary">
              Creando conversación…
            </p>
          ) : (
            <div role="alert" className="rounded-md bg-error-background border border-error-default p-3 flex items-center justify-between gap-2">
              <p className="text-[13px] text-text-primary">No pudimos crear la conversación. Inténtalo de nuevo.</p>
              <button onClick={() => void irChat(fallido ?? "")}
                className="wf-btn shrink-0 px-3 py-2 text-[12px] font-bold bg-white border border-border-default">REINTENTAR</button>
            </div>
          )}
        </div>
      )}

      {aviso && (
        <p
          role="alert"
          aria-live="assertive"
          data-testid="home-aviso"
          className="fixed bottom-20 left-1/2 z-50 w-[min(92vw,28rem)] -translate-x-1/2 rounded-md border border-error-default bg-error-soft px-3 py-2.5 text-[13px] shadow-lg"
        >
          {aviso}
        </p>
      )}

      {agregado && (
        <p
          role="status"
          aria-live="polite"
          data-testid="home-agregado"
          className="fixed bottom-20 left-1/2 z-50 w-[min(92vw,28rem)] -translate-x-1/2 rounded-md border border-border-default bg-white px-3 py-2.5 text-[13px] shadow-lg"
        >
          {agregado}
        </p>
      )}

      <div className="flex shrink-0 items-center gap-2 border-t border-border-default bg-surface-cloud px-3 py-3">
        <button aria-label="Agregar imagen (próximamente)" title="Próximamente" disabled
          className="w-10 h-10 wf-btn flex items-center justify-center bg-surface-ink-soft text-text-inverse border border-border-inverse disabled:opacity-45 disabled:cursor-not-allowed"><PhotoIcon size={20} /></button>
        <input value={composer} maxLength={mensajeMaxCaracteres} disabled={creando} aria-label="Mensaje"
          onChange={(e) => setComposer(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") void irChat(composer); }}
          placeholder="Pregunta por zapatillas, tallas, pedidos…"
          className="flex-1 wf-chip px-4 py-2.5 text-sm outline-none min-w-0 bg-white text-text-primary placeholder:text-text-secondary disabled:opacity-60" />
        <button aria-label="Enviar" disabled={creando || !composer.trim()} onClick={() => void irChat(composer)}
          className="w-10 h-10 wf-btn flex items-center justify-center bg-surface-ink-soft text-text-inverse border border-border-inverse disabled:opacity-45 disabled:cursor-not-allowed"><ArrowUpIcon size={20} /></button>
      </div>

      {detalleId != null && detalleQuery.isPending && (
        <ModalShell title="Detalle de producto" onClose={() => setDetalleId(null)}>
          <p data-testid="detalle-cargando" className="text-[13px] text-text-secondary">
            Cargando detalle…
          </p>
        </ModalShell>
      )}
      {detalleId != null && detalleQuery.isError && (
        <ModalShell title="Detalle de producto" onClose={() => setDetalleId(null)}>
          <p data-testid="detalle-error" className="text-[13px] text-text-secondary">
            {problemCode(detalleQuery.error) === "PRODUCTO_NO_DISPONIBLE"
              ? "Producto no disponible."
              : isUnavailable(detalleQuery.error)
                ? "No pudimos cargar el detalle. Revisa tu conexión e intenta de nuevo."
                : "No pudimos cargar el detalle del producto."}
          </p>
          <button
            onClick={() => void detalleQuery.refetch()}
            className="wf-chip py-2 text-[13px] font-bold text-text-primary"
          >
            Reintentar
          </button>
        </ModalShell>
      )}
      {detalleId != null && detalle != null && (
        <ProductDetailModal
          p={detalle}
          agregando={agregandoId === detalleId}
          onClose={() => setDetalleId(null)}
          onAdd={(sel) => {
            const item = productos.find((c) => c.product_id === detalleId);
            if (item) void agregarItem({ item, sel });
          }}
          consultarDisponibilidad={(sku) =>
            consultarDisponibilidadUseCase(container.catalogo, { sku }).then((r) =>
              toAvailabilityState(r.status)
            )
          }
        />
      )}
    </div>
  );
}
