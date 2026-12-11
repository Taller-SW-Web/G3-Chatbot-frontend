/**
 * Pestañas del historial de pedidos y su representación en la URL.
 *
 * Las pestañas viven en `/pedidos/<tab>` para que "Volver" desde el detalle
 * regrese a la misma pestaña sin depender del estado local del componente
 * (frontend#252). El detalle recibe `?volver=/pedidos/<tab>` desde el
 * historial y solo acepta rutas de esta lista: nunca se navega a un destino
 * externo con un parámetro manipulado.
 */
export const TABS_HISTORIAL = ["proceso", "entregados", "reembolso", "reclamos"] as const;

export type TabHistorial = (typeof TABS_HISTORIAL)[number];

const BASE_HISTORIAL = "/pedidos";

/** Ruta canónica de una pestaña; por defecto la primera. */
export function rutaHistorial(tab: TabHistorial = "proceso"): string {
  return `${BASE_HISTORIAL}/${tab}`;
}

/** Pestaña por defecto cuando la URL no trae una válida. */
export const RUTA_HISTORIAL_INICIAL = rutaHistorial("proceso");

export function esTabHistorial(valor: string | null | undefined): valor is TabHistorial {
  return typeof valor === "string" && (TABS_HISTORIAL as readonly string[]).includes(valor);
}

/** Pestaña válida de la ruta o `null` para que el llamador decida el fallback. */
export function tabHistorialDeRuta(valor: string | null | undefined): TabHistorial | null {
  return esTabHistorial(valor) ? valor : null;
}

/**
 * Solo se acepta exactamente `/pedidos/<tab>`; descarta rutas externas,
 * variantes con query y pestañas desconocidas.
 */
export function rutaHistorialPermitida(valor: string | null | undefined): string | null {
  if (!valor) return null;
  const prefijo = `${BASE_HISTORIAL}/`;
  if (!valor.startsWith(prefijo)) return null;
  const tab = valor.slice(prefijo.length);
  return esTabHistorial(tab) ? valor : null;
}

/**
 * Destino del enlace "Volver a mis pedidos" del detalle:
 * `?volver=` si es una pestaña del historial; si no, `?tab=`; si no, la
 * pestaña por defecto. Nunca devuelve una ruta externa.
 */
export function destinoVolverPedido(params: { get(name: string): string | null }): string {
  const volver = rutaHistorialPermitida(params.get("volver"));
  if (volver) return volver;
  return rutaHistorial(tabHistorialDeRuta(params.get("tab")) ?? "proceso");
}
