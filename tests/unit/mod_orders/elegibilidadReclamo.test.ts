// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  ESTADO_PEDIDO_SIN_COMPRA,
  motivoReclamoNoDisponible,
  pedidoAdmiteReclamo,
} from "@/modules/mod-orders/domain/utils/elegibilidadReclamo";

describe("elegibilidad de reclamo (frontend#254)", () => {
  it("admite reclamar cualquier pedido que ya tiene una compra iniciada", () => {
    for (const estado of ["PAGADO", "EN_PREPARACION", "DESPACHADO", "EN_CAMINO", "ENTREGADO", "ANULADO"]) {
      expect(pedidoAdmiteReclamo(estado)).toBe(true);
      expect(motivoReclamoNoDisponible(estado)).toBeNull();
    }
  });

  it("bloquea el reclamo mientras el pedido sigue pendiente de pago, sin importar el casing", () => {
    expect(ESTADO_PEDIDO_SIN_COMPRA).toBe("CREADO");
    expect(pedidoAdmiteReclamo("CREADO")).toBe(false);
    expect(pedidoAdmiteReclamo(" creado ")).toBe(false);
    expect(motivoReclamoNoDisponible("creado")).toBe(
      "Podrás crear un reclamo cuando se confirme el pago del pedido."
    );
  });
});
