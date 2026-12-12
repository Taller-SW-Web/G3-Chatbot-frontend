import { formatPromotionDayMonth, type PromotionSummary } from "@/modules/mod-catalog/domain/entities/PromocionesUI";
import { sanitize } from "@/shared/security/sanitize";

function vigencia(promo: PromotionSummary): string {
  const from = formatPromotionDayMonth(promo.valid_from);
  return promo.valid_until ? `Vigente del ${from} al ${formatPromotionDayMonth(promo.valid_until)}` : `Vigente desde el ${from} · Sin fecha de fin informada`;
}

/** Only public summaries from G3; never provider benefits or coupon data. */
export function ListaPromociones({ promos, unavailable = false }: { promos: PromotionSummary[] | null; unavailable?: boolean }) {
  const count = !unavailable && promos && promos.length > 0 ? promos.length : null;
  return (
    <section aria-label="Promociones" data-testid="lista-promociones" className="rounded-md border border-border-default bg-white text-text-primary overflow-hidden">
      <header className="flex items-center justify-between gap-2 border-b border-border-default bg-surface-cloud px-3 py-2.5">
        <h3 className="flex items-center gap-2 font-heading text-[15px] uppercase leading-none">
          <span aria-hidden="true" className="h-3.5 w-1 rounded-full bg-accent-volt" />
          Promociones
        </h3>
        {count !== null && <span className="rounded-full bg-accent-volt-soft px-2 py-0.5 text-[12px] font-semibold text-accent-volt-ink">{count === 1 ? "1 vigente" : `${count} vigentes`}</span>}
      </header>
      {unavailable ? <p role="status" className="px-3 py-3 text-[13px] text-text-secondary">No pudimos consultar las promociones ahora. Vuelve a intentar en un momento.</p> : promos === null ? <p role="status" className="px-3 py-3 text-[13px] text-text-secondary">No pudimos mostrar las promociones. Vuelve a consultar las ofertas.</p> : promos.length === 0 ? <p className="px-3 py-3 text-[13px] text-text-secondary">No hay promociones vigentes ahora mismo.</p> : (
        <ul className="divide-y divide-border-default">
          {promos.map((promo) => (
            <li key={promo.promotion_id} className="flex flex-col gap-0.5 px-3 py-2.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
              <span className="min-w-0 break-words text-[14px] font-semibold leading-snug">{sanitize(promo.name)}</span>
              <span className="shrink-0 text-[12px] tabular-nums text-text-secondary">{vigencia(promo)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
