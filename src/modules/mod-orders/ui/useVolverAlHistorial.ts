"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { destinoVolverPedido, rutaHistorialPermitida } from "./orderHistoryTabs";

/**
 * Enlace "Volver a mis pedidos" del detalle y del seguimiento.
 *
 * - Si la pantalla se abrió desde el historial (`?volver=/pedidos/<tab>` válido)
 *   y existe una entrada previa, usa `router.back()` para restaurar el scroll
 *   y la pestaña exacta.
 * - Si es un enlace directo, una URL manipulada o no hay historial, navega a la
 *   pestaña lógica dentro de la app: nunca a `about:blank` ni a un sitio externo.
 */
export function useVolverAlHistorial(): () => void {
  const router = useRouter();
  const params = useSearchParams();
  const vinoDelHistorial = rutaHistorialPermitida(params.get("volver")) !== null;
  const destino = destinoVolverPedido(params);

  return () => {
    if (vinoDelHistorial && typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }
    router.push(destino);
  };
}
