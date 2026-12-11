/**
 * Ubigeo de entrega del checkout (SPEC-12 · RN-CHK-03): los 43 distritos de la
 * provincia de Lima y los 7 de la provincia constitucional del Callao, con su
 * `departamento` y `provincia` resueltos desde el código UBIGEO del INEI
 * (15 = Lima, 07 = Callao). Es la fuente única del selector de distrito.
 *
 * No es un catálogo de cobertura: Despacho decide la cobertura real al cotizar
 * (`POST /envio/cotizar`). Un distrito sin cobertura se puede elegir y la
 * pantalla muestra el aviso de RN-CHK-06.
 */
export type DistritoUbigeo = {
  /** Código UBIGEO del INEI (p. ej. `150121`). */
  codigo: string;
  departamento: string;
  provincia: string;
  distrito: string;
};

/**
 * Distritos en orden UBIGEO (INEI). "Lima Cercado" conserva el nombre que ya
 * usaba el checkout para el distrito 150101.
 */
export const DISTRITOS_UBIGEO: readonly DistritoUbigeo[] = [
  // Provincia de Lima (43)
  { codigo: "150101", departamento: "Lima", provincia: "Lima", distrito: "Lima Cercado" },
  { codigo: "150102", departamento: "Lima", provincia: "Lima", distrito: "Ancón" },
  { codigo: "150103", departamento: "Lima", provincia: "Lima", distrito: "Ate" },
  { codigo: "150104", departamento: "Lima", provincia: "Lima", distrito: "Barranco" },
  { codigo: "150105", departamento: "Lima", provincia: "Lima", distrito: "Breña" },
  { codigo: "150106", departamento: "Lima", provincia: "Lima", distrito: "Carabayllo" },
  { codigo: "150107", departamento: "Lima", provincia: "Lima", distrito: "Chaclacayo" },
  { codigo: "150108", departamento: "Lima", provincia: "Lima", distrito: "Chorrillos" },
  { codigo: "150109", departamento: "Lima", provincia: "Lima", distrito: "Cieneguilla" },
  { codigo: "150110", departamento: "Lima", provincia: "Lima", distrito: "Comas" },
  { codigo: "150111", departamento: "Lima", provincia: "Lima", distrito: "El Agustino" },
  { codigo: "150112", departamento: "Lima", provincia: "Lima", distrito: "Independencia" },
  { codigo: "150113", departamento: "Lima", provincia: "Lima", distrito: "Jesús María" },
  { codigo: "150114", departamento: "Lima", provincia: "Lima", distrito: "La Molina" },
  { codigo: "150115", departamento: "Lima", provincia: "Lima", distrito: "La Victoria" },
  { codigo: "150116", departamento: "Lima", provincia: "Lima", distrito: "Lince" },
  { codigo: "150117", departamento: "Lima", provincia: "Lima", distrito: "Los Olivos" },
  { codigo: "150118", departamento: "Lima", provincia: "Lima", distrito: "Lurigancho" },
  { codigo: "150119", departamento: "Lima", provincia: "Lima", distrito: "Lurín" },
  { codigo: "150120", departamento: "Lima", provincia: "Lima", distrito: "Magdalena del Mar" },
  { codigo: "150121", departamento: "Lima", provincia: "Lima", distrito: "Miraflores" },
  { codigo: "150122", departamento: "Lima", provincia: "Lima", distrito: "Pachacámac" },
  { codigo: "150123", departamento: "Lima", provincia: "Lima", distrito: "Pucusana" },
  { codigo: "150124", departamento: "Lima", provincia: "Lima", distrito: "Pueblo Libre" },
  { codigo: "150125", departamento: "Lima", provincia: "Lima", distrito: "Puente Piedra" },
  { codigo: "150126", departamento: "Lima", provincia: "Lima", distrito: "Punta Hermosa" },
  { codigo: "150127", departamento: "Lima", provincia: "Lima", distrito: "Punta Negra" },
  { codigo: "150128", departamento: "Lima", provincia: "Lima", distrito: "Rímac" },
  { codigo: "150129", departamento: "Lima", provincia: "Lima", distrito: "San Bartolo" },
  { codigo: "150130", departamento: "Lima", provincia: "Lima", distrito: "San Borja" },
  { codigo: "150131", departamento: "Lima", provincia: "Lima", distrito: "San Isidro" },
  { codigo: "150132", departamento: "Lima", provincia: "Lima", distrito: "San Juan de Lurigancho" },
  { codigo: "150133", departamento: "Lima", provincia: "Lima", distrito: "San Juan de Miraflores" },
  { codigo: "150134", departamento: "Lima", provincia: "Lima", distrito: "San Luis" },
  { codigo: "150135", departamento: "Lima", provincia: "Lima", distrito: "San Martín de Porres" },
  { codigo: "150136", departamento: "Lima", provincia: "Lima", distrito: "San Miguel" },
  { codigo: "150137", departamento: "Lima", provincia: "Lima", distrito: "Santa Anita" },
  { codigo: "150138", departamento: "Lima", provincia: "Lima", distrito: "Santa María del Mar" },
  { codigo: "150139", departamento: "Lima", provincia: "Lima", distrito: "Santa Rosa" },
  { codigo: "150140", departamento: "Lima", provincia: "Lima", distrito: "Santiago de Surco" },
  { codigo: "150141", departamento: "Lima", provincia: "Lima", distrito: "Surquillo" },
  { codigo: "150142", departamento: "Lima", provincia: "Lima", distrito: "Villa El Salvador" },
  { codigo: "150143", departamento: "Lima", provincia: "Lima", distrito: "Villa María del Triunfo" },
  // Provincia constitucional del Callao (7)
  { codigo: "070101", departamento: "Callao", provincia: "Callao", distrito: "Callao" },
  { codigo: "070102", departamento: "Callao", provincia: "Callao", distrito: "Bellavista" },
  { codigo: "070103", departamento: "Callao", provincia: "Callao", distrito: "Carmen de la Legua-Reynoso" },
  { codigo: "070104", departamento: "Callao", provincia: "Callao", distrito: "La Perla" },
  { codigo: "070105", departamento: "Callao", provincia: "Callao", distrito: "La Punta" },
  { codigo: "070106", departamento: "Callao", provincia: "Callao", distrito: "Ventanilla" },
  { codigo: "070107", departamento: "Callao", provincia: "Callao", distrito: "Mi Perú" },
];

function normalizar(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

/**
 * Distritos en orden alfabético: es el orden del selector nativo, usable en
 * móvil con la lista completa (RN-CHK-03).
 */
export const DISTRITOS: readonly string[] = [...DISTRITOS_UBIGEO]
  .sort((a, b) => a.distrito.localeCompare(b.distrito, "es"))
  .map((ubicacion) => ubicacion.distrito);

/** Resuelve `departamento` y `provincia` del distrito elegido (RN-CHK-03). */
export function resolverUbicacion(distrito: string): DistritoUbigeo | null {
  const buscado = normalizar(distrito);
  if (!buscado) return null;
  return (
    DISTRITOS_UBIGEO.find((ubicacion) => normalizar(ubicacion.distrito) === buscado) ?? null
  );
}
