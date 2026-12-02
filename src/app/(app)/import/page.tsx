import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth-server";
import { ImportFlow } from "./import-flow";

export const metadata = { title: "Import resume or LinkedIn" };

export default function ImportPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-ink-muted" aria-busy>Loading import…</div>}>
      <ImportGate />
    </Suspense>
  );
}

async function ImportGate() {
  await getCurrentUser();
  return <ImportFlow />;
}
