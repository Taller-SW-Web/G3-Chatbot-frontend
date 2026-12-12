"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { XIcon } from "@/shared/ui/icons";
import { AvailabilityBadge } from "@/modules/mod-catalog/ui/AvailabilityBadge";
import { ProductImage } from "@/modules/mod-catalog/ui/ProductImage";
import {
  findVariantSku,
  canAddWithAvailability,
  toAvailabilityState,
  type AvailabilityState,
  type CatalogDetail,
} from "@/modules/mod-catalog/domain/entities/CatalogoUI";
import { PriceTag } from "@/modules/mod-catalog/ui/PriceTag";
import { sanitize } from "@/shared/security/sanitize";

export type { CatalogDetail };

/** Consulta la disponibilidad real del SKU elegido (SPEC-10). */
export type ConsultarDisponibilidad = (sku: string) => Promise<AvailabilityState>;

const COLOR_HEX: Record<string, string> = {
  negro: "#1B1812",
  blanco: "#FFFFFF",
  gris: "#868E96",
  rojo: "#C0392B",
  azul: "#2471A3",
  verde: "#1E8449",
  amarillo: "#F1C40F",
  rosa: "#E91E8C",
  morado: "#7D3C98",
  naranja: "#E67E22",
  beige: "#D5C7A3",
  marron: "#7B4B2A",
};

/** Color de muestra: mapa conocido o tono estable derivado del nombre. */
export function colorSwatch(name: string): string {
  const key = name.trim().toLowerCase();
  const known = COLOR_HEX[key];
  if (known) return known;
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) % 360;
  return `hsl(${hash}, 45%, 55%)`;
}

const FOCUSABLE =
  'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

