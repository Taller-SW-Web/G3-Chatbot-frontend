import { parseAmount, parseIsoDate, type OfferPrice } from "@/modules/mod-catalog/domain/entities/PromocionesUI";
import { sortTallas } from "@/modules/mod-catalog/domain/utils/sortTallas";
/** Catálogo con datos de las herramientas (SPEC-06 Req. 1, SPEC-09 Req. 1, 3).
 *
 * Formas que emite el backend (`CARRUSEL_PRODUCTOS`, `DETALLE_PRODUCTO`):
 * identificadores `product_id`, precio e imagen del módulo, disponibilidad
 * por estado (sin cantidades). El detalle reutiliza el mismo resumen que el
 * carrusel (`image`, `short_description`, `variants`), no manda `description`
 * ni `images[]`. El precio nunca se calcula en el frontend.
 * Sin React, sin fetch (regla hexagonal domain/).
 */

export type AvailabilityState =
  | "DISPONIBLE"
  | "POCAS_UNIDADES"
  | "AGOTADO"
  | "INDETERMINADO"
  /** Disponibilidad no obtenida: el backend no la envió o mandó un valor desconocido. */
  | "SIN_DATO";

/** Tono visual por estado; una sola fuente para card, carrusel y modal. */
export type AvailabilityTone = "ok" | "low" | "out" | "unknown";

/**
 * `label: null` = el estado no se pinta como etiqueta.
 * SPEC-09 Req. 1 y SPEC-10 Req. 3: ni `INDETERMINADO` ni la disponibilidad no
 * obtenida muestran badge; el aviso, si corresponde, va como texto aparte.
 */
const AVAILABILITY_META: Record<
  AvailabilityState,
  { label: string | null; tone: AvailabilityTone }
> = {
  DISPONIBLE: { label: "Disponible", tone: "ok" },
  POCAS_UNIDADES: { label: "¡Quedan pocas unidades!", tone: "low" },
  AGOTADO: { label: "Agotado", tone: "out" },
  INDETERMINADO: { label: null, tone: "unknown" },
  SIN_DATO: { label: null, tone: "unknown" },
};

/** Etiqueta y tono únicos por estado; solo los estados confirmados pintan badge. */
export function availabilityMeta(state: AvailabilityState): {
  label: string | null;
  tone: AvailabilityTone;
} {
  return Object.hasOwn(AVAILABILITY_META, state) ? AVAILABILITY_META[state] : AVAILABILITY_META.SIN_DATO;
}

/** Fila de `CARRUSEL_PRODUCTOS` tal como llega en `bloque.datos.productos`. */
export type BackendCarouselItem = {
  ref?: number;
  product_id: string;
  name?: string;
  brand?: string | null;
  image?: string | null;
  /** Decimal serialized by SSE as a string, or a plain number. */
  price?: number | string | null;
  regular_price?: number | string | null;
  offer_price?: number | string | null;
  savings_pct?: number | null;
  offer_valid_until?: string | null;
  recommendation_reason?: string | null;
  price_text?: string;
  short_description?: string | null;
  has_variants?: boolean;
  single_sku?: string | null;
  availability?: string;
  talla?: string;
  color?: string;
  variants?: ProductVariant[];
  missing_data?: string[];
};

/** Detalle tal como llega en `DETALLE_PRODUCTO` (mismo resumen que el carrusel). */
export type BackendProductDetail = {
  ref?: number;
  product_id: string;
  name?: string;
  brand?: string | null;
  image?: string | null;
  /** Decimal serialized by SSE as a string, or a plain number. */
  price?: number | string | null;
  regular_price?: number | string | null;
  offer_price?: number | string | null;
  savings_pct?: number | null;
  offer_valid_until?: string | null;
  recommendation_reason?: string | null;
  price_text?: string;
  short_description?: string | null;
  /** Descripción completa del detalle (SPEC-09); las tarjetas siguen usando `short_description`. */
  description?: string | null;
  /** Galería del detalle; se ignoran las URLs que no sean http/https. */
  images?: unknown;
  /** Características del detalle (`[{nombre, valor}]`). */
  characteristics?: unknown;
  has_variants?: boolean;
  single_sku?: string | null;
  availability?: string;
  variants?: { sku: string; talla?: string | null; color?: string | null }[];
  missing_data?: string[];
};

