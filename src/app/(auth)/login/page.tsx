import { Suspense } from "react";
import { isGoogleEnabled } from "@/auth";
import { safeNextPath } from "@/lib/safe-next";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in" };

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <Suspense fallback={<div className="h-72" aria-hidden />}>
      <LoginInner next={props.searchParams} />
    </Suspense>
  );
}

// searchParams is runtime data, so it is read inside the Suspense boundary (Cache Components).
async function LoginInner({ next }: { next: Promise<{ next?: string | string[] }> }) {
  const { next: value } = await next;
  return <LoginForm next={safeNextPath(value)} googleEnabled={isGoogleEnabled()} />;
}