/** Overlay accesible: role dialog, Escape para cerrar y foco atrapado. */
export function ModalShell({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key !== "Tab" || !ref.current) return;
      const focusables = ref.current.querySelectorAll<HTMLElement>(FOCUSABLE);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  // WCAG 2.4.3: guarda el foco previo y lo devuelve al cerrar el modal.
  useEffect(() => {
    const focoPrevio = document.activeElement;
    ref.current?.focus();
    return () => {
      if (focoPrevio instanceof HTMLElement && focoPrevio.isConnected) focoPrevio.focus();
    };
  }, []);

  return (
    <div
      className="absolute inset-0 z-40 flex items-center justify-center bg-surface-ink/60 fade-in p-5"
    >
      <button type="button" tabIndex={-1} aria-hidden="true"
        className="absolute inset-0 cursor-default" onClick={onClose} />
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative pop-in w-full max-w-[320px] bg-white rounded-lg shadow-xl p-4 flex flex-col gap-3 max-h-[85%] overflow-y-auto no-scrollbar outline-none scroll-pt-16"
      >
        {/* Encabezado fijo (#295): al desplazar el detalle, «Cerrar» no se sale del borde. */}
        <div
          data-testid="modal-encabezado"
          className="sticky top-0 z-10 -mx-4 -mt-4 px-4 pt-4 pb-2 bg-white border-b border-border-default flex items-center justify-between gap-2"
        >
          <p className="min-w-0 font-heading text-[15px] uppercase">{title}</p>
          <button
            aria-label="Cerrar detalle"
            onClick={onClose}
            className="w-11 h-11 shrink-0 wf-btn flex items-center justify-center bg-surface-ink-soft text-text-inverse border border-border-inverse"
          >
            <XIcon size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Cuerpo del detalle (SPEC-09): galería, descripción completa, características y variantes. */
export function DetalleProducto({
  p,
  showAvailability = true,
  showVariantSummary = true,
  showGallery = true,
}: {
  p: CatalogDetail;
  showAvailability?: boolean;
  /** El modal ya tiene el selector interactivo; el bloque del chat resume las opciones. */
  showVariantSummary?: boolean;
  /** El modal pinta su propia imagen grande. */
  showGallery?: boolean;
}) {
  const descripcion = p.description ?? p.shortDescription;
  const imagenes = p.images?.length ? p.images : p.image ? [p.image] : [];
  const caracteristicas = p.characteristics ?? [];
  return (
    <div className="flex flex-col gap-2">
      {showGallery && imagenes.length > 0 && (
        <div
          data-testid="detalle-galeria"
          role="group"
          aria-label="Imágenes del producto"
          className="flex gap-2 overflow-x-auto no-scrollbar"
        >
          {imagenes.map((src, i) => (
            <ProductImage
              key={`${src}-${i}`}
              src={src}
              alt={`${p.name}${imagenes.length > 1 ? ` (${i + 1})` : ""}`}
              className="h-40 w-40 shrink-0"
            />
          ))}
        </div>
      )}
      <p className="font-heading text-[20px] uppercase">{sanitize(p.name)}</p>
      {p.brand && <p className="text-[13px] text-text-secondary">{sanitize(p.brand)}</p>}
      {descripcion && (
        <p data-testid="detalle-descripcion" className="text-[13px] text-text-secondary">
          {sanitize(descripcion)}
        </p>
      )}
      <div className="text-[14px] text-text-secondary"><PriceTag {...p} /></div>
      {showAvailability && <AvailabilityBadge state={p.availability} className="w-fit" />}
      {showAvailability && p.availability === "SIN_DATO" && (
        <p role="status" className="text-[13px] text-text-secondary">
          No pudimos consultar la disponibilidad ahora.
        </p>
      )}
      {caracteristicas.length > 0 && (
        <dl data-testid="detalle-caracteristicas" className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-1 text-[13px]">
          {caracteristicas.map((row, i) => (
            <div key={`${row.nombre}-${i}`} className="contents">
              <dt className="font-bold">{sanitize(row.nombre)}</dt>
              <dd className="text-text-secondary">{sanitize(row.valor)}</dd>
            </div>
          ))}
        </dl>
      )}
      {showVariantSummary && p.hasVariants && (p.tallas.length > 0 || p.colores.length > 0) && (
        <div data-testid="detalle-variantes-resumen" className="flex flex-col gap-0.5 text-[13px]">
          {p.tallas.length > 0 && (
            <p><span className="font-bold">Tallas: </span>{p.tallas.join(" · ")}</p>
          )}
          {p.colores.length > 0 && (
            <p><span className="font-bold">Colores: </span>{p.colores.join(" · ")}</p>
          )}
        </div>
      )}
    </div>
  );
}

/** Modal detalle con variantes reales y disponibilidad del SKU elegido. */
export function ProductDetailModal({
  p,
  onClose,
  onAdd,
  consultarDisponibilidad,
  agregando = false,
}: {
  p: CatalogDetail;
  onClose: () => void;
  onAdd: (sel: { sku: string | null; talla: string | null; color: string | null }) => void;
  /** Opcional: en el chat mock aún no hay SKU real que consultar. */
  consultarDisponibilidad?: ConsultarDisponibilidad;
  /** Agregado en curso: el CTA queda deshabilitado y anuncia la espera. */
  agregando?: boolean;
}) {
  const [talla, setTalla] = useState<string | null>(
    p.tallas.length === 1 ? p.tallas[0] : null
  );
  const [color, setColor] = useState<string | null>(
    p.colores.length === 1 ? p.colores[0] : null
  );

  const skuVariante = p.hasVariants ? findVariantSku(p, talla, color) : null;
  const sku = p.hasVariants
    ? skuVariante
    : (p.singleSku ?? null);
  const haySku = sku != null;
  const varianteCompleta = p.hasVariants ? skuVariante != null : true;

  const disponibilidad = useQuery({
    queryKey: ["catalogo", "disponibilidad", sku],
    queryFn: () => consultarDisponibilidad!(sku as string),
    enabled: consultarDisponibilidad != null && haySku,
    retry: false,
  });

  const skuState: AvailabilityState | undefined =
    disponibilidad.data === undefined ? undefined : toAvailabilityState(disponibilidad.data);
  const puedeAgregar = varianteCompleta && haySku && Boolean(p.product_id.trim()) &&
    p.price !== null && !p.missingData?.length && canAddWithAvailability(p.availability) &&
    (!consultarDisponibilidad || (!disponibilidad.isFetching && !disponibilidad.isError &&
      skuState != null && canAddWithAvailability(skuState)));
  const disponibilidadMostrada: AvailabilityState =
    consultarDisponibilidad && haySku && canAddWithAvailability(p.availability) && !p.missingData?.includes("availability")
      ? (disponibilidad.isFetching || disponibilidad.isError ? "SIN_DATO" : skuState ?? "SIN_DATO")
      : p.availability;
  const sinDato = !disponibilidad.isFetching &&
    (disponibilidadMostrada === "SIN_DATO" || p.missingData?.includes("availability") === true);

  return (
    <ModalShell title="Detalle de producto" onClose={onClose}>
      <ProductImage
        src={p.images[0] ?? p.image}
        alt={sanitize(p.name)}
        className="h-56 w-full"
        emojiClassName="text-[64px]"
      />
      <DetalleProducto p={p} showAvailability={false} showVariantSummary={false} showGallery={false} />
      <AvailabilityBadge
        state={disponibilidadMostrada}
        className="w-fit"
      />
      {puedeAgregar && (p.availability === "INDETERMINADO" || skuState === "INDETERMINADO") && (
        <p role="status" className="text-[13px] text-text-secondary">No pudimos confirmar el stock en este momento; lo verificaremos antes del pago</p>
      )}
      {sinDato && (
        <p role="status" className="text-[13px] text-text-secondary">No pudimos consultar la disponibilidad ahora.</p>
      )}
      {p.hasVariants && p.colores.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <p className="text-[14px]">Color: <span className="font-bold">{color ?? "Elige"}</span></p>
          <div className="flex gap-2" role="group" aria-label="Color">
            {p.colores.map((c) => (
              <button key={c} onClick={() => setColor(c)} aria-pressed={color === c}
                aria-label={`Color ${c}`} title={c} style={{ backgroundColor: colorSwatch(c) }}
                className={`w-9 h-9 rounded-full border border-border-default ${color === c ? "ring-2 ring-offset-2 ring-surface-ink" : ""}`} />
            ))}
          </div>
        </div>
      )}
      {p.hasVariants && p.tallas.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <p className="text-[14px] font-bold">Talla: <span className="font-semibold text-text-secondary">{talla ?? "Elige"}</span></p>
          <div className="flex gap-2" role="group" aria-label="Talla">
            {p.tallas.map((t) => (
              <button key={t} onClick={() => setTalla(t)} aria-pressed={talla === t}
                className={`wf-chip px-4 py-2 text-[14px] font-bold ${talla === t ? "bg-surface-ink text-text-inverse border-surface-ink" : "text-text-primary"}`}>
                {t}
              </button>
            ))}
          </div>
        </div>
      )}
      {consultarDisponibilidad && (!haySku || disponibilidad.isFetching) && (
        <p data-testid="sku-disponibilidad" className="text-[13px] text-text-secondary">
          {!haySku
            ? p.hasVariants && (p.tallas.length > 0 || p.colores.length > 0)
              ? "Elige talla y color para verificar la disponibilidad."
              : "No podemos agregar este producto ahora. Vuelve a consultar en un momento."
            : disponibilidad.isFetching
              ? "Verificando disponibilidad…"
              : ""}
        </p>
      )}
      <button onClick={() => { if (puedeAgregar && !agregando) onAdd({ sku, talla, color }); }}
        disabled={!puedeAgregar || agregando}
        aria-busy={agregando}
        className="wf-btn py-3.5 text-sm font-bold tracking-wide bg-action-primary text-surface-ink disabled:opacity-40 disabled:cursor-not-allowed">
        {agregando ? "Agregando…" : "AGREGAR AL CARRITO"}
      </button>
    </ModalShell>
  );
}

export function XClose({ onClose }: { onClose: () => void }) {
  return <button aria-label="Cerrar" onClick={onClose}><XIcon size={20} /></button>;
}
