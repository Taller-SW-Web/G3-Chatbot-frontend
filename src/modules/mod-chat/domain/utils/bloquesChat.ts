/** Pure mapping from backend chat blocks to UI items and direct actions.
 * No React, no fetch (hexagonal domain/).
 */
import type {
  Bloque,
  BloqueCarritoResumen,
  BloqueCarrusel,
  BloqueDetalle,
  BloqueFormulario,
  BloqueSelectorVariante,
  VarianteSelector,
  DatosCarritoBloque,
} from "@/modules/mod-chat/domain/entities/Bloque";
import {
  canAddWithAvailability,
  mapCarouselItem,
  mapProductDetail,
  isProductRow,
  parsePromotions,
  type CatalogCardItem,
  type CatalogDetail,
} from "@/modules/mod-catalog/public";

/** Direct action in the shape the chat page already dispatches (`id` is the action type). */
export type AccionDirecta = {
  id: string;
  etiqueta: string;
  payload: Record<string, unknown>;
  /** Where the add came from; lets the chat avoid overlaying the wrong block (#296). */
  origen?: "carrusel" | "detalle";
  /** Card shown while the detail loads; UI only, never part of the payload (#295). */
  vistaPrevia?: CatalogCardItem;
};

export function esObjeto(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Validate public actions without interpreting recommendation or offer policy. */
export function parseQuickActions(value: unknown): { pregunta?: string; acciones: AccionDirecta[] } | null {
  if (!esObjeto(value) || !Array.isArray(value.acciones)) return null;
  const acciones: AccionDirecta[] = [];
  for (const action of value.acciones) {
    if (
      !esObjeto(action) || typeof action.id !== "string" || !action.id.trim() ||
      typeof action.etiqueta !== "string" || !action.etiqueta.trim() ||
      (action.payload != null && !esObjeto(action.payload))
    ) continue;
    acciones.push({ id: action.id, etiqueta: action.etiqueta, payload: action.payload ?? {} });
  }
  return { pregunta: typeof value.pregunta === "string" ? value.pregunta : undefined, acciones };
}

export function carouselMetadata(bloque: BloqueCarrusel): {
  titulo?: string;
  variant?: "recomendacion" | "cross_sell" | "ofertas";
  partial: boolean;
  total?: number;
  siguiente: Record<string, unknown> | null;
} {
  const data = bloque.datos;
  const total = data?.total;
  const siguiente = data?.siguiente;
  const pagina = esObjeto(siguiente) ? siguiente.pagina : undefined;
  return {
    partial: data?.partial === true,
    titulo: typeof data?.titulo === "string" ? data.titulo : undefined,
    variant: data?.variant === "recomendacion" || data?.variant === "cross_sell" || data?.variant === "ofertas" ? data.variant : undefined,
    total: typeof total === "number" && Number.isInteger(total) && total >= 0 ? total : undefined,
    // The payload travels untouched; only a real next page enables "Ver más".
    siguiente: esObjeto(siguiente) && typeof pagina === "number" && Number.isInteger(pagina) && pagina >= 2
      ? siguiente
      : null,
  };
}

/** Carousel rows, or null when the payload does not carry a product list. */
export function productosDeCarrusel(bloque: BloqueCarrusel): CatalogCardItem[] | null {
  const productos = bloque.datos?.productos;
  if (!Array.isArray(productos)) return null;
  return productos
    .filter(isProductRow)
    .map((p, i) => mapCarouselItem(p, i + 1));
}

/**
 * Drops an empty LISTA_PROMOCIONES block when the same message already shows
 * products with an offer price: "No hay promociones vigentes" next to a 21 %
 * discount contradicts what the customer sees (#298). Unavailable or invalid
 * promotion payloads keep their own notice, and a regular carousel does not
 * justify hiding the empty state.
 */
export function sinPromocionesVaciasConOfertas(bloques: Bloque[]): Bloque[] {
  const hayOfertas = bloques.some((b) => {
    if (b?.tipo !== "CARRUSEL_PRODUCTOS") return false;
    const productos = productosDeCarrusel(b as BloqueCarrusel) ?? [];
    if (productos.length === 0) return false;
    const variant = (b as { datos?: { variant?: unknown } }).datos?.variant;
    return variant === "ofertas" || productos.some((p) => p.offerPrice != null);
  });
  if (!hayOfertas) return bloques;
  return bloques.filter((b) => {
    if (b?.tipo !== "LISTA_PROMOCIONES") return true;
    const datos = (b as { datos?: { promociones?: unknown; unavailable?: unknown } }).datos;
    if (datos?.unavailable === true) return true;
    const promos = parsePromotions(datos?.promociones);
    return promos === null || promos.length > 0;
  });
}

/** Product detail, or null when the payload has no product. */
export function detalleDeBloque(bloque: BloqueDetalle): CatalogDetail | null {
  const producto = bloque.datos?.producto;
  if (!isProductRow(producto)) return null;
  return mapProductDetail(producto);
}

/** Cart payload, or null when it has no line list. */
export function datosDeCarrito(bloque: BloqueCarritoResumen): DatosCarritoBloque | null {
  const datos = bloque.datos;
  if (!esObjeto(datos) || !Array.isArray(datos.lineas)) return null;
  return datos;
}

/** Variant attributes the backend is asking for (`talla`, `color`). */
export function faltantesDeSelector(bloque: BloqueSelectorVariante): {
  productId: string;
  name?: string | null;
  image?: string | null;
  faltantes: string[];
  seleccion: Record<string, string>;
  cantidad: number;
  variantes: VarianteSelector[] | null;
} | null {
  const datos = bloque.datos;
  if (!esObjeto(datos) || typeof datos.product_id !== "string" || !datos.product_id.trim()) return null;
  const faltantes = Array.isArray(datos.faltantes)
    ? datos.faltantes.filter((f): f is string => f === "talla" || f === "color")
    : [];
  if (faltantes.length === 0) return null;
  const seleccion: Record<string, string> = {};
  const conocida: unknown = datos.seleccion;
  if (esObjeto(conocida)) {
    for (const atributo of ["talla", "color"]) {
      const valor = conocida[atributo];
      if (typeof valor === "string" && valor.trim() !== "") seleccion[atributo] = valor.trim();
    }
  }
  return {
    productId: datos.product_id,
    name: typeof datos.name === "string" ? datos.name : null,
    image: typeof datos.image === "string" ? datos.image : null,
    faltantes,
    seleccion,
    cantidad: cantidadPedida(datos.cantidad),
    variantes: variantesDeSelector(datos.variantes),
  };
}

const DISPONIBILIDADES = ["DISPONIBLE", "STOCK_BAJO", "AGOTADO", "INDETERMINADO"];

/** Variantes del selector; null cuando el payload no las trae (payload antiguo). */
function variantesDeSelector(crudo: unknown): VarianteSelector[] | null {
  if (!Array.isArray(crudo)) return null;
  const texto = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);
  const variantes: VarianteSelector[] = [];
  for (const v of crudo) {
    if (!esObjeto(v) || typeof v.sku !== "string") continue;
    variantes.push({
      sku: v.sku,
      talla: texto(v.talla),
      color: texto(v.color),
      availability: typeof v.availability === "string" && DISPONIBILIDADES.includes(v.availability)
        ? (v.availability as VarianteSelector["availability"])
        : null,
    });
  }
  return variantes;
}

