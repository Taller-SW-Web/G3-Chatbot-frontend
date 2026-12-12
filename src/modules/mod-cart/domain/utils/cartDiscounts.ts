import { parseAmount } from "@/modules/mod-catalog/public";

export type ParsedDiscounts = {
  items: { name: string; amount: number; tipo?: "PROMOCION" | "CUPON" }[];
  unavailable: boolean;
};

/** Untrusted G3 data: preserve valid rows and distinguish invalid from empty. */
export function parseCartDiscounts(value: unknown): ParsedDiscounts {
  // Older chat messages may omit this optional field.
  if (value === undefined) return { items: [], unavailable: false };
  if (!Array.isArray(value)) return { items: [], unavailable: true };
  const result: ParsedDiscounts = { items: [], unavailable: false };
  for (const row of value) {
    if (row === null || typeof row !== "object" || Array.isArray(row)) {
      result.unavailable = true;
      continue;
    }
    const amount = parseAmount(row.monto);
    if (amount === null) {
      result.unavailable = true;
      continue;
    }
    const name = typeof row.nombre === "string" ? row.nombre.trim() : "";
    const tipo = row.tipo === "CUPON" || row.tipo === "PROMOCION" ? row.tipo : undefined;
    result.items.push({ name: name || "Descuento", amount, ...(tipo ? { tipo } : {}) });
  }
  return result;
}

const PREFIJO_CUPON = "Cupón ";

/** Un descuento es el del cupón por `tipo`; sin `tipo` (payload antiguo) por el prefijo "Cupón ". */
export function esDescuentoCupon(d: { name: string; tipo?: string }): boolean {
  if (d.tipo) return d.tipo === "CUPON";
  return d.name.startsWith(PREFIJO_CUPON);
}

/** Descuento del cupón aplicado (solo su monto), o undefined si no hay. */
export function buscarDescuentoCupon(value: unknown) {
  return parseCartDiscounts(value).items.find(esDescuentoCupon);
}

/** Código del cupón a partir de "Cupón <CODE>" (sin repetir la palabra "Cupón"). */
export function codigoDeCupon(name: string): string {
  return name.startsWith(PREFIJO_CUPON) ? name.slice(PREFIJO_CUPON.length).trim() : name;
}
