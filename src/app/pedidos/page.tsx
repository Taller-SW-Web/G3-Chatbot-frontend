import { redirect } from "next/navigation";
import { RUTA_HISTORIAL_INICIAL } from "@/modules/mod-orders/public";

/** `/pedidos`: canonicaliza a la pestaña por defecto para que "Volver" tenga una ruta estable (#252). */
export default function PedidosRoute() {
  redirect(RUTA_HISTORIAL_INICIAL);
}