/** Opciones de `atributo` con todas sus variantes AGOTADO, dada la seleccion actual del otro atributo. */
export function opcionesAgotadas(
  variantes: VarianteSelector[] | null | undefined,
  atributo: "talla" | "color",
  seleccion: Record<string, string>
): string[] {
  if (!variantes?.length) return [];
  const otro = atributo === "talla" ? "color" : "talla";
  const norm = (v: string | null) => (v ?? "").trim().toLowerCase();
  const compatibles = variantes.filter((v) => !seleccion[otro] || norm(v[otro]) === norm(seleccion[otro]));
  const porValor = new Map<string, boolean>();
  for (const v of compatibles) {
    const valor = v[atributo];
    if (!valor) continue;
    porValor.set(valor, (porValor.get(valor) ?? true) && v.availability === "AGOTADO");
  }
  return [...porValor].filter(([, agotada]) => agotada).map(([valor]) => valor);
}

/** Cantidad del selector: entero de 1 a 10; cualquier otro valor cae en 1. */
function cantidadPedida(valor: unknown): number {
  return typeof valor === "number" && Number.isInteger(valor) && valor >= 1 && valor <= 10 ? valor : 1;
}

export function esFormularioRegistro(bloque: BloqueFormulario): boolean {
  return bloque.formulario === "REGISTRO";
}

