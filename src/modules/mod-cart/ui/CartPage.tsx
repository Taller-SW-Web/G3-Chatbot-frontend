"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { TrashIcon, MinusIcon, PlusIcon } from "@/shared/ui/icons";
import { BloqueError } from "@/shared/ui/BloqueError";
import { useChatStore } from "@/shared/auth/chatStore";
import { useCarrito } from "@/modules/mod-cart/application/useCarrito";
import { conversacionParaCarrito } from "@/modules/mod-cart/domain/utils/conversacionParaCarrito";
import { ProductImage } from "@/modules/mod-catalog/public";
import { container } from "@/shared/di/container";
import { problemCode, problemField } from "@/shared/api/httpError";
import { mensajeCarrito } from "@/modules/mod-cart/application/errors/carritoMensajes";
import { mensajeCupon } from "@/modules/mod-cart/application/errors/cuponMensajes";
import { actualizarCantidadCarritoUseCase } from "@/modules/mod-cart/application/actualizarCantidadCarritoUseCase";
import { quitarDelCarritoUseCase } from "@/modules/mod-cart/application/quitarDelCarritoUseCase";
import { vaciarCarritoUseCase } from "@/modules/mod-cart/application/vaciarCarritoUseCase";
import { agregarProductoAlCarritoUseCase } from "@/modules/mod-cart/application/agregarProductoAlCarritoUseCase";
import { aplicarCuponUseCase } from "@/modules/mod-cart/application/aplicarCuponUseCase";
import { quitarCuponUseCase } from "@/modules/mod-cart/application/quitarCuponUseCase";
import type { CarritoBackend } from "@/modules/mod-cart/ports/carritoPort";
import { CartDiscounts } from "@/modules/mod-cart/ui/CartDiscounts";
import { PriceTag } from "@/modules/mod-catalog/public";
import { parseAmount } from "@/modules/mod-catalog/public";
import { parseCartDiscounts } from "@/modules/mod-cart/domain/utils/cartDiscounts";
import { desglosePrecioLinea } from "@/modules/mod-cart/domain/utils/precioLinea";
import { sanitize } from "@/shared/security/sanitize";

function CarritoVacio() {
  return (
    <div className="p-4" data-testid="carrito-vacio">
      <p className="text-sm text-text-secondary text-center py-8">
        Tu carrito está vacío. Prueba con Ver ofertas o Buscar productos.
      </p>
    </div>
  );
}

/**
 * `/carrito`: líneas con datos reales del backend (SPEC-10, SPEC-11).
 * Fuente de verdad: `GET /carrito` (precios, stock y totales recalculados).
 * El badge del header lo sincroniza `useCarrito` (count/subtotal), compartido.
 *
 * `initialVacio` llega del servidor: sin cookie de carrito no hay nada que
 * consultar y el estado vacío se pinta en el primer HTML, sin esperar a la
 * hidratación (LCP de `/carrito`, #164). Con cookie se mantiene el skeleton
 * hasta que `GET /carrito` confirma las líneas.
 */
