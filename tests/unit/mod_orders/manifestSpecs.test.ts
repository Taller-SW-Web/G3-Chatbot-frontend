import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

type ModuloManifiesto = { id: string; specs: string[] };

const manifiesto = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), "modules.manifest.json"), "utf8")
) as { modules: ModuloManifiesto[] };
const porId = new Map(manifiesto.modules.map((modulo) => [modulo.id, modulo]));

function leer(relativo: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relativo), "utf8");
}

/**
 * Trazabilidad de `retroalimentacion-cliente` en `mod-orders` (issue #215):
 * el módulo renderiza el slot CSAT, así que la capacidad debe estar declarada
 * sin quitarle a `mod-postventa` la propiedad canónica.
 */
describe("manifiesto de mod-orders (retroalimentacion-cliente)", () => {
  it("declara la capacidad porque el detalle renderiza el slot CSAT", () => {
    expect(porId.get("mod-orders")?.specs).toContain("retroalimentacion-cliente");
    expect(leer("src/modules/mod-orders/ui/OrderDetailPage.tsx")).toContain("csatSlot");
    expect(leer("src/app/pedido/PedidoContent.tsx")).toContain("csatSlot={");
  });

  it("mantiene a mod-postventa como dueño canónico del CSAT", () => {
    expect(porId.get("mod-postventa")?.specs).toContain("retroalimentacion-cliente");
  });
});