/** Card "add": preserve product context for single-SKU cross-sell; otherwise ask for the variant. */
export function accionAgregarDeTarjeta(p: CatalogCardItem): AccionDirecta {
  return {
    id: "AGREGAR_AL_CARRITO",
    etiqueta: "Agregar",
    payload: p.sku ? { sku: p.sku, product_id: p.product_id } : { product_id: p.product_id },
    origen: "carrusel",
  };
}

/**
 * "Agregar al carrito" desde la ficha del chat (#296). Sin variante elegida, el backend
 * responde con SELECTOR_VARIANTE (SPEC-09); un producto sin variantes va con su SKU.
 */
export function accionAgregarDesdeDetalle(p: CatalogDetail): AccionDirecta {
  return {
    id: "AGREGAR_AL_CARRITO",
    etiqueta: "Agregar al carrito",
    payload: !p.hasVariants && p.singleSku ? { sku: p.singleSku, product_id: p.product_id } : { product_id: p.product_id },
    origen: "detalle",
  };
}

/** La ficha ofrece comprar solo con precio, datos completos y stock que permita agregar. */
export function puedeComprarDesdeDetalle(p: CatalogDetail): boolean {
  return Boolean(p.product_id.trim()) && p.price !== null && !p.missingData?.length &&
    canAddWithAvailability(p.availability) && (p.hasVariants || Boolean(p.singleSku?.trim()));
}

export function accionVerDetalle(p: CatalogCardItem): AccionDirecta {
  return {
    id: "VER_DETALLE_PRODUCTO",
    etiqueta: "Ver detalle",
    payload: { product_id: p.product_id },
    vistaPrevia: p,
  };
}

/** Add a product with the chosen variant attributes (answer to SELECTOR_VARIANTE). */
export function accionAgregarVariante(
  productId: string,
  seleccion: Record<string, string>,
  cantidad = 1
): AccionDirecta {
  const payload: Record<string, unknown> = { product_id: productId };
  if (seleccion.talla) payload.talla = seleccion.talla;
  if (seleccion.color) payload.color = seleccion.color;
  // Sin esto, "añade 2" + talla y color agregaba 1 (#382).
  if (cantidad > 1) payload.cantidad = cantidad;
  return { id: "AGREGAR_AL_CARRITO", etiqueta: "Agregar", payload };
}

/** Options for one missing attribute, narrowed by the other attribute already chosen. */
export function opcionesDeAtributo(
  detalle: CatalogDetail,
  atributo: string,
  seleccion: Record<string, string>
): string[] {
  const otro = atributo === "talla" ? "color" : "talla";
  const igual = (a: unknown, b: string) => typeof a === "string" && a.trim().toLowerCase() === b.trim().toLowerCase();
  const valores = detalle.variants
    .filter((v) => !seleccion[otro] || igual(v[otro as "talla" | "color"], seleccion[otro]))
    .map((v) => v[atributo as "talla" | "color"])
    .filter((v): v is string => typeof v === "string" && v !== "");
  return [...new Set(valores)];
}
