import { describe, expect, it } from "vitest";
import {
  DISTRITOS,
  DISTRITOS_UBIGEO,
  resolverUbicacion,
} from "@/modules/mod-checkout/domain/ubicaciones";

describe("Ubigeo de entrega del checkout (RN-CHK-03)", () => {
  it("lista los 43 distritos de Lima y los 7 del Callao desde una fuente única", () => {
    expect(DISTRITOS_UBIGEO).toHaveLength(50);

    const lima = DISTRITOS_UBIGEO.filter((u) => u.departamento === "Lima");
    const callao = DISTRITOS_UBIGEO.filter((u) => u.departamento === "Callao");
    expect(lima).toHaveLength(43);
    expect(callao).toHaveLength(7);
    expect(lima.every((u) => u.provincia === "Lima")).toBe(true);
    expect(callao.every((u) => u.provincia === "Callao")).toBe(true);

    // Barranco, Comas y Ventanilla estaban fuera de la lista fija de 10.
    expect(DISTRITOS).toContain("Barranco");
    expect(DISTRITOS).toContain("Comas");
    expect(DISTRITOS).toContain("Ventanilla");
    expect(DISTRITOS).toContain("Mi Perú");
  });

  it("no repite códigos UBIGEO ni distritos", () => {
    expect(new Set(DISTRITOS_UBIGEO.map((u) => u.codigo)).size).toBe(50);
    expect(new Set(DISTRITOS_UBIGEO.map((u) => u.distrito)).size).toBe(50);
    expect(new Set(DISTRITOS).size).toBe(50);
  });

  it("expone los distritos en orden alfabético para el selector móvil", () => {
    const ordenado = [...DISTRITOS].sort((a, b) => a.localeCompare(b, "es"));
    expect([...DISTRITOS]).toEqual(ordenado);
  });

  it("resuelve departamento y provincia del distrito elegido", () => {
    expect(resolverUbicacion("Miraflores")).toMatchObject({
      codigo: "150121",
      departamento: "Lima",
      provincia: "Lima",
      distrito: "Miraflores",
    });
    expect(resolverUbicacion("Barranco")).toMatchObject({
      departamento: "Lima",
      provincia: "Lima",
    });
    expect(resolverUbicacion("Callao")).toMatchObject({
      codigo: "070101",
      departamento: "Callao",
      provincia: "Callao",
    });
    expect(resolverUbicacion("Ventanilla")).toMatchObject({
      departamento: "Callao",
      provincia: "Callao",
    });
  });

  it("resuelve sin distinguir mayúsculas ni tildes", () => {
    expect(resolverUbicacion("  miraflores ")?.distrito).toBe("Miraflores");
    expect(resolverUbicacion("JESUS MARIA")?.distrito).toBe("Jesús María");
    expect(resolverUbicacion("mi peru")?.distrito).toBe("Mi Perú");
    expect(resolverUbicacion("SAN MARTIN DE PORRES")?.provincia).toBe("Lima");
  });

  it("devuelve null para un distrito vacío o fuera del ubigeo", () => {
    expect(resolverUbicacion("")).toBeNull();
    expect(resolverUbicacion("   ")).toBeNull();
    expect(resolverUbicacion("Trujillo")).toBeNull();
  });
});
