"use client";

import { OrderSuccessPage } from "@/modules/mod-checkout/public";
import { pedidosPort } from "@/modules/mod-orders/public";

/**
 * Composition root cliente de `/exito`: inyecta el detalle del pedido de
 * `mod-orders` para recuperar la compra al recargar (SPEC-14 Req. 7).
 * `mod-checkout` no puede importar `mod-orders` (el DAG sería cíclico), así que
 * el puerto se pasa como prop desde `app/`, igual que el slot CSAT de `/pedido`.
 */
export function ExitoContent() {
  return <OrderSuccessPage cargarPedido={pedidosPort.obtenerPedido} />;
}