export function CartPage({
  conversacionId,
  initialVacio = false,
}: {
  conversacionId?: string;
  initialVacio?: boolean;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const cliente = useChatStore((s) => s.cliente);
  const setAccionPendiente = useChatStore((s) => s.setAccionPendiente);
  const setAuthOpen = useChatStore((s) => s.setAuthOpen);
  const setUltimaConversacionId = useChatStore((s) => s.setUltimaConversacionId);
  // La conversación la resuelve `useCarrito` (store); la prop es solo un override
  // opcional. Las mutaciones usan la MISMA conversación que el GET.
  const { query: carritoQuery, queryKey, conversacion } = useCarrito();
  const conv = conversacionParaCarrito(conversacionId, Boolean(cliente)) ??
    conversacionParaCarrito(conversacion, Boolean(cliente));

  const [deshacer, setDeshacer] = useState<{ sku: string; cantidad: number; nombre: string } | null>(null);
  const [confirmarVaciar, setConfirmarVaciar] = useState(false);
  const [codigoCupon, setCodigoCupon] = useState("");
  const [avisoCupon, setAvisoCupon] = useState<string | null>(null);
  const [reemplazo, setReemplazo] = useState<{ codigo: string; actual: string } | null>(null);
  const [avisoTope, setAvisoTope] = useState(false);

  const carrito: CarritoBackend | undefined = carritoQuery.data;

  // Si la ruta trae la conversación (UUID real), ubica el carrito anónimo.
  useEffect(() => {
    const id = conversacionParaCarrito(conversacionId);
    if (id) setUltimaConversacionId(id);
  }, [conversacionId, setUltimaConversacionId]);

  // Deshacer expira a los 10 s (SPEC-11).
  useEffect(() => {
    if (!deshacer) return;
    const t = setTimeout(() => setDeshacer(null), 10000);
    return () => clearTimeout(t);
  }, [deshacer]);

  function invalidar() {
    void queryClient.invalidateQueries({ queryKey: ["carrito"] });
  }

  const cambiarCantidad = useMutation({
    mutationFn: (input: { itemId: string; cantidad: number }) =>
      actualizarCantidadCarritoUseCase(container.carrito, { ...input, conversacionId: conv }),
    onSuccess: (data) => {
      setDeshacer(null);
      setAvisoTope(false);
      // La respuesta del PATCH ya trae el carrito recalculado: se usa de inmediato.
      queryClient.setQueryData(queryKey, data);
      invalidar();
    },
  });

  const quitar = useMutation({
    mutationFn: (input: { itemId: string; sku: string; cantidad: number; nombre: string }) =>
      quitarDelCarritoUseCase(container.carrito, { itemId: input.itemId, conversacionId: conv }).then((r) => ({
        ...r,
        borrada: input,
      })),
    onSuccess: ({ borrada }) => {
      setDeshacer({ sku: borrada.sku, cantidad: borrada.cantidad, nombre: borrada.nombre });
      setAvisoTope(false);
      invalidar();
    },
  });

  const vaciar = useMutation({
    mutationFn: () => vaciarCarritoUseCase(container.carrito, conv),
    onSuccess: () => {
      setConfirmarVaciar(false);
      invalidar();
    },
  });

  const reagregar = useMutation({
    mutationFn: (input: { sku: string; cantidad: number }) =>
      agregarProductoAlCarritoUseCase(container.carrito, { ...input, conversacionId: conv }),
    onSuccess: (data) => {
      setDeshacer(null);
      if (data.carrito) queryClient.setQueryData(queryKey, data.carrito);
      invalidar();
    },
  });

  const aplicarCupon = useMutation({
    mutationFn: (input: { codigo: string; confirmarReemplazo?: boolean }) =>
      aplicarCuponUseCase(container.carrito, input.codigo, input.confirmarReemplazo ?? false),
    onSuccess: (data) => {
      // La respuesta ya trae el carrito recalculado con el descuento.
      queryClient.setQueryData(queryKey, data.carrito);
      invalidar();
      setCodigoCupon("");
      setAvisoCupon(null);
      setReemplazo(null);
    },
    onError: (error, input) => {
      if (problemCode(error) === "REQUIERE_CONFIRMACION_REEMPLAZO") {
        setReemplazo({
          codigo: input.codigo,
          actual: problemField(error, "cuponActual") ?? "otro",
        });
        setAvisoCupon(null);
        return;
      }
      setAvisoCupon(mensajeCupon(error));
    },
  });

  const quitarCupon = useMutation({
    mutationFn: () => quitarCuponUseCase(container.carrito),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKey, data.carrito);
      invalidar();
      setAvisoCupon(null);
      setReemplazo(null);
    },
    onError: (error) => setAvisoCupon(mensajeCupon(error)),
  });

  const lineas = carrito?.lineas ?? [];
  const lineasDisponibles = lineas.filter((l) => l.disponible);
  const tieneLineasDisponibles = lineasDisponibles.length > 0;
  const promocionesOk = carrito?.promociones_ok !== false;

  // SPEC-11 / SPEC-14: el checkout solo se bloquea si no hay NINGUNA línea disponible,
  // si el carrito está vacío o si las promociones fallan. Las líneas no disponibles se excluyen.
  const puedePagar = Boolean(
    carrito &&
      lineas.length > 0 &&
      promocionesOk &&
      tieneLineasDisponibles
  );

  let motivoBloqueo = "";
  if (!carrito || carritoQuery.isLoading) {
    motivoBloqueo = "";
  } else if (lineas.length === 0) {
    motivoBloqueo = "Tu carrito está vacío.";
  } else if (!promocionesOk) {
    motivoBloqueo = "No pudimos calcular promociones en este momento.";
  } else if (!tieneLineasDisponibles) {
    const todosAgotados = lineas.every((l) => l.nota?.toLowerCase().includes("agotad"));
    motivoBloqueo = todosAgotados
      ? "Los productos de tu carrito están agotados."
      : "Los productos de tu carrito ya no están disponibles.";
  }

  function irAPagar() {
    if (!puedePagar) return;
    if (!cliente) {
      setAccionPendiente("/checkout");
      setAuthOpen(true);
      return;
    }
    // El correo de la cuenta es el contacto verificado: el celular es opcional.
    router.push("/checkout");
  }

  const errorCode =
    problemCode(carritoQuery.error) ??
    problemCode(cambiarCantidad.error) ??
    problemCode(quitar.error) ??
    problemCode(vaciar.error) ??
    problemCode(reagregar.error);
  const hayError = Boolean(
    carritoQuery.error || cambiarCantidad.error || quitar.error || vaciar.error || reagregar.error
  );
  const errorTexto = hayError ? mensajeCarrito(errorCode) : null;

  if (initialVacio && (!carrito || carrito.lineas.length === 0)) {
    // El HTML del servidor ya trae este nodo: mantenerlo evita que la
    // re-renderización del carrito vacío cree un LCP nuevo tras hidratar.
    return <CarritoVacio />;
  }

  if (carritoQuery.isPending) {
    // Shell renderizado en servidor: totales, CTA y mensaje de carga pintan en
    // el primer render. Antes, el LCP de `/carrito` era el estado vacío que
    // aparecía recién tras hidratar y resolver `GET /carrito` (issue #164).
    return (
      <div className="flex flex-col min-h-full" data-testid="cart-page" aria-busy="true">
        <div className="p-4 flex flex-col gap-3 flex-1">
          <div role="status" aria-label="Cargando carrito" className="rounded-md bg-white border border-border-default p-4 flex flex-col gap-2">
            <p className="sr-only">Cargando carrito…</p>
            <p className="font-heading text-[15px] uppercase text-text-primary">Preparando tu carrito</p>
            <p className="text-[13px] text-text-secondary">
              Estamos consultando tus productos, precios y stock. En un momento verás el
              detalle y podrás continuar con el pago.
            </p>
            <div className="flex flex-col gap-3 pt-1" aria-hidden>
              {[1, 2].map((n) => (
                <div key={n} className="rounded-md bg-surface-cloud border border-border-default p-3 flex gap-3">
                  <div className="w-16 h-16 shrink-0 rounded-md shimmer" />
                  <div className="flex-1 min-w-0 flex flex-col gap-2">
                    <div className="h-4 w-3/4 rounded shimmer" />
                    <div className="h-3 w-1/3 rounded shimmer" />
                    <div className="h-4 w-20 rounded shimmer" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="border-t border-border-default p-4 flex flex-col gap-2 bg-white sticky bottom-0">
          <div className="flex justify-between items-center text-sm">
            <span className="text-text-secondary">Subtotal</span>
            <span aria-hidden className="h-4 w-20 rounded shimmer" />
          </div>
          <span aria-hidden className="h-4 w-28 rounded shimmer" />
          <div className="flex justify-between items-center text-sm">
            <span className="text-text-secondary">Total</span>
            <span aria-hidden className="h-5 w-24 rounded shimmer" />
          </div>
          <button
            type="button"
            disabled
            aria-disabled="true"
            data-testid="btn-ir-a-pagar"
            className="wf-btn py-3.5 text-sm font-bold tracking-wide bg-action-primary text-surface-ink disabled:opacity-50 disabled:cursor-not-allowed"
          >
            IR A PAGAR
          </button>
          <p className="text-[12px] text-text-secondary text-center">Cargando totales…</p>
        </div>
      </div>
    );
  }

  if (carritoQuery.isError && !carrito) {
    // "Vacío" solo cuando de verdad no hay carrito que mostrar; el resto es error.
    const sinCarrito = errorCode === "REQUIERE_SESION" || errorCode === "RECURSO_NO_ENCONTRADO";
    if (sinCarrito) {
      return <CarritoVacio />;
    }
    return (
      <div className="p-4">
        <BloqueError
          code={errorCode ?? "ERROR"}
          mensaje={errorTexto ?? "No se pudo cargar el carrito."}
          onRetry={() => carritoQuery.refetch()}
        />
      </div>
    );
  }

  const pendientes = cambiarCantidad.isPending || quitar.isPending || vaciar.isPending || reagregar.isPending;
  const cuponAplicado = parseCartDiscounts(carrito?.descuentos).items.find((d) =>
    d.name.startsWith("Cupón ")
  );

  return (
    <div className="flex flex-col min-h-full" data-testid="cart-page">
      <div className="p-4 flex flex-col gap-3 flex-1">
        {errorTexto && (
          <div role="alert" aria-live="assertive" className="rounded-md bg-error-soft border border-error-default px-3 py-2.5 text-[13px]">
            {errorTexto}{" "}
            <button onClick={() => { cambiarCantidad.reset(); quitar.reset(); vaciar.reset(); reagregar.reset(); carritoQuery.refetch(); }} className="underline font-bold">
              Reintentar
            </button>
          </div>
        )}
        {lineas.map((it) => {
          // Mismo criterio que el bloque CARRITO del chat; sin campos nuevos cae a `precio`.
          const { precioFinal, precioRegular, ahorroPct, esOferta } = desglosePrecioLinea(it);
          const enTope = it.cantidad >= 10;
          // El "+" sigue siendo focusable en el tope (`aria-disabled`) para poder
          // explicar el límite al intentar pulsarlo; `disabled` nativo solo cuando
          // la mutación está en curso o el producto no está disponible.
          const bloqueado = pendientes || !it.disponible || enTope;
          return (
            <div
              key={it.item_id}
              data-testid="linea-carrito"
              className="rounded-md bg-white border border-border-default p-3 flex gap-3 wf-card"
            >
              <ProductImage src={it.imagen} alt={it.nombre} className="w-20 h-20 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-heading text-[15px] uppercase leading-tight truncate text-text-primary">
                      {sanitize(it.nombre)}
                    </p>
                    {it.variante && <p className="text-[12px] text-text-secondary">{sanitize(it.variante)}</p>}
                    <div className="text-[13px] text-text-secondary mt-1">
                      <PriceTag
                        price={precioFinal}
                        regularPrice={esOferta ? precioRegular : undefined}
                        offerPrice={esOferta ? precioFinal : undefined}
                        savingsPct={esOferta ? ahorroPct ?? undefined : undefined}
                        offerValidUntil={esOferta ? it.oferta_hasta ?? undefined : undefined}
                      />
                    </div>
                    {!it.disponible && (
                      <p data-testid="linea-no-disponible" className="text-[12px] font-bold text-error-default">
                        {it.nota?.toLowerCase().includes("agotad") ? "Agotado" : "Ya no disponible"}
                      </p>
                    )}
                    {it.nota && <p className="text-[12px] text-text-secondary">{sanitize(it.nota)}</p>}
                  </div>
                  <button
                    aria-label={`Quitar ${it.nombre}`}
                    data-testid={`btn-quitar-${it.item_id}`}
                    disabled={pendientes}
                    onClick={() => quitar.mutate({ itemId: it.item_id, sku: it.sku, cantidad: it.cantidad, nombre: it.nombre })}
                    className="w-8 h-8 shrink-0 wf-btn flex items-center justify-center bg-white border border-border-default text-text-secondary disabled:opacity-60"
                  >
                    <TrashIcon size={16} />
                  </button>
                </div>
                <div className="flex items-center gap-3 mt-2">
                  <button
                    aria-label={`Disminuir cantidad de ${it.nombre}`}
                    disabled={pendientes}
                    onClick={() => {
                      setAvisoTope(false);
                      if (it.cantidad <= 1) {
                        quitar.mutate({ itemId: it.item_id, sku: it.sku, cantidad: it.cantidad, nombre: it.nombre });
                      } else {
                        cambiarCantidad.mutate({ itemId: it.item_id, cantidad: it.cantidad - 1 });
                      }
                    }}
                    className="w-7 h-7 wf-btn flex items-center justify-center bg-surface-cloud border border-border-default disabled:opacity-60"
                  >
                    <MinusIcon size={16} />
                  </button>
                  <span className="text-sm font-bold w-4 text-center tabular-nums" data-testid={`cantidad-${it.item_id}`}>
                    {it.cantidad}
                  </span>
                  <button
                    type="button"
                    aria-label={`Aumentar cantidad de ${it.nombre}`}
                    aria-disabled={bloqueado ? "true" : undefined}
                    aria-describedby={enTope ? "ayuda-maximo-unidades" : undefined}
                    disabled={pendientes || !it.disponible}
                    onClick={() => {
                      if (enTope) {
                        setAvisoTope(true);
                        return;
                      }
                      setAvisoTope(false);
                      cambiarCantidad.mutate({ itemId: it.item_id, cantidad: Math.min(10, it.cantidad + 1) });
                    }}
                    className={`w-7 h-7 wf-btn flex items-center justify-center border ${
                      bloqueado
                        ? "bg-surface-cloud-subtle border-text-disabled text-text-secondary cursor-not-allowed"
                        : "bg-surface-cloud border-border-default text-text-primary"
                    }`}
                  >
                    <PlusIcon size={16} />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
        {lineas.length === 0 && (
          <p className="text-sm text-text-secondary text-center py-8">
            Tu carrito está vacío. Prueba con Ver ofertas o Buscar productos.
          </p>
        )}
        {cliente && lineas.length > 0 && (
          <div
            className="rounded-md bg-white border border-border-default p-3 flex flex-col gap-2"
            data-testid="cupon-carrito"
          >
            <p className="font-heading text-[15px] uppercase">Cupón de descuento</p>
            {cuponAplicado ? (
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13px] text-text-secondary">
                  Aplicado · ahorras S/ {cuponAplicado.amount.toFixed(2)}
                </p>
                <button
                  type="button"
                  onClick={() => quitarCupon.mutate()}
                  disabled={quitarCupon.isPending || pendientes}
                  className="text-[12px] font-semibold underline disabled:opacity-60"
                >
                  {quitarCupon.isPending ? "Quitando…" : "Quitar cupón"}
                </button>
              </div>
            ) : reemplazo ? (
              <div
                role="alertdialog"
                aria-label="Confirmar reemplazo de cupón"
                className="flex flex-col gap-2"
              >
                <p className="text-[13px]">
                  Ya tienes el cupón {reemplazo.actual}. ¿Reemplazarlo por {reemplazo.codigo}?
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setReemplazo(null)}
                    className="wf-btn py-2 text-[12px] font-bold bg-white border border-border-default"
                  >
                    CANCELAR
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      aplicarCupon.mutate({
                        codigo: reemplazo.codigo,
                        confirmarReemplazo: true,
                      })
                    }
                    disabled={aplicarCupon.isPending}
                    className="wf-btn py-2 text-[12px] font-bold bg-action-primary text-surface-ink disabled:opacity-60"
                  >
                    {aplicarCupon.isPending ? "REEMPLAZANDO…" : "REEMPLAZAR"}
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const codigo = codigoCupon.trim();
                  if (codigo) aplicarCupon.mutate({ codigo });
                }}
                className="flex gap-2"
              >
                <input
                  value={codigoCupon}
                  onChange={(e) => setCodigoCupon(e.target.value)}
                  maxLength={40}
                  aria-label="Código de cupón"
                  placeholder="Código de cupón"
                  className="flex-1 wf-input px-3 py-2.5 text-sm uppercase outline-none"
                />
                <button
                  type="submit"
                  disabled={aplicarCupon.isPending || !codigoCupon.trim()}
                  className="wf-btn px-4 py-2.5 text-[12px] font-bold bg-surface-ink text-text-inverse disabled:opacity-60"
                >
                  {aplicarCupon.isPending ? "APLICANDO…" : "APLICAR"}
                </button>
              </form>
            )}
            {avisoCupon && (
              <p role="alert" className="text-[12px] text-error-default">
                {avisoCupon}
              </p>
            )}
          </div>
        )}
        {lineas.length > 0 && !confirmarVaciar && (
          <button
            onClick={() => setConfirmarVaciar(true)}
            data-testid="btn-vaciar"
            className="text-[12px] font-semibold underline text-text-secondary self-center"
          >
            Vaciar carrito
          </button>
        )}
        {confirmarVaciar && (
          <div role="alertdialog" aria-label="Confirmar vaciar carrito" className="rounded-md bg-white border border-border-default p-3 flex flex-col gap-2">
            <p className="text-[13px]">¿Vaciar todo el carrito? Esta acción no se puede deshacer.</p>
            <div className="grid grid-cols-2 gap-2">
              <button autoFocus onClick={() => setConfirmarVaciar(false)} className="wf-btn py-2 text-[12px] font-bold bg-white border border-border-default">
                CANCELAR
              </button>
              <button
                onClick={() => vaciar.mutate()}
                disabled={vaciar.isPending}
                data-testid="btn-confirmar-vaciar"
                className="wf-btn py-2 text-[12px] font-bold bg-error-default text-white disabled:opacity-60"
              >
                {vaciar.isPending ? "VACIANDO…" : "SÍ, VACIAR"}
              </button>
            </div>
          </div>
        )}
        {deshacer && (
          <div className="toast-in rounded-md bg-surface-ink text-text-inverse px-3 py-2.5 flex items-center justify-between text-[13px] shadow-lg" role="status">
            <span>Producto eliminado.</span>
            <button
              onClick={() => reagregar.mutate({ sku: deshacer.sku, cantidad: Math.min(10, deshacer.cantidad) })}
              className="font-bold underline"
              data-testid="btn-deshacer"
            >
              Deshacer
            </button>
          </div>
        )}
        {(carrito?.avisos ?? []).map((aviso, i) => (
          <p key={i} role="status" className="text-[12px] text-text-secondary">
            {sanitize(aviso)}
          </p>
        ))}
        {carrito && !carrito.promociones_ok && carrito.lineas.length > 0 && (
          <p role="status" className="text-[12px] text-warning-default">
            No pudimos calcular promociones en este momento. El checkout queda bloqueado hasta calcular promociones.
          </p>
        )}
        <p
          id="ayuda-maximo-unidades"
          role="status"
          aria-live="polite"
          data-testid="aviso-tope"
          className="text-[13px] font-medium text-text-secondary"
        >
          {avisoTope ? "Máximo 10 unidades por producto." : "El máximo por producto es 10 unidades."}
        </p>
      </div>
      <div className="border-t border-border-default p-4 flex flex-col gap-2 bg-white sticky bottom-0">
        <div className="flex justify-between items-center text-sm">
          <span className="text-text-secondary">Subtotal</span>
          <span className="font-semibold text-text-primary"><PriceTag price={parseAmount(carrito?.subtotal)} /></span>
        </div>
        <CartDiscounts value={carrito?.descuentos} />
        <div className="flex justify-between items-center text-sm">
          <span className="text-text-secondary">Total</span>
          <span className="font-heading text-[20px] text-text-primary"><PriceTag price={parseAmount(carrito?.total)} /></span>
        </div>
        <button
          onClick={irAPagar}
          disabled={!puedePagar}
          aria-describedby={!puedePagar && motivoBloqueo ? "motivo-bloqueo-pago" : undefined}
          data-testid="btn-ir-a-pagar"
          className="wf-btn py-3.5 text-sm font-bold tracking-wide bg-action-primary text-surface-ink hover:bg-action-primary-hover disabled:opacity-50 disabled:cursor-not-allowed"
        >
          IR A PAGAR
        </button>
        {!puedePagar && motivoBloqueo && (
          <p id="motivo-bloqueo-pago" role="status" className="text-[12px] text-text-secondary text-center">
            {motivoBloqueo}
          </p>
        )}
        {puedePagar && lineas.some((l) => !l.disponible) && (
          <p role="status" className="text-[12px] text-text-secondary text-center">
            Los productos no disponibles quedan excluidos del pago.
          </p>
        )}
      </div>
    </div>
  );
}
