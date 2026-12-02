"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { PASSWORD_MIN, passwordHint } from "@/lib/validation/auth";
import { TurnstileWidget } from "./turnstile-widget";

async function readError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: { message?: string; details?: { path: string; message: string }[] } };
    if (response.status === 400 && body.error?.details?.length) {
      return body.error.details.map((d) => d.message).join(" ");
    }
    return body.error?.message ?? "Something went wrong. Please try again.";
  } catch {
    return "Something went wrong. Please try again.";
  }
}

export function SignUpForm({ next, googleEnabled }: { next: string; googleEnabled: boolean }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

  const hint = passwordHint(password);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);

    const response = await fetch("/api/auth/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        email,
        password,
        ...(turnstileToken ? { turnstileToken } : {}),
      }),
    });
    if (!response.ok) {
      setError(await readError(response));
      setPending(false);
      return;
    }

    // Account created — sign straight in.
    const result = await signIn("credentials", { email, password, redirect: false });
    if (result?.error) {
      router.replace(`/login${next !== "/dashboard" ? `?next=${encodeURIComponent(next)}` : ""}`);
      return;
    }
    router.replace(next);
    router.refresh();
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight text-ink">Create your account</h1>
      <p className="mt-1 text-sm text-ink-muted">Free to start. No card needed.</p>

      {googleEnabled && (
        <>
          <button
            type="button"
            className="btn btn-secondary mt-6 w-full"
            onClick={() => signIn("google", { callbackUrl: next })}
          >
            Continue with Google
          </button>
          <div className="my-5 flex items-center gap-3 text-xs text-ink-faint" aria-hidden>
            <span className="h-px flex-1 bg-line" />
            or with email
            <span className="h-px flex-1 bg-line" />
          </div>
        </>
      )}

      <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
        <div>
          <label htmlFor="name" className="field-label">
            Full name
          </label>
          <input
            id="name"
            type="text"
            autoComplete="name"
            required
            className="field-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="email" className="field-label">
            Email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            required
            className="field-input"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="password" className="field-label">
            Password
          </label>
          <input
            id="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={PASSWORD_MIN}
            className="field-input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-describedby={hint ? "password-hint" : undefined}
            aria-invalid={error ? true : undefined}
          />
          {hint && (
            <p id="password-hint" className="mt-1.5 text-xs text-ink-muted">
              {hint}
            </p>
          )}
        </div>

        <TurnstileWidget siteKey={turnstileSiteKey} onToken={setTurnstileToken} />

        <p role="alert" aria-live="polite" className="min-h-5 text-sm text-danger">
          {error}
        </p>

        <button type="submit" className="btn btn-primary w-full" disabled={pending}>
          {pending ? "Creating account…" : "Create account"}
        </button>
      </form>

      <p className="mt-6 text-sm text-ink-muted">
        Already have an account?{" "}
        <Link href={`/login${next !== "/dashboard" ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-medium text-accent">
          Sign in
        </Link>
      </p>
    </div>
  );
}
