import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth-server";
import { listProvidersAdmin, listRoutesAdmin } from "@/lib/ai/admin-service";
import { getAdminUsageSummary } from "@/lib/ai/usage";
import { AdminConsole } from "./admin-console";

export const metadata = { title: "AI Gateway" };

export default function AdminPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-ink-muted" aria-busy>Loading AI Gateway…</div>}>
      <AdminContent />
    </Suspense>
  );
}

async function AdminContent() {
  const user = await getCurrentUser();
  if (user.role !== "ADMIN") {
    redirect("/dashboard");
  }

  const [providers, routes, usage] = await Promise.all([
    listProvidersAdmin(),
    listRoutesAdmin(),
    getAdminUsageSummary(30),
  ]);

  return <AdminConsole initialProviders={providers} initialRoutes={routes} initialUsage={usage} />;
}
