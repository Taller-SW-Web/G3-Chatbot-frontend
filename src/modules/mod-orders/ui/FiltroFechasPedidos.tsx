"use client";

/**
 * Filtro por fecha de creación de las pestañas de pedidos (RN-SGT-15, SPEC-17 Req. 1).
 *
 * Usa `<input type="date">` nativo para que el móvil abra el selector del sistema y
 * el valor viaje como `YYYY-MM-DD` sin transformaciones ni conversiones de zona
 * horaria. El error de rango invertido se muestra a nivel de formulario y queda
 * asociado a ambos campos con `aria-describedby`.
 */
export function FiltroFechasPedidos({
  desde,
  hasta,
  error,
  onCambiarDesde,
  onCambiarHasta,
  onAplicar,
  onLimpiar,
}: {
  desde: string;
  hasta: string;
  /** Mensaje de validación del rango; `null` cuando el filtro es válido. */
  error: string | null;
  onCambiarDesde: (valor: string) => void;
  onCambiarHasta: (valor: string) => void;
  onAplicar: () => void;
  onLimpiar: () => void;
}) {
  const errorId = "pedidos-filtro-fechas-error";

  return (
    <fieldset className="rounded-md bg-white border border-border-default p-3 flex flex-col gap-2">
      <legend className="px-1 text-[11px] font-bold uppercase tracking-wide text-text-secondary">
        Filtrar por fecha de creación
      </legend>
      <div className="grid grid-cols-2 gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <label htmlFor="pedidos-filtro-desde" className="text-[12px] font-semibold">
            Desde
          </label>
          <input
            id="pedidos-filtro-desde"
            type="date"
            value={desde}
            onChange={(evento) => onCambiarDesde(evento.target.value)}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            className="wf-input min-w-0 px-2 py-2.5 text-sm outline-none"
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <label htmlFor="pedidos-filtro-hasta" className="text-[12px] font-semibold">
            Hasta
          </label>
          <input
            id="pedidos-filtro-hasta"
            type="date"
            value={hasta}
            onChange={(evento) => onCambiarHasta(evento.target.value)}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            className="wf-input min-w-0 px-2 py-2.5 text-sm outline-none"
          />
        </div>
      </div>
      {error && (
        <p id={errorId} role="alert" className="text-[12px] text-error-default">
          {error}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onAplicar}
          className="wf-btn py-2.5 text-[11px] font-bold bg-action-primary text-surface-ink"
        >
          APLICAR
        </button>
        <button
          type="button"
          onClick={onLimpiar}
          className="wf-btn py-2.5 text-[11px] font-bold bg-white border border-border-default text-text-primary"
        >
          LIMPIAR
        </button>
      </div>
    </fieldset>
  );
}
