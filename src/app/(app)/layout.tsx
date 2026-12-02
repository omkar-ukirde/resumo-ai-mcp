import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth-server";
import { AppFrame } from "./app-frame";

/**
 * The shell reads the session, so it sits behind a Suspense boundary (Cache Components).
 * Pages inside render into {children} and do their own data loading the same way.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <Frame>{children}</Frame>
    </Suspense>
  );
}

async function Frame({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  return <AppFrame user={user}>{children}</AppFrame>;
}

function ShellSkeleton() {
  return (
    <div className="min-h-screen animate-pulse bg-paper" aria-busy>
      <div className="hidden h-full min-h-screen w-[236px] border-r border-line bg-surface lg:block" />
    </div>
  );
}
