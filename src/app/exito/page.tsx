import { Suspense } from "react";
import { AppShell } from "@/shared/ui/shell/AppShell";
import { ExitoContent } from "./ExitoContent";

export default function ExitoRoute() {
  return (
    <AppShell initialScreen="exito">
      <Suspense fallback={<p className="p-6 text-[14px] text-text-secondary">Cargando pedido…</p>}>
        <ExitoContent />
      </Suspense>
    </AppShell>
  );
}
