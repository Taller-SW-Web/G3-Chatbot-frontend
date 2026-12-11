import { describe, expect, it } from "vitest";
import { sortTallas } from "@/modules/mod-catalog/domain/utils/sortTallas";
import { mapProductDetail } from "@/modules/mod-catalog/domain/entities/CatalogoUI";

describe("sortTallas (issue #243)", () => {
  it("ordena tallas numéricas por valor, no lexicográficamente", () => {
    expect(sortTallas(["42", "40", "38"])).toEqual(["38", "40", "42"]);
    expect(sortTallas(["10", "8", "9"])).toEqual(["8", "9", "10"]);
  });

  it("ordena rangos EU por límite inferior y acepta el rango sin prefijo", () => {
    expect(sortTallas(["EU 37-39", "EU 34-36"])).toEqual(["EU 34-36", "EU 37-39"]);
    expect(sortTallas(["37-39", "34-36"])).toEqual(["34-36", "37-39"]);
    expect(sortTallas(["EU 40-42", "34-36", "EU 37-39"])).toEqual([
      "34-36",
      "EU 37-39",
      "EU 40-42",
    ]);
    expect(sortTallas(["34-38", "34-36"])).toEqual(["34-36", "34-38"]);
  });

  it("ordena letras en la secuencia XS, S, M, L, XL, XXL", () => {
    expect(sortTallas(["M", "XS", "XXL", "S", "L", "XL"])).toEqual([
      "XS",
      "S",
      "M",
      "L",
      "XL",
      "XXL",
    ]);
    expect(sortTallas(["xl", "Xs", "s"])).toEqual(["Xs", "s", "xl"]);
  });

  it("deja las tallas desconocidas al final sin alterar su orden", () => {
    const entrada = ["Única", "M", "42", "Desconocida", "EU 37-39", "38", "XS", "34-36"];
    expect(sortTallas(entrada)).toEqual([
      "34-36",
      "EU 37-39",
      "38",
      "42",
      "XS",
      "M",
      "Única",
      "Desconocida",
    ]);
  });

  it("devuelve una copia y conserva la estabilidad entre claves iguales", () => {
    const entrada = ["42", "38", "40"];
    const salida = sortTallas(entrada);
    expect(entrada).toEqual(["42", "38", "40"]);
    expect(salida).not.toBe(entrada);
    expect(sortTallas(["EU 34-36", "34-36"])).toEqual(["EU 34-36", "34-36"]);
  });

  it("mapProductDetail aplica el orden al detalle que comparten Home y chat", () => {
    const detalle = mapProductDetail({
      product_id: "duramo-sl",
      has_variants: true,
      variants: [
        { sku: "D-42", talla: "42", color: "Negro" },
        { sku: "D-40", talla: "40", color: "Negro" },
        { sku: "D-38", talla: "38", color: "Negro" },
      ],
    });
    expect(detalle.tallas).toEqual(["38", "40", "42"]);
    expect(detalle.colores).toEqual(["Negro"]);
  });
});
