"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { BloqueCarrito } from "@/modules/mod-cart/public";
import { FormularioGenerico } from "@/modules/mod-chat/ui/blocks/FormularioGenerico";
import { ProductImage, SelectorVariante } from "@/modules/mod-catalog/public";
import { useChatStore } from "@/shared/auth/chatStore";
import { verDetalleProductoUseCase } from "@/modules/mod-catalog/public";
import { container } from "@/shared/di/container";
import type { DatosCarritoBloque, VarianteSelector } from "@/modules/mod-chat/domain/entities/Bloque";
import { findVariantSku, canAddWithAvailability } from "@/modules/mod-catalog/public";
import {
  accionAgregarVariante,
  opcionesAgotadas,
  opcionesDeAtributo,
  type AccionDirecta,
} from "@/modules/mod-chat/domain/utils/bloquesChat";

/** Container: CARRITO block with navigation (cart page, checkout behind the account rule). */
export function CarritoChat({ datos }: { datos: DatosCarritoBloque }) {
  const router = useRouter();
  const cliente = useChatStore((s) => s.cliente);
  const setAccionPendiente = useChatStore((s) => s.setAccionPendiente);
  const setAuthOpen = useChatStore((s) => s.setAuthOpen);

  function pagar() {
    if (!cliente) {
      setAccionPendiente("/checkout");
      setAuthOpen(true);
      return;
    }
    // La cuenta con correo verificado es suficiente: el celular es opcional.
    router.push("/checkout");
  }

  return (
    <BloqueCarrito datos={datos} onVerCarrito={() => router.push("/carrito")} onPagar={pagar} />
  );
}

const ETIQUETA_ATRIBUTO: Record<string, string> = { talla: "Talla", color: "Color" };

/** Quita de la seleccion inicial los atributos cuya combinacion esta agotada; nunca se preselecciona una opcion deshabilitada. */
function limpiarSeleccionAgotada(
  seleccion: Record<string, string>,
  variantes: VarianteSelector[] | null
): { inicial: Record<string, string>; descartados: ("talla" | "color")[] } {
  const inicial = { ...seleccion };
  const descartados: ("talla" | "color")[] = [];
  for (const atributo of ["talla", "color"] as const) {
    const valor = seleccion[atributo];
    if (valor && opcionesAgotadas(variantes, atributo, seleccion).includes(valor)) {
      delete inicial[atributo];
      descartados.push(atributo);
    }
  }
  return { inicial, descartados };
}

/**
 * Container: SELECTOR_VARIANTE. The block only names the missing attributes, so the
 * options come from the product detail. Once every attribute is chosen, the add action
 * is sent once.
 */
