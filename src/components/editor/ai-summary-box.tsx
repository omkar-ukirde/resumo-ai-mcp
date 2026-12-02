"use client";

import { useState } from "react";
import { Check, Loader2, Sparkles, X } from "lucide-react";
import { apiFetch } from "@/lib/api/client";
import type { GenerateSummaryOutput } from "@/lib/ai/schemas";
import { updateItemField } from "./resume-store";
import { useResumeStoreApi } from "./resume-store-context";

type Props = {
  sectionId: string;
  itemId: string;
};

type ApiResponse = {
  output: GenerateSummaryOutput;
  meta: { provider: string; model: string; latencyMs: number };
  usage?: { used: number; limit: number };
};

export function AiSummaryBox({ sectionId, itemId }: Props) {
  const store = useResumeStoreApi();
  const [open, setOpen] = useState(false);
  const [targetRole, setTargetRole] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggestion, setSuggestion] = useState<ApiResponse | null>(null);

  async function generate() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<ApiResponse>("/api/ai/generate_summary", {
        method: "POST",
        json: {
          content: store.getState().resume.content,
          ...(targetRole.trim() ? { targetRole: targetRole.trim() } : {}),
        },
      });
      setSuggestion(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate summary.");
    } finally {
      setLoading(false);
    }
  }

  function apply() {
    if (!suggestion) return;
    updateItemField(store, sectionId, itemId, "text", suggestion.output.paragraphs.join("\n\n"));
    setSuggestion(null);
    setOpen(false);
  }

  return (
    <div className="mt-2">
      {!open ? (
        <button
          type="button"
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[12px] font-medium text-accent hover:bg-accent-soft"
          onClick={() => setOpen(true)}
        >
          <Sparkles size={13} />
          Draft summary with AI
        </button>
      ) : (
        <div className="rounded-card border border-line bg-highlight/35 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[12px] font-semibold text-ink">
              <Sparkles size={13} className="text-accent" />
              AI Summary Assistant
            </span>
            <button
              type="button"
              aria-label="Close summary assistant"
              className="rounded p-1 text-ink-muted hover:bg-surface-sunk hover:text-ink"
              onClick={() => {
                setOpen(false);
                setError(null);
              }}
            >
              <X size={14} />
            </button>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input
              aria-label="Target role (optional)"
              placeholder="Target role (optional, e.g. Staff Security Engineer)"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              className="field-input h-8 flex-1 text-xs"
            />
            <button
              type="button"
              disabled={loading}
              onClick={() => void generate()}
              className="btn btn-primary h-8 px-3 text-xs"
            >
              {loading ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
              {loading ? "Drafting…" : suggestion ? "Regenerate" : "Generate"}
            </button>
          </div>

          {error && (
            <p role="alert" className="mt-2 rounded bg-danger-soft px-2.5 py-1.5 text-xs text-danger">
              {error}
            </p>
          )}

          {suggestion && (
            <div className="mt-3 space-y-2.5 rounded-md border border-line bg-surface p-3">
              <div className="space-y-2 text-[13px] leading-relaxed text-ink">
                {suggestion.output.paragraphs.map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </div>

              {suggestion.output.questions.length > 0 && (
                <div className="rounded bg-paper px-2.5 py-2 text-xs text-ink-muted">
                  <p className="font-medium text-ink">Questions to add real metrics:</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    {suggestion.output.questions.map((q, i) => (
                      <li key={i}>{q}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-ink-faint">
                  {suggestion.meta.provider}/{suggestion.meta.model}
                  {suggestion.usage ? ` · ${suggestion.usage.used}/${suggestion.usage.limit} today` : ""}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    className="btn btn-secondary h-7 px-2.5 text-xs"
                    onClick={() => setSuggestion(null)}
                  >
                    Dismiss
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary h-7 px-3 text-xs"
                    onClick={apply}
                  >
                    <Check size={13} />
                    Apply summary
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
