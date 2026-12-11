import Link from "next/link";

/**
 * Enlaces legales del pie del home. Visibles sin sesión y alcanzables con
 * Tab (frontend#241, frontend#242); el último tramo del orden de tabulación
 * queda dentro de la página en vez de saltar al chrome del navegador.
 */
export function LegalLinks({ className = "" }: { className?: string }) {
  return (
    <nav aria-label="Enlaces legales" className={`shrink-0 ${className}`}>
      <div className="mx-auto flex w-full max-w-app flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-2 text-[12px] text-text-secondary">
        <Link href="/terminos" className="rounded-xs underline underline-offset-2 hover:text-text-primary">
          Términos y condiciones
        </Link>
        <span aria-hidden className="text-border-default">·</span>
        <Link href="/privacidad" className="rounded-xs underline underline-offset-2 hover:text-text-primary">
          Política de privacidad
        </Link>
      </div>
    </nav>
  );
}
