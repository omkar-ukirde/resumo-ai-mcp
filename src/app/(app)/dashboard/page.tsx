import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth-server";

export const metadata = { title: "Your resumes" };

export default function DashboardPage() {
  return (
    <Suspense fallback={<div className="p-8" aria-busy />}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  await getCurrentUser();
  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-8 sm:px-8">
      <h1 className="text-2xl font-semibold tracking-tight text-ink">Your resumes</h1>
      <p className="mt-1 text-ink-muted">Your resume list will appear here.</p>
    </div>
  );
}
