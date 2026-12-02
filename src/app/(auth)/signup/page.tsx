import { Suspense } from "react";
import { isGoogleEnabled } from "@/auth";
import { safeNextPath } from "@/lib/safe-next";
import { SignUpForm } from "./signup-form";

export const metadata = { title: "Create your account" };

export default function SignUpPage(props: PageProps<"/signup">) {
  return (
    <Suspense fallback={<div className="h-96" aria-hidden />}>
      <SignUpInner next={props.searchParams} />
    </Suspense>
  );
}

// searchParams is runtime data, so it is read inside the Suspense boundary (Cache Components).
async function SignUpInner({ next }: { next: Promise<{ next?: string | string[] }> }) {
  const { next: value } = await next;
  return <SignUpForm next={safeNextPath(value)} googleEnabled={isGoogleEnabled()} />;
}
