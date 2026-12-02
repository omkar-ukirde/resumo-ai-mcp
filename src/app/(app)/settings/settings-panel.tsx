"use client";

import { useState } from "react";
import { CheckCircle2, Mail, Sparkles } from "lucide-react";
import { McpConnectCard } from "@/components/mcp/mcp-connect-card";
import { apiFetch } from "@/lib/api/client";
import type { McpTokenView } from "@/lib/mcp/tokens";

type Props = {
  user: {
    name: string;
    email: string;
    role: string;
    emailVerified: string | null;
    createdAt: string | null;
  };
  usage: {
    resumesUsed: number;
    resumesLimit: number;
    aiUsed: number;
    aiLimit: number;
    aiResetAt: string;
  };
  recentCalls: Array<{
    id: string;
    task: string;
    provider: string | null;
    model: string;
    latencyMs: number;
    createdAt: string;
  }>;
  initialMcpTokens: McpTokenView[];
  verifiedParam: string | null;
};

export function SettingsPanel({ user, usage, recentCalls, initialMcpTokens, verifiedParam }: Props) {
  const [sending, setSending] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);
  const [devVerifyUrl, setDevVerifyUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const aiPct = Math.min(100, Math.round((usage.aiUsed / Math.max(1, usage.aiLimit)) * 100));
  const resPct = Math.min(100, Math.round((usage.resumesUsed / Math.max(1, usage.resumesLimit)) * 100));

  async function sendVerification() {
    setSending(true);
    setError(null);
    setVerifyMsg(null);
    setDevVerifyUrl(null);
    try {
      const res = await apiFetch<{ ok: boolean; delivered: boolean; devVerifyUrl?: string }>("/api/auth/verify-email", {
        method: "POST",
      });
      if (res.delivered) {
        setVerifyMsg(`Verification email sent to ${user.email}.`);
      } else if (res.devVerifyUrl) {
        setVerifyMsg("No email server configured in dev — click the link below to verify:");
        setDevVerifyUrl(res.devVerifyUrl);
      } else {
        setVerifyMsg("Verification token generated. Configure RESEND_API_KEY in .env to deliver emails.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send verification link.");
    } finally {
      setSending(false);
    }
  }

  return (
    <main className="mx-auto max-w-4xl px-5 py-8 sm:px-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Usage &amp; account</h1>
        <p className="mt-1 text-sm text-ink-muted">Track your daily AI allowance, resume slots, and email verification.</p>
      </div>

      {verifiedParam === "1" && (
        <div role="status" className="mt-5 flex items-center gap-2 rounded-lg border border-accent/25 bg-accent-soft/70 px-4 py-2.5 text-sm text-accent">
          <CheckCircle2 size={16} />
          Your email address is verified.
        </div>
      )}
      {verifiedParam === "invalid" && (
        <div role="alert" className="mt-5 rounded-lg border border-danger/25 bg-danger-soft px-4 py-2.5 text-sm text-danger">
          That verification link is invalid or expired. Request a new one below.
        </div>
      )}

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-card border border-line bg-surface p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-ink">AI calls today</span>
            <span className="font-mono text-xs text-ink-muted">
              {usage.aiUsed} / {usage.aiLimit}
            </span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-sunk">
            <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${aiPct}%` }} />
          </div>
          <p className="mt-2.5 text-xs text-ink-faint">
            Resets daily at 00:00 UTC. Deterministic ATS scoring and LinkedIn ZIP imports use 0 AI calls.
          </p>
        </div>

        <div className="rounded-card border border-line bg-surface p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-ink">Active resumes</span>
            <span className="font-mono text-xs text-ink-muted">
              {usage.resumesUsed} / {usage.resumesLimit}
            </span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-sunk">
            <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${resPct}%` }} />
          </div>
          <p className="mt-2.5 text-xs text-ink-faint">
            Free plan · Unlimited PDF &amp; plain-text exports on all 5 ATS-safe templates.
          </p>
        </div>
      </div>

      <section className="mt-6 rounded-card border border-line bg-surface p-5">
        <h2 className="text-base font-semibold text-ink">Account</h2>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-ink-muted">Name</dt>
            <dd className="mt-0.5 font-medium text-ink">{user.name || "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-muted">Email</dt>
            <dd className="mt-0.5 flex flex-wrap items-center gap-2 font-medium text-ink">
              <span>{user.email}</span>
              {user.emailVerified ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent">
                  <CheckCircle2 size={12} /> Verified
                </span>
              ) : (
                <span className="rounded-full bg-attention-soft px-2 py-0.5 text-xs font-medium text-attention">Unverified</span>
              )}
            </dd>
          </div>
        </dl>

        {!user.emailVerified && (
          <div className="mt-4 border-t border-line pt-4">
            <button
              type="button"
              disabled={sending}
              onClick={() => void sendVerification()}
              className="btn btn-secondary h-9 px-3.5 text-xs"
            >
              <Mail size={14} />
              {sending ? "Sending…" : "Verify email address"}
            </button>
            {verifyMsg && <p className="mt-2 text-xs text-ink-muted">{verifyMsg}</p>}
            {devVerifyUrl && (
              <p className="mt-1 text-xs">
                <a href={devVerifyUrl} className="font-medium text-accent underline break-all">
                  Confirm email verification now
                </a>
              </p>
            )}
            {error && <p role="alert" className="mt-2 text-xs text-danger">{error}</p>}
          </div>
        )}
      </section>

      <section className="mt-6">
        <McpConnectCard initialTokens={initialMcpTokens} />
      </section>

      <section className="mt-6 rounded-card border border-line bg-surface p-5">
        <div className="flex items-center gap-2">
          <Sparkles size={15} className="text-accent" />
          <h2 className="text-base font-semibold text-ink">Recent AI activity</h2>
        </div>
        {recentCalls.length === 0 ? (
          <p className="mt-3 text-sm text-ink-faint">No AI actions yet. Try drafting a summary or tailoring bullets in the editor.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line text-ink-muted">
                <tr>
                  <th className="py-2 pr-3 font-medium">When</th>
                  <th className="py-2 pr-3 font-medium">Action</th>
                  <th className="py-2 pr-3 font-medium">Model</th>
                  <th className="py-2 font-medium">Latency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {recentCalls.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2 pr-3 whitespace-nowrap text-ink-muted">{new Date(c.createdAt).toLocaleString()}</td>
                    <td className="py-2 pr-3 font-mono">{c.task}</td>
                    <td className="py-2 pr-3 font-mono">{c.provider ? `${c.provider}/${c.model}` : c.model}</td>
                    <td className="py-2">{c.latencyMs} ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
