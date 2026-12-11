import { describe, expect, it } from "vitest";
import {
  vistaDesdeDetallePedido,
  vistaDesdeUltimoPedido,
  type PedidoDetalleExito,
} from "@/modules/mod-checkout/domain/pedidoExito";
import type { UltimoPedido } from "@/shared/auth/chatStore";

describe("Resumen de /exito (SPEC-14 Req. 7)", () => {
  it("reconstruye el detalle del servidor con el desglose de pago", () => {
    const detalle: PedidoDetalleExito = {
      pedidoId: "PED-1",
      estado: "PAGADO",
      total: 189.5,
      items: [
        {
          sku: "SKU-1",
          descripcion: "Casaca Cortaviento",
          cantidad: 2,
          precioUnitario: 87.5,
        },
      ],
      envio: {
        destinatario: "Rosa Flores",
        direccion: "Av. Larco 1234",
        distrito: "Miraflores",
        costo: 14.5,
        plazoEstimadoDias: 2,
      },
      pago: { subtotal: 175, costoEnvio: 14.5, total: 189.5 },
    };

    expect(vistaDesdeDetallePedido(detalle)).toMatchObject({
      pedidoId: "PED-1",
      total: 189.5,
      subtotal: 175,
      costoEnvio: 14.5,
      direccion: "Av. Larco 1234",
      distrito: "Miraflores",
      nombre: "Rosa Flores",
      confirmado: true,
      plazoEstimadoDias: 2,
      lineas: [{ nombre: "Casaca Cortaviento", cantidad: 2, precio: 87.5 }],
    });
  });

  it("no inventa montos si el detalle no trae desglose de pago", () => {
    const vista = vistaDesdeDetallePedido({
      pedidoId: "PED-2",
      estado: "PAGO_EN_PROCESO",
      total: 50,
      items: [{ sku: "SKU-2", cantidad: 1 }],
    });

    expect(vista.total).toBe(50);
    expect(vista.subtotal).toBe(50);
    expect(vista.costoEnvio).toBeUndefined();
    expect(vista.confirmado).toBe(false);
    expect(vista.lineas).toEqual([{ nombre: "SKU-2", cantidad: 1, precio: 0 }]);
  });

  it("usa el resumen en memoria y detecta la confirmación de Ventas", () => {
    const ultimo = {
      orderId: "PED-3",
      total: 120,
      subtotal: 120,
      costoEnvio: 0,
      lineas: [{ nombre: "P1", cantidad: 1, precio: 120 }],
      direccion: "Calle 1",
      distrito: "Lince",
      nombre: "Ana",
      tarjetaLast4: "4242",
      nuevoEstado: "PAGADO",
    } as unknown as UltimoPedido;

    expect(vistaDesdeUltimoPedido(ultimo)).toMatchObject({
      pedidoId: "PED-3",
      total: 120,
      confirmado: true,
      tarjetaLast4: "4242",
    });
    expect(vistaDesdeUltimoPedido(null)).toBeNull();
  });
});
