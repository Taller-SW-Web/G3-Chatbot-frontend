"use client";

import { useId } from "react";
import { CartDiscounts } from "@/modules/mod-cart/ui/CartDiscounts";
import { PriceTag, ProductImage } from "@/modules/mod-catalog/public";
import { parseAmount } from "@/modules/mod-catalog/public";
import { sanitize } from "@/shared/security/sanitize";
import type { DatosCarritoBloque } from "@/modules/mod-cart/domain/entities/DatosCarritoBloque";
import { desglosePrecioLinea } from "@/modules/mod-cart/domain/utils/precioLinea";

/** CARRITO resumido + Ver carrito/Pagar. SPEC-11.
 * Pinta solo el bloque del servidor: precios y stock vienen del backend,
 * nunca del store local (el store solo guarda count/subtotal para el badge).
 */
export function BloqueCarrito({
  datos,
  onVerCarrito,
  onPagar,
}: {
  datos: DatosCarritoBloque;
  onVerCarrito: () => void;
  onPagar: () => void;
}) {
  const motivoId = useId();
  const lineas = datos.lineas ?? [];
  const lineasDisponibles = lineas.filter((l) => l.disponible);
  const tieneLineasDisponibles = lineasDisponibles.length > 0;
  const promocionesOk = datos.promociones_ok !== false;

  // SPEC-11 / SPEC-14: El checkout solo se bloquea si el carrito queda sin ninguna línea disponible
  const puedePagar = Boolean(
    lineas.length > 0 &&
      promocionesOk &&
      tieneLineasDisponibles
  );

  let motivoBloqueo = "";
  if (lineas.length === 0) {
    motivoBloqueo = "Tu carrito está vacío.";
  } else if (!promocionesOk) {
    motivoBloqueo = "No pudimos calcular promociones en este momento.";
  } else if (!tieneLineasDisponibles) {
    const todosAgotados = lineas.every((l) => l.nota?.toLowerCase().includes("agotad"));
    motivoBloqueo = todosAgotados
      ? "Los productos de tu carrito están agotados."
      : "Los productos de tu carrito ya no están disponibles.";
  }

  const total = datos.total ?? datos.subtotal;
  return (
    <div
      data-testid="bloque-carrito"
      className="rounded-md bg-white border border-border-default p-3 flex flex-col gap-2 wf-card"
    >
      <p className="font-heading text-[15px] uppercase">
        Carrito ({lineas.length})
      </p>
      {lineas.slice(0, 3).map((l) => {
        // Igual que /carrito: precio final por línea y regular tachado solo si hay oferta vigente.
        const { precioFinal, precioRegular, ahorroPct, esOferta } = desglosePrecioLinea(l);
        const totalLinea = precioFinal === null ? null : precioFinal * l.cantidad;
        const regularLinea = precioRegular === null ? null : precioRegular * l.cantidad;
        return (
          // Miniatura, nombre completo, variante y cantidad, como en /carrito (#297).
          <div key={l.item_id} data-testid="linea-carrito-chat" className="flex gap-2 text-[13px]">
            <ProductImage src={l.imagen} alt={l.nombre} className="h-12 w-12 shrink-0" emojiClassName="text-[20px]" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold leading-tight break-words line-clamp-2">{sanitize(l.nombre)}</p>
              <p className="text-[12px] text-text-secondary">
                {l.variante ? `${sanitize(l.variante)} · ` : ""}Cantidad: {l.cantidad}
                {!l.disponible && (
                  <span data-testid="linea-no-disponible" className="ml-1 text-error-default">
                    — {l.nota?.toLowerCase().includes("agotad") ? "Agotado" : "Ya no disponible"}
                  </span>
                )}
              </p>
              <PriceTag
                price={totalLinea}
                regularPrice={esOferta ? regularLinea : undefined}
                offerPrice={esOferta ? totalLinea : undefined}
                savingsPct={esOferta ? ahorroPct ?? undefined : undefined}
                offerValidUntil={esOferta ? l.oferta_hasta ?? undefined : undefined}
              />
            </div>
          </div>
        );
      })}
      <div className="flex justify-between gap-2 text-[13px]">
        <span className="text-text-secondary">Subtotal</span>
        <PriceTag price={parseAmount(datos.subtotal)} />
      </div>
      <CartDiscounts value={datos.descuentos} />
      {(datos.avisos ?? []).map((aviso, i) => (
        <p key={i} role="status" className="text-[12px] text-text-secondary">
          {sanitize(aviso)}
        </p>
      ))}
      <div className="flex justify-between text-[14px] border-t border-dashed border-border-default pt-2">
        <span className="text-text-secondary">Total</span>
        <span className="font-heading text-[18px]"><PriceTag price={parseAmount(total)} /></span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={onVerCarrito}
          data-testid="btn-ver-carrito"
          className="wf-btn py-2.5 text-[11px] font-bold bg-white border border-border-default"
        >
          VER CARRITO
        </button>
        <button
          onClick={puedePagar ? onPagar : undefined}
          disabled={!puedePagar}
          aria-describedby={!puedePagar && motivoBloqueo ? motivoId : undefined}
          data-testid="btn-pagar"
          className="wf-btn py-2.5 text-[11px] font-bold bg-action-primary text-surface-ink disabled:opacity-50 disabled:cursor-not-allowed"
        >
          IR A PAGAR
        </button>
      </div>
      {!puedePagar && motivoBloqueo && (
        <p id={motivoId} role="status" className="text-[11px] text-text-secondary">
          {motivoBloqueo}
        </p>
      )}
    </div>
  );
}
