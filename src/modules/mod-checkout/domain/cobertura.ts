/**
 * Aviso de cobertura del checkout (SPEC-12 · RN-CHK-06): se muestra bajo la
 * dirección y bloquea el pago cuando Despacho no cubre el distrito elegido.
 */
export function mensajeSinCobertura(distrito?: string | null): string {
  const nombre = (distrito ?? "").trim();
  return nombre
    ? `Aún no llegamos a ${nombre}. Prueba con otro distrito.`
    : "Aún no llegamos a ese distrito. Prueba con otro distrito.";
}
