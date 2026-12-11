/**
 * Orden ascendente de tallas para el selector de variantes (issue #243).
 *
 * Tallas numéricas y rangos EU comparten la escala del límite inferior; las
 * letras siguen el orden `XS, S, M, L, XL, XXL`. Las tallas no reconocidas
 * quedan al final y conservan su orden de entrada, igual que los empates.
 */

const LETRAS: readonly string[] = ["XS", "S", "M", "L", "XL", "XXL"];
const NUMERICA = /^\d+(?:[.,]\d+)?$/;
const RANGO_EU = /^(?:EU\s*)?(\d+(?:[.,]\d+)?)\s*-\s*(\d+(?:[.,]\d+)?)$/i;

type ClaveTalla = {
  familia: 0 | 1;
  menor: number;
  mayor: number;
};

function numero(raw: string): number {
  return Number(raw.replace(",", "."));
}

function claveTalla(raw: string): ClaveTalla | null {
  const talla = raw.trim();

  const indiceLetra = LETRAS.indexOf(talla.toUpperCase());
  if (indiceLetra !== -1) {
    return { familia: 1, menor: indiceLetra, mayor: indiceLetra };
  }

  const rango = RANGO_EU.exec(talla);
  if (rango) {
    return { familia: 0, menor: numero(rango[1]), mayor: numero(rango[2]) };
  }

  if (NUMERICA.test(talla)) {
    const valor = numero(talla);
    return { familia: 0, menor: valor, mayor: valor };
  }

  return null;
}

/** Devuelve una copia ordenada; nunca muta la lista recibida. */
export function sortTallas(tallas: readonly string[]): string[] {
  return tallas
    .map((talla, indice) => ({ talla, indice, clave: claveTalla(talla) }))
    .sort((a, b) => {
      if (a.clave === null && b.clave === null) return a.indice - b.indice;
      if (a.clave === null) return 1;
      if (b.clave === null) return -1;
      return (
        a.clave.familia - b.clave.familia ||
        a.clave.menor - b.clave.menor ||
        a.clave.mayor - b.clave.mayor ||
        a.indice - b.indice
      );
    })
    .map(({ talla }) => talla);
}
