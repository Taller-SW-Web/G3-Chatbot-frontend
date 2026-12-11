import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Guard de #247 — tokens de spacing contra utilidades de ancho de Tailwind v4.
 *
 * `src/app/globals.css` define `--spacing-xs|sm|md|lg|xl` (4/8/16/24/32 px)
 * para `gap-*`, `p-*`, `m-*`, etc. En Tailwind v4 esos mismos tokens también
 * alimentan las utilidades de ancho, así que `max-w-{xs}` compila a
 * `max-width: var(--spacing-xs)` = 4 px en lugar de la escala de contenedores.
 *
 * La regla es no usar `max-w-*` ni `w-*` con sufijo xs/sm/md/lg/xl (usar
 * `max-w-[...]`, `max-w-app` o la escala real de Tailwind). Este test la hace
 * ejecutable: escanea los .ts, .tsx y .css de `src/` y falla con archivo y línea.
 */

const RAIZ_SRC = path.resolve(process.cwd(), "src");
const EXTENSIONES = [".ts", ".tsx", ".css"];
const PATRON_PROHIBIDO = String.raw`(?<![\w-])(?:max-)?w-(?:xs|sm|md|lg|xl)(?![\w-])`;

type Violacion = { archivo: string; linea: number; clase: string };

/**
 * Compone la clase en tiempo de ejecución a propósito: Tailwind escanea todos
 * los archivos del repo (tests incluidos), así que un literal aquí acabaría
 * generando la utilidad prohibida en el CSS del build.
 */
const clase = (prefijo: "max-w" | "w", sufijo: string) => [prefijo, sufijo].join("-");

/** Lista recursiva y ordenada para que el fallo sea determinista. */
function archivosFuente(dir: string): string[] {
  const entradas = fs
    .readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

  return entradas.flatMap((entrada) => {
    const ruta = path.join(dir, entrada.name);
    if (entrada.isDirectory()) return archivosFuente(ruta);
    return EXTENSIONES.some((ext) => entrada.name.endsWith(ext)) ? [ruta] : [];
  });
}

/** Sustituye comentarios por espacios conservando los saltos de línea. */
function sinComentarios(fuente: string): string {
  return fuente
    .replace(/\/\*[\s\S]*?\*\//g, (bloque) => bloque.replace(/[^\n]/g, " "))
    .replace(/^[ \t]*\/\/.*$/gm, (linea) => " ".repeat(linea.length));
}

function buscarViolaciones(fuente: string): Array<{ linea: number; clase: string }> {
  const codigo = sinComentarios(fuente);
  const patron = new RegExp(PATRON_PROHIBIDO, "g");
  const encontradas: Array<{ linea: number; clase: string }> = [];

  for (const coincidencia of codigo.matchAll(patron)) {
    encontradas.push({
      linea: codigo.slice(0, coincidencia.index).split("\n").length,
      clase: coincidencia[0],
    });
  }

  return encontradas;
}

describe("spacing de Tailwind no se usa como escala de ancho", () => {
  it("ninguna clase de src usa max-w-* ni w-* con sufijo xs/sm/md/lg/xl", () => {
    const archivos = archivosFuente(RAIZ_SRC);
    // Si el escaneo se rompe (ruta o extensión), el guard no debe pasar en silencio.
    expect(archivos.length).toBeGreaterThan(0);

    const violaciones: Violacion[] = archivos.flatMap((archivo) => {
      const relativo = path.relative(process.cwd(), archivo).replace(/\\/g, "/");
      return buscarViolaciones(fs.readFileSync(archivo, "utf8")).map((hallazgo) => ({
        archivo: relativo,
        ...hallazgo,
      }));
    });

    expect(
      violaciones.map(
        (v) =>
          `${v.archivo}:${v.linea} usa \`${v.clase}\`. En Tailwind v4 esa clase toma ` +
          "`--spacing-*` de globals.css (4/8/16/24/32 px), no la escala de anchos: " +
          "usa `max-w-[...]`, `max-w-app` o `max-w-3xl`/`w-48`.",
      ),
    ).toEqual([]);
  });

  it("el detector marca la colisión y respeta las utilidades vecinas", () => {
    const [xs, sm, md, lg, xl] = ["xs", "sm", "md", "lg", "xl"];
    const muestra = [
      `const a = "flex ${clase("max-w", xs)} gap-md";`,
      `const b = "sm:${clase("max-w", lg)} ${clase("w", xl)}";`,
      `const c = "hover:${clase("w", sm)} ${clase("max-w", md)}";`,
      'const d = "shadow-xs shadow-sm min-w-md max-w-[20rem] max-w-app w-48 max-w-3xl container-xs p-xs";',
      `/* comentario de bloque: ${clase("max-w", xs)} y ${clase("w", md)} no cuentan */`,
      `// comentario de línea: ${clase("max-w", xl)} tampoco`,
    ].join("\n");

    expect(buscarViolaciones(muestra).map((v) => `${v.linea}:${v.clase}`)).toEqual([
      `1:${clase("max-w", xs)}`,
      `2:${clase("max-w", lg)}`,
      `2:${clase("w", xl)}`,
      `3:${clase("w", sm)}`,
      `3:${clase("max-w", md)}`,
    ]);
  });
});