export type ProductVariant = { sku: string; talla?: string | null; color?: string | null };
export type ProductCharacteristic = { nombre: string; valor: string };
export type MissingProductData = "price" | "availability";

/** Tarjeta que pintan `ProductCard` y `CarruselProductos`. */
export type CatalogCardItem = OfferPrice & {
  ref?: number;
  product_id: string;
  /** Solo productos sin variantes (agregado directo). */
  sku?: string;
  name: string;
  brand?: string | null;
  price: number | null;
  /** Legacy text retained for compatibility; display uses validated PEN amounts. */
  priceText?: string;
  image?: string | null;
  shortDescription?: string;
  recommendationReason?: string;
  hasVariants: boolean;
  availability: AvailabilityState;
  missingData?: MissingProductData[];
  variants?: ProductVariant[];
  /** Solo semillas mock en el chat hasta que el bucle las reemplace. */
  talla?: string;
  color?: string;
};

/** Estados crudos del módulo Inventario → estado de dominio. `STOCK_BAJO` = pocas. */
const BACKEND_STATES: Record<string, AvailabilityState> = {
  DISPONIBLE: "DISPONIBLE",
  STOCK_BAJO: "POCAS_UNIDADES",
  POCAS_UNIDADES: "POCAS_UNIDADES",
  AGOTADO: "AGOTADO",
  INDETERMINADO: "INDETERMINADO",
};

/** Mapeo único: solo el valor literal `INDETERMINADO` es indeterminado; el resto sin dato. */
export function isKnownAvailability(value: unknown): value is string {
  return typeof value === "string" && Object.hasOwn(BACKEND_STATES, value);
}

export function toAvailabilityState(value: unknown): AvailabilityState {
  return isKnownAvailability(value) ? BACKEND_STATES[value] : "SIN_DATO";
}

/** PEN amount from the server; unavailable is never represented as zero. */
export function formatPrice(value: { priceText?: string; price: number | null }): string {
  const amount = parseAmount(value.price);
  return amount === null ? "Precio no disponible" : `S/ ${amount.toFixed(2)}`;
}

/** Acepta solo URLs http/https como origen de imagen; el resto cae al placeholder. */
export function safeImageUrl(raw: unknown): string | undefined {
  if (typeof raw !== "string" || raw.trim() === "") return undefined;
  try {
    const url = new URL(raw);
    if (url.protocol === "http:" || url.protocol === "https:") return url.href;
  } catch {
    return undefined;
  }
  return undefined;
}

function offerFields(item: BackendCarouselItem): OfferPrice {
  return {
    regularPrice: parseAmount(item.regular_price),
    offerPrice: parseAmount(item.offer_price),
    savingsPct: typeof item.savings_pct === "number" && Number.isInteger(item.savings_pct) && item.savings_pct > 0 && item.savings_pct <= 100 ? item.savings_pct : null,
    offerValidUntil: parseIsoDate(item.offer_valid_until),
    // An explicitly malformed expiry must not grant indefinite offer styling.
    offerExpiryInvalid: item.offer_valid_until != null && parseIsoDate(item.offer_valid_until) === null,
  };
}

function toText(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.trim();
  return text === "" ? undefined : text;
}

/** Validate identities before mapping REST or SSE rows. */
export function isProductRow(value: unknown): value is BackendProductDetail {
  return value != null && typeof value === "object" && !Array.isArray(value) &&
    typeof (value as BackendProductDetail).product_id === "string" &&
    (value as BackendProductDetail).product_id.trim() !== "";
}

