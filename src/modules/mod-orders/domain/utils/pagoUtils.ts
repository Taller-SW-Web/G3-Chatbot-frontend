/**
 * Desglose de pago del pedido (SPEC-17; RN-CAR-12).
 *
 * G5 publica el pago dentro de `PedidoDetalle.pago`, pero su read model todavía
 * solo garantiza `total`, `moneda`, `metodoPago` y `estado`: `subtotal`,
 * `descuentoCupon` y `costoEnvio` llegan cuando Ventas los publique. G5 puede
 * serializar `Decimal` como string, así que aquí se acepta número o string
 * numérico, se descarta lo inválido y nunca se inventa un 0.
 */

export type ResumenPago = {
  subtotal?: number;
  descuento?: number;
  costoEnvio?: number;
  total?: number;
};

/** Decimal serializado por el backend (`"129.90"`), sin signo, espacios ni exponente. */
const DECIMAL = /^\d+(?:\.\d+)?$/;

/** Monto válido del backend; `undefined` si falta o no es un decimal no negativo. */
export function montoDePago(value: unknown): number | undefined {
  if (typeof value === "number") {
    return Number.isFinite(value) && value >= 0 ? value : undefined;
  }
  if (typeof value !== "string") return undefined;
  const texto = value.trim();
  if (!DECIMAL.test(texto)) return undefined;
  const numero = Number(texto);
  return Number.isFinite(numero) ? numero : undefined;
}

/**
 * Campos del desglose que la UI puede pintar. Devuelve `undefined` cuando solo
 * hay `total` (o nada): el total ya está en la cabecera y repetirlo no explica
 * el cobro. Descuento y envío solo se muestran cuando son mayores que cero.
 */
export function resolverResumenPago(pago: unknown): ResumenPago | undefined {
  if (typeof pago !== "object" || pago === null) return undefined;
  const raw = pago as Record<string, unknown>;
  const subtotal = montoDePago(raw.subtotal);
  const descuento = montoDePago(raw.descuentoCupon);
  const costoEnvio = montoDePago(raw.costoEnvio);
  const total = montoDePago(raw.total);

  const descuentoVisible = descuento !== undefined && descuento > 0 ? descuento : undefined;
  const envioVisible = costoEnvio !== undefined && costoEnvio > 0 ? costoEnvio : undefined;
  const tieneDesglose =
    subtotal !== undefined || descuentoVisible !== undefined || envioVisible !== undefined;
  if (!tieneDesglose) return undefined;

  const resumen: ResumenPago = {};
  if (subtotal !== undefined) resumen.subtotal = subtotal;
  if (descuentoVisible !== undefined) resumen.descuento = descuentoVisible;
  if (envioVisible !== undefined) resumen.costoEnvio = envioVisible;
  if (total !== undefined) resumen.total = total;
  return resumen;
}
