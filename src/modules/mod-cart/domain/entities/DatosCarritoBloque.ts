/**
 * Datos del bloque CARRITO que envía el backend (SPEC-11).
 * Viven en mod-cart para que el bloque de carrito no dependa de mod-chat;
 * mod-chat los reexporta desde `domain/entities/Bloque`.
 */
export type LineaCarritoBloque = {
  item_id: string;
  sku?: string;
  nombre: string;
  variante?: string | null;
  cantidad: number;
  precio: number;
  /** Precio de lista; el backend lo manda con la oferta (backend #353). */
  precio_regular?: number | null;
  /** Precio efectivo de la línea; si falta, se pinta `precio`. */
  precio_final?: number | null;
  /** Ahorro porcentual ya calculado por el backend (sin reglas en el front). */
  ahorro_pct?: number | null;
  /** Fin de vigencia de la oferta (ISO 8601 con zona horaria). */
  oferta_hasta?: string | null;
  disponible: boolean;
  imagen?: string | null;
  nota?: string | null;
};

export type DatosCarritoBloque = {
  lineas: LineaCarritoBloque[];
  subtotal: number;
  descuentos?: { nombre: string; monto: number; tipo?: "PROMOCION" | "CUPON" }[];
  costoEnvio?: number | null;
  envio?: string | null;
  total?: number;
  avisos?: string[];
  promociones_ok?: boolean;
};
