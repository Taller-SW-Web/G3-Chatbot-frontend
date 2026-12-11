/**
 * Elegibilidad para iniciar un reclamo desde el detalle del pedido (frontend#254).
 *
 * RN-RCL-01: todo reclamo se asocia a un pedido del cliente. Un pedido `CREADO`
 * todavía no tiene una compra pagada que reclamar; el resto de estados puede
 * reclamarse (demora, cobro indebido, atención) y Ventas valida el caso al
 * registrar (SPEC-19 Req. 4, escenario "Pedido no válido para reclamar").
 *
 * Fuente única de la regla para `mod-orders`; se publica en `public.ts` para que
 * otros módulos la reutilicen sin duplicar el estado.
 */
export const ESTADO_PEDIDO_SIN_COMPRA = "CREADO";

export function pedidoAdmiteReclamo(estado: string | null | undefined): boolean {
  return (estado ?? "").trim().toUpperCase() !== ESTADO_PEDIDO_SIN_COMPRA;
}

/** Motivo visible cuando el pedido todavía no admite un reclamo. */
export function motivoReclamoNoDisponible(estado: string | null | undefined): string | null {
  return pedidoAdmiteReclamo(estado)
    ? null
    : "Podrás crear un reclamo cuando se confirme el pago del pedido.";
}
