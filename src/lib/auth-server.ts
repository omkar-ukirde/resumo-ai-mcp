import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Session } from "next-auth";
import { auth } from "@/auth";
import { Role } from "@/generated/prisma/enums";
import { forbidden, unauthorized } from "@/lib/api/http";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
};

type SessionUserRecord = NonNullable<Session["user"]>;

function toSessionUser(user: SessionUserRecord): SessionUser {
  return { id: user.id, name: user.name ?? "", email: user.email ?? "", role: user.role ?? "USER" };
}

function loginPath(next: string | null) {
  return next ? `/login?next=${encodeURIComponent(next)}` : "/login";
}

/**
 * Data Access Layer.
 *
 * Pages call `getCurrentUser()` (redirects to /login when signed out); route handlers call
 * `requireUser()` (401). Every query in the app takes the returned `userId` — never an id from
 * the request — so one user can never read another's data.
 */
export async function getCurrentUser(): Promise<SessionUser> {
  "use cache: private";
  const session = await auth();
  if (!session?.user?.id) {
    redirect(loginPath((await headers()).get("x-current-path")));
  }
  return toSessionUser(session.user);
}

/** For route handlers and server actions: null when signed out. */
export async function getAuthUser(): Promise<SessionUser | null> {
  const session = await auth();
  return session?.user?.id ? toSessionUser(session.user) : null;
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getAuthUser();
  if (!user) throw unauthorized();
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "ADMIN") throw forbidden("Admins only.");
  return user;
}
