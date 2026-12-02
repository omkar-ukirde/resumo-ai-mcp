import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic route protection only (proxy runs on the edge and cannot hit the database).
 * Real authorization happens in the Data Access Layer (`src/lib/auth-server.ts`) and in every
 * query, which are the source of truth.
 */

const PROTECTED_PREFIXES = ["/dashboard", "/resumes", "/import", "/settings", "/admin"];
const SIGN_IN_PAGES = new Set(["/login", "/signup"]);
const SESSION_COOKIES = ["authjs.session-token", "__Secure-authjs.session-token"];

export default function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const signedIn = SESSION_COOKIES.some((name) => Boolean(request.cookies.get(name)?.value));

  // Lets server code send the user back to where they were after signing in.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-current-path", pathname);

  const isProtected = PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (isProtected && !signedIn) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  if (SIGN_IN_PAGES.has(pathname) && signedIn) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  // Everything except the API (route handlers check auth themselves) and static assets.
  matcher: ["/((?!api|_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|woff2?)$).*)"],
};
