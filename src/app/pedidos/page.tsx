import { AppShell } from "@/shared/ui/shell/AppShell";
import { AuthGuard } from "@/shared/auth/AuthGuard";
import { PedidosContent } from "./PedidosContent";

export default function PedidosRoute() {
  return (
    <AppShell initialScreen="pedidos">
      <AuthGuard>
        <PedidosContent />
      </AuthGuard>
    </AppShell>
  );
}
