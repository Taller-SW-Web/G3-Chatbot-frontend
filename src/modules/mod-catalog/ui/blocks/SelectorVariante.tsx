"use client";

/** SELECTOR_VARIANTE / chips atributo faltante. SPEC-09 */
export function SelectorVariante({
  atributo,
  opciones,
  valor,
  onChange,
  agotadas = [],
}: {
  atributo: string;
  opciones: string[];
  valor: string;
  onChange: (v: string) => void;
  /** Opciones sin stock: se muestran deshabilitadas y no se pueden elegir. */
  agotadas?: string[];
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-[14px] font-bold">{atributo}: <span className="font-semibold text-text-secondary">{valor}</span></p>
      <div className="flex flex-wrap gap-2" role="group" aria-label={atributo}>
        {opciones.map((o) => {
          const agotada = agotadas.includes(o);
          return (
            <button key={o} onClick={() => !agotada && onChange(o)} aria-pressed={valor === o}
              disabled={agotada} aria-disabled={agotada || undefined}
              aria-label={agotada ? `${o}, Agotado` : undefined} title={agotada ? "Agotado" : undefined}
              className={`wf-chip px-4 py-2 text-[14px] font-bold ${agotada
                ? "cursor-not-allowed text-text-secondary line-through opacity-50"
                : valor === o ? "bg-surface-ink text-text-inverse border-surface-ink" : "text-text-primary"}`}>
              {o}
            </button>
          );
        })}
      </div>
    </div>
  );
}