function productVariants(value: unknown): ProductVariant[] {
  if (!Array.isArray(value) || !value.every((v) =>
    v != null && typeof v === "object" && toText(v.sku) &&
    (v.talla == null || typeof v.talla === "string") &&
    (v.color == null || typeof v.color === "string")
  )) return [];
  return value.map((v) => ({ sku: v.sku.trim(), talla: toText(v.talla), color: toText(v.color) }));
}

/** Galería del detalle: solo URLs http/https, sin duplicados y en el orden del backend. */
function galleryImages(value: unknown, fallback: unknown): string[] {
  const candidates = Array.isArray(value) ? value : [];
  const urls = candidates
    .map(safeImageUrl)
    .filter((url): url is string => url != null);
  if (urls.length === 0) {
    const image = safeImageUrl(fallback);
    if (image) urls.push(image);
  }
  return [...new Set(urls)];
}

/** Características del detalle: descarta filas sin nombre o sin valor. */
function productCharacteristics(value: unknown): ProductCharacteristic[] {
  if (!Array.isArray(value)) return [];
  const rows: ProductCharacteristic[] = [];
  for (const row of value) {
    if (row == null || typeof row !== "object" || Array.isArray(row)) continue;
    const nombre = toText((row as Record<string, unknown>).nombre);
    const valor = toText((row as Record<string, unknown>).valor);
    if (nombre && valor) rows.push({ nombre, valor });
  }
  return rows;
}

function missingProductData(item: BackendCarouselItem): MissingProductData[] {
  return Array.isArray(item.missing_data)
    ? item.missing_data.filter((v): v is MissingProductData => v === "price" || v === "availability")
    : [];
}

/**
 * `legacyVariants`: carousel rows from a backend that predates `variants` may omit the array;
 * the variant selection/detail flow resolves the real SKU, so absence is not a failure.
 * A present-but-malformed or empty array stays strict.
 */
function availabilityFields(item: BackendCarouselItem, variants: ProductVariant[], legacyVariants = false): {
  availability: AvailabilityState;
  missingData: MissingProductData[];
} {
  const malformedVariants = item.variants != null &&
    (!Array.isArray(item.variants) || item.variants.length !== productVariants(item.variants).length);
  const hasVariants = item.has_variants === true || (item.has_variants == null && variants.length > 0);
  const legacyAbsent = legacyVariants && item.variants == null;
  const hasSku = hasVariants ? (variants.length > 0 || legacyAbsent) : Boolean(toText(item.single_sku));
  const malformedFlags = (item.has_variants != null && typeof item.has_variants !== "boolean") ||
    (item.missing_data != null && (!Array.isArray(item.missing_data) ||
      item.missing_data.some((v) => v !== "price" && v !== "availability")));
  const missingData = missingProductData(item);
  const invalid = !isProductRow(item) || malformedVariants || malformedFlags || !hasSku ||
    (item.availability != null && !isKnownAvailability(item.availability));
  if (invalid && !missingData.includes("availability")) missingData.push("availability");
  return {
    availability: missingData.includes("availability") ? "SIN_DATO" : toAvailabilityState(item.availability),
    missingData,
  };
}

/** Un INDETERMINADO contractual permite agregar con aviso; sin dato o agotado no. */
export function canAddWithAvailability(state: AvailabilityState): boolean {
  return state === "DISPONIBLE" || state === "POCAS_UNIDADES" || state === "INDETERMINADO";
}

/** A card may ask for a real variant, but never start an add with unknown data. */
export function canAddCard(item: CatalogCardItem): boolean {
  return Boolean(item.product_id.trim()) && parseAmount(item.price) !== null &&
    !item.missingData?.length && canAddWithAvailability(item.availability) &&
    // Variant cards open the selector/detail flow; missingData already blocks malformed variants.
    (item.hasVariants || Boolean(item.sku?.trim()));
}

