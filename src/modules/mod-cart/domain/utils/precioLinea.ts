import { parseAmount } from "@/modules/mod-catalog/public";

/** Campos de precio de una línea del carrito. Los de oferta son opcionales (backend #353). */
export type PrecioLineaCruda = {
  precio?: unknown;
  precio_final?: unknown;
  precio_regular?: unknown;
  ahorro_pct?: unknown;
};

export type DesglosePrecioLinea = {
  /** Precio efectivo: la oferta vigente o, sin campos nuevos, `precio`. */
  precioFinal: number | null;
  /** Precio de lista; solo se pinta tachado cuando es mayor que `precioFinal`. */
  precioRegular: number | null;
  /** Ahorro que ya calculó el backend; el front no deriva porcentajes. */
  ahorroPct: number | null;
  /** Hay oferta cuando llegan ambos precios y el final es menor que el regular. */
  esOferta: boolean;
};

/**
 * Desglose de precio de una línea de carrito (#271, backend #353).
 * Sin `precio_final`/`precio_regular` se conserva `precio`: no se inventan importes.
 */
export function desglosePrecioLinea(linea: PrecioLineaCruda): DesglosePrecioLinea {
  const precioFinal = parseAmount(linea.precio_final) ?? parseAmount(linea.precio);
  const precioRegular = parseAmount(linea.precio_regular);
  return {
    precioFinal,
    precioRegular,
    ahorroPct: parseAmount(linea.ahorro_pct),
    esOferta: precioFinal !== null && precioRegular !== null && precioFinal < precioRegular,
  };
}
