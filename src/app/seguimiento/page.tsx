import { Suspense } from "react";
import { AppShell } from "@/shared/ui/shell/AppShell";
import { AuthGuard } from "@/shared/auth/AuthGuard";
import { SeguimientoContent } from "./SeguimientoContent";

export default function SeguimientoRoute() {
  return (
    <AppShell initialScreen="seguimiento">
      <AuthGuard>
        <Suspense fallback={<p className="p-6 text-[14px] text-text-secondary">Cargando seguimiento…</p>}>
          <SeguimientoContent />
        </Suspense>
      </AuthGuard>
    </AppShell>
  );
}
