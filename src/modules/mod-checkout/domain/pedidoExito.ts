import type { UltimoPedido } from "@/shared/auth/chatStore";

/**
 * Subconjunto de `GET /pedidos/{pedidoId}` (SPEC-17) que necesita `/exito`.
 * `pedidosPort` lo satisface estructuralmente, así que `mod-checkout` no
 * importa `mod-orders` (el DAG lo prohíbe: `mod-orders` depende de este módulo).
 */
export type PedidoDetalleExito = {
  pedidoId: string;
  estado: string;
  estadoEtiqueta?: string;
  total: number;
  moneda?: string;
  items?: Array<{
    sku?: string;
    descripcion?: string;
    nombre?: string;
    cantidad: number;
    precioUnitario?: number;
    precio?: number;
  }>;
  envio?: {
    destinatario?: string;
    distrito?: string;
    direccion?: string;
    costo?: number;
    plazoEstimadoDias?: number;
  } | null;
  pago?: {
    subtotal?: number;
    costoEnvio?: number;
    total?: number;
  } | null;
};

/** Datos que pinta la pantalla posterior al pago, vengan de memoria o del servidor. */
export type PedidoExitoVista = {
  pedidoId: string;
  total: number;
  subtotal: number;
  costoEnvio?: number;
  lineas: { nombre: string; cantidad: number; precio: number }[];
  direccion: string;
  distrito: string;
  nombre: string;
  tarjetaMarca?: string;
  tarjetaLast4?: string;
  correoEnmascarado?: string;
  mensajeConfirmacion?: string;
  /** `PAGADO` cuando Ventas ya confirmó el pedido (SPEC-14 Req. 7). */
  confirmado: boolean;
  plazoEstimadoDias?: number;
};

type UltimoPedidoRuntime = NonNullable<UltimoPedido> & {
  estado?: string;
  nuevoEstado?: string;
  plazoEstimadoDias?: number;
};

/**
 * Resumen en memoria del pago recién confirmado (SPEC-14). Devuelve `null` si
 * no hay un pedido con identificador: la pantalla muestra el estado vacío.
 */
export function vistaDesdeUltimoPedido(ultimo: UltimoPedido): PedidoExitoVista | null {
  if (!ultimo?.orderId) return null;
  const runtime = ultimo as UltimoPedidoRuntime;
  const total = ultimo.total ?? ultimo.subtotal ?? 0;
  return {
    pedidoId: ultimo.orderId,
    total,
    subtotal: ultimo.subtotal ?? total,
    costoEnvio: ultimo.costoEnvio,
    lineas: (ultimo.lineas ?? []).map((linea) => ({
      nombre: linea.nombre,
      cantidad: linea.cantidad,
      precio: linea.precio,
    })),
    direccion: ultimo.direccion ?? "",
    distrito: ultimo.distrito ?? "",
    nombre: ultimo.nombre ?? "",
    tarjetaMarca: ultimo.tarjetaMarca,
    tarjetaLast4: ultimo.tarjetaLast4,
    correoEnmascarado: ultimo.correoEnmascarado,
    mensajeConfirmacion: ultimo.mensajeConfirmacion,
    confirmado: runtime.nuevoEstado === "PAGADO" || runtime.estado === "PAGADO",
    plazoEstimadoDias: runtime.plazoEstimadoDias,
  };
}

/**
 * Reconstruye el resumen con el detalle del pedido cuando `ultimoPedido` ya no
 * está en memoria (recarga, SPEC-14 Req. 7). El detalle no expone tarjeta ni
 * correo: la pantalla omite esos datos en vez de inventarlos.
 */
export function vistaDesdeDetallePedido(detalle: PedidoDetalleExito): PedidoExitoVista {
  const total = detalle.pago?.total ?? detalle.total ?? 0;
  const costoEnvio = detalle.pago?.costoEnvio ?? detalle.envio?.costo;
  return {
    pedidoId: detalle.pedidoId,
    total,
    subtotal: detalle.pago?.subtotal ?? total,
    costoEnvio,
    lineas: (detalle.items ?? []).map((item) => ({
      nombre: item.descripcion ?? item.nombre ?? item.sku ?? "Producto",
      cantidad: item.cantidad,
      precio: item.precioUnitario ?? item.precio ?? 0,
    })),
    direccion: detalle.envio?.direccion ?? "",
    distrito: detalle.envio?.distrito ?? "",
    nombre: detalle.envio?.destinatario ?? "",
    confirmado: detalle.estado === "PAGADO",
    plazoEstimadoDias: detalle.envio?.plazoEstimadoDias,
  };
}
