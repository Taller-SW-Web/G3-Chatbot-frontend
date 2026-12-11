import { redirect } from "next/navigation";
import { AppShell } from "@/shared/ui/shell/AppShell";
import { AuthGuard } from "@/shared/auth/AuthGuard";
import { RUTA_HISTORIAL_INICIAL, tabHistorialDeRuta } from "@/modules/mod-orders/public";
import { PedidosContent } from "../PedidosContent";

/**
 * `/pedidos/[tab]`: abre el historial directo en la pestaña (links desde el chat).
 * Una pestaña desconocida cae en la pestaña por defecto, nunca en un error.
 */
export default async function PedidosTabRoute({
  params,
}: {
  params: Promise<{ tab: string }>;
}) {
  const { tab } = await params;
  const initialTab = tabHistorialDeRuta(tab);
  if (!initialTab) redirect(RUTA_HISTORIAL_INICIAL);

  return (
    <AppShell initialScreen="pedidos">
      <AuthGuard>
        <PedidosContent initialTab={initialTab} />
      </AuthGuard>
    </AppShell>
  );
}
