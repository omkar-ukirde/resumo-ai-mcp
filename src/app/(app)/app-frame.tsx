"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import type { SessionUser } from "@/lib/auth-server";

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavLinks({ role, className }: { role: SessionUser["role"]; className?: string }) {
  const pathname = usePathname();
  const items = [
    { href: "/dashboard", label: "Resumes" },
    { href: "/import", label: "Import" },
    { href: "/settings", label: "Usage" },
    ...(role === "ADMIN" ? [{ href: "/admin", label: "AI Gateway" }] : []),
  ];
  return (
    <nav aria-label="Main" className={className}>
      {items.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-lg px-3 py-2 text-[15px] font-medium transition-colors ${
              active ? "bg-accent-soft text-accent" : "text-ink-muted hover:bg-surface-sunk hover:text-ink"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("") || "R";
}

function Avatar({ user, size = 36 }: { user: SessionUser; size?: number }) {
  return (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center rounded-full bg-accent-soft font-semibold text-accent"
      style={{ width: size, height: size, fontSize: size * 0.38 }}
    >
      {initialsOf(user.name || user.email)}
    </span>
  );
}

/** Avatar + name button that opens a small menu with the account email and sign-out. */
function AccountMenu({ user }: { user: SessionUser }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-surface-sunk"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <Avatar user={user} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-ink">{user.name || "Account"}</span>
          <span className="block truncate text-xs text-ink-faint">{user.email}</span>
        </span>
        <svg aria-hidden width="14" height="14" viewBox="0 0 16 16" fill="none" className={`shrink-0 text-ink-faint transition-transform ${open ? "rotate-180" : ""}`}>
          <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute bottom-full left-0 z-30 mb-2 w-full min-w-[200px] rounded-card border border-line bg-surface p-1.5 shadow-[0_8px_24px_-8px_rgba(21,24,26,0.25)]"
        >
          <p className="truncate px-3 py-1.5 text-xs text-ink-faint">{user.email}</p>
          <button
            type="button"
            role="menuitem"
            className="w-full rounded-md px-3 py-2 text-left text-sm text-ink hover:bg-surface-sunk"
            onClick={() => {
              void signOut({ callbackUrl: "/" }).then(() => router.refresh());
            }}
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}

export function AppFrame({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[236px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-screen flex-col border-r border-line bg-surface px-4 py-5 lg:flex">
        <Link href="/dashboard" className="px-3 text-[22px] font-semibold tracking-tight text-ink">
          Resumo
        </Link>
        <div className="mt-7">
          <NavLinks role={user.role} className="flex flex-col gap-1" />
        </div>
        <div className="mt-auto border-t border-line pt-3">
          <AccountMenu user={user} />
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-line bg-surface/95 px-4 backdrop-blur lg:hidden">
          <Link href="/dashboard" className="text-lg font-semibold tracking-tight text-ink">
            Resumo
          </Link>
          <div className="flex items-center gap-1">
            <NavLinks role={user.role} className="flex items-center gap-1 [&>a]:px-2.5 [&>a]:py-1.5 [&>a]:text-sm" />
            <AccountMenu user={user} />
          </div>
        </header>
        {children}
      </div>
    </div>
  );
}
