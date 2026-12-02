import type { ReactNode } from "react";
import Link from "next/link";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-6 py-12">
      <Link
        href="/"
        className="mb-10 self-center text-[22px] font-semibold tracking-tight text-ink"
        aria-label="Resumo home"
      >
        Resumo
      </Link>
      <div className="rounded-card border border-line bg-surface p-6 shadow-[0_1px_2px_rgba(21,24,26,0.04),0_8px_24px_-12px_rgba(21,24,26,0.12)] sm:p-8">
        {children}
      </div>
      <p className="mt-6 text-center text-sm text-ink-faint">
        Resumo only writes from facts you provide. It never invents experience or numbers.
      </p>
    </main>
  );
}
