import { z } from "zod";

const EVIDENCIA_MAX = 5 * 1024 * 1024; // 5MB

/** G3 code -> visible label. G5 receives the code, not the label. */
export const DEVOLUCION_MOTIVO_VALUES = [
  "TALLA_INCORRECTA",
  "NO_ERA_LO_QUE_ESPERABA",
  "PRODUCTO_DEFECTUOSO",
  "PRODUCTO_EQUIVOCADO_ENVIADO",
  "YA_NO_LO_QUIERO",
  "OTRO",
] as const;

export const DEVOLUCION_MOTIVOS = [
  { value: "TALLA_INCORRECTA", label: "Talla incorrecta" },
  { value: "NO_ERA_LO_QUE_ESPERABA", label: "No era lo que esperaba" },
  { value: "PRODUCTO_DEFECTUOSO", label: "Producto defectuoso" },
  { value: "PRODUCTO_EQUIVOCADO_ENVIADO", label: "Producto equivocado enviado" },
  { value: "YA_NO_LO_QUIERO", label: "Ya no lo quiero" },
  { value: "OTRO", label: "Otro" },
] as const;

/** Motivos que devuelve G5 en el detalle (el canal envía otros códigos y G5 los normaliza). */
const MOTIVOS_G5_DEVOLUCION: Record<string, string> = {
  PRODUCTO_DEFECTUOSO: "Producto defectuoso",
  PRODUCTO_INCORRECTO: "Producto incorrecto",
  OTRO: "Otro motivo",
};

/** Código de G5 -> etiqueta visible; un código nuevo se muestra tal cual. */
export function etiquetaMotivoDevolucion(value: string): string {
  const code = value.trim().toUpperCase();
  return (
    MOTIVOS_G5_DEVOLUCION[code] ??
    DEVOLUCION_MOTIVOS.find((m) => m.value === code)?.label ??
    value
  );
}

export type DevolucionVariante = {
  sku: string;
  label: string;
  disponible: boolean;
};

export type DevolucionLinea = {
  productoId: string;
  label: string;
  cantidadMaxima?: number;
  variantes?: DevolucionVariante[];
};

export const devolucionSchema = z.object({
  tipo: z.enum(["CAMBIO", "DEVOLUCION_DINERO"]),
  linea: z.string().min(1, "Elige el producto"),
  motivo: z.enum(DEVOLUCION_MOTIVO_VALUES),
  descripcion: z.string().max(1000).optional(),
  evidenciaTamano: z
    .number()
    .max(EVIDENCIA_MAX, "Evidencia ≤ 5MB")
    .optional(),
});

export type DevolucionInput = z.infer<typeof devolucionSchema>;