export function mapCarouselItem(item: BackendCarouselItem, ref: number): CatalogCardItem {
  const missingData = missingProductData(item);
  const variants = productVariants(item.variants);
  const singleSku = toText(item.single_sku);
  const hasVariants = item.has_variants === true || (item.has_variants == null && variants.length > 0);
  return {
    ref: typeof item.ref === "number" && Number.isInteger(item.ref) ? item.ref : ref,
    ...offerFields(item),
    recommendationReason: toText(item.recommendation_reason),
    product_id: toText(item.product_id) ?? "",
    sku: hasVariants
      ? (variants.length === 1 && variants[0].sku === singleSku ? singleSku : undefined)
      : singleSku,
    name: toText(item.name) ?? toText(item.product_id) ?? "Producto",
    brand: toText(item.brand) ?? null,
    price: missingData.includes("price") ? null : parseAmount(item.price),
    priceText: toText(item.price_text),
    image: item.image ?? undefined,
    shortDescription: toText(item.short_description),
    hasVariants,
    ...availabilityFields(item, variants, true),
    variants,
    talla: item.talla,
    color: item.color,
  };
}

/** Detalle con variantes reales (SPEC-09). Reutiliza el resumen del carrusel. */
export type CatalogDetail = OfferPrice & {
  product_id: string;
  name: string;
  brand?: string | null;
  shortDescription?: string;
  /** Descripción completa; cae a `shortDescription` si el backend no la envía. */
  description?: string;
  /** Galería válida (http/https); vacía si el backend no la envía. */
  images: string[];
  characteristics: ProductCharacteristic[];
  image?: string | null;
  price: number | null;
  priceText?: string;
  recommendationReason?: string;
  hasVariants: boolean;
  /** SKU directo cuando el producto no tiene variantes (`single_sku`). */
  singleSku?: string;
  availability: AvailabilityState;
  missingData?: MissingProductData[];
  variants: { sku: string; talla?: string | null; color?: string | null }[];
  tallas: string[];
  colores: string[];
};

export function mapProductDetail(data: BackendProductDetail): CatalogDetail {
  const missingData = missingProductData(data);
  const name = toText(data.name) ?? toText(data.product_id) ?? "Producto";
  const variants = data.has_variants === false ? [] : productVariants(data.variants);
  const tallas = sortTallas([
    ...new Set(variants.map((v) => v.talla).filter((t): t is string => Boolean(t))),
  ]);
  const colores = [...new Set(variants.map((v) => v.color).filter(Boolean))] as string[];
  return {
    product_id: toText(data.product_id) ?? "",
    ...offerFields(data),
    recommendationReason: toText(data.recommendation_reason),
    name,
    brand: toText(data.brand) ?? null,
    shortDescription: toText(data.short_description),
    description: toText(data.description),
    images: galleryImages(data.images, data.image),
    characteristics: productCharacteristics(data.characteristics),
    image: data.image ?? undefined,
    price: missingData.includes("price") ? null : parseAmount(data.price),
    priceText: toText(data.price_text),
    hasVariants: typeof data.has_variants === "boolean" ? data.has_variants : variants.length > 0,
    singleSku: toText(data.single_sku),
    ...availabilityFields(data, variants),
    variants,
    tallas,
    colores,
  };
}

/** Variante exacta para talla+color, o null si hay que preguntar. */
export function findVariantSku(
  detail: CatalogDetail,
  talla: string | null,
  color: string | null
): string | null {
  const matches = detail.variants.filter(
    (v) =>
      (talla == null || v.talla === talla) &&
      (color == null || v.color === color)
  );
  const match = matches.length === 1 ? matches[0] : null;
  const complete =
    match != null &&
    (detail.tallas.length === 0 || talla != null) &&
    (detail.colores.length === 0 || color != null);
  return complete && match?.sku ? match.sku : null;
}
