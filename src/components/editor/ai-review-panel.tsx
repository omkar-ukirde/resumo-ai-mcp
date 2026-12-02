"use client";

import { useState } from "react";
import { Check, CheckCircle2, Loader2, Sparkles, Wand2, X } from "lucide-react";
import { apiFetch } from "@/lib/api/client";
import type { ReviewResumeOutput } from "@/lib/ai/schemas";
import { applyTailorSuggestion } from "./resume-store";
import { useResumeStoreApi } from "./resume-store-context";

type ApiResponse = {
  output: ReviewResumeOutput;
  meta: { provider: string; model: string; latencyMs: number };
  usage?: { used: number; limit: number };
};

const SEVERITY_STYLE = {
  high: "bg-danger-soft text-danger",
  medium: "bg-attention-soft text-attention",
  low: "bg-surface-sunk text-ink-muted",
} as const;

export function AiReviewPanel({ onClose }: { onClose: () => void }) {
  const store = useResumeStoreApi();
  const [targetRole, setTargetRole] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ApiResponse | null>(null);
  const [applied, setApplied] = useState<Set<number>>(new Set());

  async function runScan(e?: React.FormEvent) {
    e?.preventDefault();
    setLoading(true);
    setError(null);
    setApplied(new Set());
    try {
      const res = await apiFetch<ApiResponse>("/api/ai/review_resume", {
        method: "POST",
        json: {
          content: store.getState().resume.content,
          ...(targetRole.trim() ? { targetRole: targetRole.trim() } : {}),
        },
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not scan resume.");
    } finally {
      setLoading(false);
    }
  }

  function applyOne(idx: number) {
    if (!result) return;
    const issue = result.output.issues[idx];
    if (!issue) return;
    if (applyTailorSuggestion(store, issue)) {
      setApplied((prev) => new Set(prev).add(idx));
    }
  }

  function applyAll() {
    if (!result) return;
    const next = new Set(applied);
    result.output.issues.forEach((issue, idx) => {
      if (!next.has(idx) && applyTailorSuggestion(store, issue)) {
        next.add(idx);
      }
    });
    setApplied(next);
  }

  return (
    <div className="flex max-h-[84vh] flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div>
          <h2 className="text-[15px] font-semibold text-ink">AI Fix Mistakes</h2>
          <p className="text-xs text-ink-muted">Scans grammar, tense, passive phrasing, clarity, and impact across your whole resume.</p>
        </div>
        <button
          type="button"
          aria-label="Close Fix Mistakes panel"
          className="rounded p-1 text-ink-muted hover:bg-surface-sunk hover:text-ink"
          onClick={onClose}
        >
          <X size={16} />
        </button>
      </div>

      <div className="space-y-4 overflow-y-auto p-4">
        <form onSubmit={runScan} className="flex flex-wrap items-center gap-2">
          <input
            aria-label="Target role for review (optional)"
            placeholder="Target role (optional, e.g. Senior Backend Engineer)"
            value={targetRole}
            onChange={(e) => setTargetRole(e.target.value)}
            className="field-input h-9 flex-1 text-xs"
          />
          <button type="submit" disabled={loading} className="btn btn-primary h-9 px-4 text-xs">
            {loading ? <Loader2 size={14} className="animate-spin" /> : <Wand2 size={14} />}
            {loading ? "Scanning…" : result ? "Re-scan resume" : "Scan entire resume"}
          </button>
        </form>

        {error && (
          <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">
            {error}
          </p>
        )}

        {result && (
          <div className="space-y-3">
            <div className="rounded-card border border-line bg-paper/70 p-3.5 text-xs">
              <p className="font-semibold text-ink">Recruiter verdict</p>
              <p className="mt-1 leading-relaxed text-ink">{result.output.verdict}</p>
              {result.output.strengths.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {result.output.strengths.map((s, i) => (
                    <li key={i} className="flex items-start gap-1.5 text-ink-muted">
                      <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-accent" />
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2 text-[11px] text-ink-faint">
                {result.meta.provider}/{result.meta.model}
                {result.usage ? ` · ${result.usage.used}/${result.usage.limit} today` : ""}
              </p>
            </div>

            {result.output.issues.length === 0 ? (
              <div className="flex items-center gap-2 rounded-card border border-accent/25 bg-accent-soft/50 p-3.5 text-xs text-accent">
                <Sparkles size={15} />
                No mistakes or weak bullets found — your writing looks crisp!
              </div>
            ) : (
              <div className="space-y-2 rounded-card border border-line bg-highlight/35 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink">
                    Suggested fixes ({result.output.issues.length})
                  </span>
                  <button type="button" className="btn btn-primary h-7 px-3 text-xs" onClick={applyAll}>
                    <Check size={12} />
                    Apply all fixes
                  </button>
                </div>

                <ul className="space-y-2">
                  {result.output.issues.map((issue, idx) => {
                    const done = applied.has(idx);
                    return (
                      <li key={idx} className="rounded-md border border-line bg-surface p-2.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="rounded bg-surface-sunk px-1.5 py-0.5 text-[10px] font-semibold uppercase text-ink-muted">
                              {issue.category}
                            </span>
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${SEVERITY_STYLE[issue.severity]}`}>
                              {issue.severity}
                            </span>
                          </div>
                          {done ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-accent">
                              <Check size={12} /> Applied
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-primary h-6 px-2.5 text-[11px]"
                              onClick={() => applyOne(idx)}
                            >
                              Apply fix
                            </button>
                          )}
                        </div>
                        <p className="mt-1.5 text-ink-faint line-through">{issue.original}</p>
                        <p className="mt-1 font-medium text-ink">{issue.suggested}</p>
                        <p className="mt-1 text-[11px] text-ink-muted">{issue.explanation}</p>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