export function SelectorVarianteChat({
  productId,
  name,
  image,
  busy = false,
  failed = false,
  faltantes,
  seleccionInicial,
  cantidad = 1,
  variantes = null,
  onAccion,
}: {
  productId: string;
  name?: string | null;
  image?: string | null;
  busy?: boolean;
  /** The last action failed: lets a submitted selector be used again. */
  failed?: boolean;
  faltantes: string[];
  /** Attributes the customer already gave (e.g. talla 42); never asked again. */
  seleccionInicial?: Record<string, string>;
  /** Unidades pedidas por el cliente ("añade 2"); viajan en el agregado final. */
  cantidad?: number;
  /** Disponibilidad por variante; ausente: todas las opciones se pueden elegir. */
  variantes?: VarianteSelector[] | null;
  onAccion?: (accion: AccionDirecta) => void;
}) {
  const [{ inicial, descartados }] = useState(() => limpiarSeleccionAgotada(seleccionInicial ?? {}, variantes));
  const [seleccion, setSeleccion] = useState<Record<string, string>>(inicial);
  const [enviado, setEnviado] = useState(false);
  /** This selector submitted and its action cycle has not finished yet. */
  const [enCurso, setEnCurso] = useState(false);
  /** The submitted variant reached the cart: shown as a visible confirmation (#300). */
  const [agregado, setAgregado] = useState(false);
  const [antesBusy, setAntesBusy] = useState(busy);
  const estadoRef = useRef<HTMLParagraphElement>(null);
  if (busy !== antesBusy) {
    setAntesBusy(busy);
    if (antesBusy && !busy && enCurso) {
      setEnCurso(false);
      // Success keeps the selector locked (the product is already in the cart); only a failure re-enables it.
      if (failed) setEnviado(false);
      else setAgregado(true);
    }
  }
  // The fieldset disables the focused chip when the add starts; move focus to the
  // confirmation so keyboard users land on the result (#300).
  useEffect(() => {
    if (agregado && !enCurso) estadoRef.current?.focus();
  }, [agregado, enCurso]);
  const detalle = useQuery({
    queryKey: ["catalogo", "detalle", productId],
    queryFn: () => verDetalleProductoUseCase(container.catalogo, productId),
  });

  if (detalle.isPending) {
    return <p role="status" className="text-[13px] text-text-secondary">Cargando opciones…</p>;
  }
  if (detalle.isError || !detalle.data) {
    return (
      <p role="alert" className="text-[13px] text-error-default">
        No pudimos cargar las opciones de este producto.
      </p>
    );
  }
  const producto = detalle.data;
  if (!producto.hasVariants || producto.variants.length === 0 || producto.price === null ||
    producto.missingData?.length || !canAddWithAvailability(producto.availability)) {
    return <p role="status" className="text-[13px] text-text-secondary">No podemos agregar este producto ahora. Vuelve a consultar en un momento.</p>;
  }
  const imagenProducto = image || producto.image;
  const atributos = (["talla", "color"] as const).filter((a) => faltantes.includes(a) || descartados.includes(a));

  function elegir(atributo: string, valor: string) {
    if (busy || enviado || !onAccion) return;
    const siguiente = { ...seleccion, [atributo]: valor };
    setSeleccion(siguiente);
    if (atributos.every((a) => siguiente[a]) && findVariantSku(producto, siguiente.talla ?? null, siguiente.color ?? null)) {
      setEnviado(true);
      setEnCurso(true);
      onAccion(accionAgregarVariante(productId, siguiente, cantidad));
    }
  }

  return (
    <div
      data-testid="bloque-selector-variante"
      className="rounded-md bg-white border border-border-default p-3 flex flex-col gap-3"
    >
      <div className="flex items-center gap-2">
        {imagenProducto && <ProductImage src={imagenProducto} alt={name || producto.name} className="h-12 w-12" />}
        <p className="font-semibold">
          {name || producto.name}
          {cantidad > 1 && <span className="font-normal text-text-secondary"> · {cantidad} unidades</span>}
        </p>
      </div>
      {/*
        One persistent live region: it exists before its text changes, so screen
        readers announce the result (the previous two conditionally mounted
        regions were not announced). The spinner is decorative (#300).
      */}
      <p
        ref={estadoRef}
        role="status"
        aria-atomic="true"
        tabIndex={-1}
        data-testid={enCurso && busy ? "selector-agregando" : agregado ? "selector-agregado" : undefined}
        className={`flex items-center gap-2 text-[14px] font-semibold ${
          enCurso && busy
            ? "rounded-md bg-surface-cloud-subtle px-3 py-2 text-text-primary"
            : agregado
              ? "rounded-md bg-success-background px-3 py-2 text-success-strong"
              : ""
        }`}
      >
        {enCurso && busy && (
          <>
            <span
              aria-hidden="true"
              className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-border-default border-t-action-primary motion-reduce:animate-none"
            />
            Agregando al carrito…
          </>
        )}
        {agregado && !enCurso && (
          <>
            <span aria-hidden="true">✓</span>
            Agregado al carrito
          </>
        )}
      </p>
      <fieldset disabled={busy || enviado} aria-busy={busy} className="flex flex-col gap-3">
        {atributos.map((atributo) => (
          <SelectorVariante
            key={atributo}
            atributo={ETIQUETA_ATRIBUTO[atributo] ?? atributo}
            opciones={opcionesDeAtributo(producto, atributo, seleccion)}
            agotadas={opcionesAgotadas(variantes, atributo, seleccion)}
            valor={seleccion[atributo] ?? "Elige"}
            onChange={(v) => elegir(atributo, v)}
          />
        ))}
      </fieldset>
    </div>
  );
}

/** Container: FORMULARIO REGISTRO opens the global auth modal on its sign-up tab. */
export function FormularioRegistroChat() {
  const cliente = useChatStore((s) => s.cliente);
  const abrirRegistro = useChatStore((s) => s.abrirRegistro);
  if (cliente) return null;
  return (
    <div data-testid="bloque-formulario-registro">
      <FormularioGenerico titulo="Crea tu cuenta" etiqueta="CREAR CUENTA" onSubmit={abrirRegistro}>
        <p className="text-[13px] text-text-secondary">
          Necesitas una cuenta para comprar. El registro toma un minuto.
        </p>
      </FormularioGenerico>
    </div>
  );
}
