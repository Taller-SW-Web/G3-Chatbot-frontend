"use client";

import { PlusIcon } from "@/shared/ui/icons";
import {
  canAddCard,
  type CatalogCardItem,
} from "@/modules/mod-catalog/domain/entities/CatalogoUI";
import { PriceTag } from "@/modules/mod-catalog/ui/PriceTag";
import { sanitize } from "@/shared/security/sanitize";
import { AvailabilityBadge } from "@/modules/mod-catalog/ui/AvailabilityBadge";
import { ProductImage } from "@/modules/mod-catalog/ui/ProductImage";

export type { CatalogCardItem };

/** CARRUSEL_PRODUCTOS max 10 + contador y "Ver más"; datos de las herramientas. SPEC-06,09 */
export function CarruselProductos({
  titulo,
  productos,
  variant,
  partial = false,
  total,
  siguiente = null,
  onAdd,
  onDetalle,
  onSiguiente,
}: {
  titulo?: string;
  variant?: "recomendacion" | "cross_sell" | "ofertas";
  partial?: boolean;
  productos: CatalogCardItem[];
  /** Total reportado por el backend; el frontend no lo calcula. */
  total?: number;
  /** Payload exacto de BUSCAR_PAGINA; `null` si no hay más páginas. */
  siguiente?: Record<string, unknown> | null;
  onAdd: (p: CatalogCardItem) => void;
  onDetalle: (p: CatalogCardItem) => void;
  onSiguiente?: (payload: Record<string, unknown>) => void;
}) {
  const crossSell = variant === "cross_sell";
  // Hasta 10 tarjetas por carrusel (SPEC-06 Req. 4); sin expansión local que oculte resultados.
  const visibles = crossSell ? productos.slice(0, 3) : variant === "recomendacion" ? productos.slice(0, 5) : productos.slice(0, 10);
  const mostrarContador = typeof total === "number" && Number.isInteger(total) && total >= visibles.length;
  const paginaSiguiente = siguiente?.pagina;
  const verMas = siguiente !== null && typeof paginaSiguiente === "number" && Number.isInteger(paginaSiguiente) && paginaSiguiente >= 2 && onSiguiente !== undefined;
  const contenido = (
    <>
      {partial && <p role="status" className="px-1 text-[13px] text-text-secondary">Mostramos parte de los resultados. No pudimos consultar todos los datos ahora.</p>}
      {productos.length === 0 && !partial && <p role="status" className="text-[13px] text-text-secondary">No hay productos para mostrar.</p>}
      <div role="group" aria-label={titulo || (crossSell ? "¿Te interesa complementarlo?" : "Productos")} className={crossSell ? "grid grid-cols-[repeat(auto-fill,minmax(8.5rem,10rem))] gap-2" : "grid grid-cols-2 gap-2"}>
        {visibles.map((p) => (
          <div key={p.product_id} className="relative min-w-0 rounded-md p-1.5 bg-white border border-border-default">
            {/* Una sola parada de tabulación para el detalle: imagen + textos. */}
            <button aria-label={`Ver detalle de ${sanitize(p.name)}`} onClick={() => onDetalle(p)} className="w-full text-left flex flex-col gap-1">
              <ProductImage
                src={p.image}
                alt={sanitize(p.name)}
                className="h-24 w-full"
                emojiClassName="text-[28px]"
              />
              {p.brand && <span className="text-[12px] text-text-secondary">{sanitize(p.brand)}</span>}
              <span className="block font-heading text-[15px] uppercase leading-tight text-text-primary">{sanitize(p.name)}</span>
              <span className="block text-[13px] font-semibold text-text-secondary"><PriceTag {...p} /></span>
            </button>
            {p.recommendationReason && <p className="mt-1 text-[12px] text-text-secondary break-words">{sanitize(p.recommendationReason)}</p>}
            <div className="flex items-center justify-between mt-1">
              <AvailabilityBadge state={p.availability} className="text-[11px] font-semibold" />
              <button aria-label={`Agregar ${sanitize(p.name)}`} onClick={() => onAdd(p)}
                disabled={!canAddCard(p)}
                className="w-8 h-8 shrink-0 wf-btn flex items-center justify-center bg-action-primary text-surface-ink disabled:opacity-40 disabled:cursor-not-allowed"><PlusIcon size={16} /></button>
            </div>
          </div>
        ))}
      </div>
      {(mostrarContador || verMas) && (
        <div className="flex items-center justify-between gap-2 px-1">
          {mostrarContador
            ? <p role="status" className="text-[12px] text-text-secondary">Mostrando {visibles.length} de {total}</p>
            : <span />}
          {verMas && (
            <button
              type="button"
              onClick={() => onSiguiente(siguiente)}
              className="min-h-11 shrink-0 wf-chip px-3 py-1.5 text-[12px] font-semibold text-text-primary hover:border-accent-signal"
            >
              Ver más
            </button>
          )}
        </div>
      )}
    </>
  );
  const marco = "self-start w-full rounded-md bg-white border border-border-default p-2 wf-card";
  const marcoContenido = "flex flex-col gap-2";
  if (crossSell && visibles.length > 0) {
    // Complementos plegables y cerrados por defecto (#299): no tapan la
    // confirmación del carrito. <details> abre y cierra con Enter/Espacio.
    const cantidad = visibles.length === 1 ? "1 producto" : `${visibles.length} productos`;
    return (
      <details data-testid="complementos" className={`${marco} group`}>
        <summary className="min-h-11 px-1 flex items-center justify-between gap-2 cursor-pointer list-none text-[14px] font-semibold text-text-primary [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 break-words">{sanitize(titulo || "¿Te interesa complementarlo?")}</span>
          <span className="shrink-0 flex items-center gap-1 text-[12px] font-normal text-text-secondary">
            {cantidad}
            <span aria-hidden="true" className="inline-block transition-transform group-open:rotate-180">▾</span>
          </span>
        </summary>
        {/* <details> stays block: flex on <details> is not supported on older iOS Safari. */}
        <div className={marcoContenido}>{contenido}</div>
      </details>
    );
  }
  return (
    <div className={`${marco} ${marcoContenido}`}>
      {titulo && <p className="px-1 text-[14px] font-semibold text-text-primary">{sanitize(titulo)}</p>}
      {contenido}
    </div>
  );
}
