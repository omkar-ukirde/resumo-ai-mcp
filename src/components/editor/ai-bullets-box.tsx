"use client";

import { useState } from "react";
import { Check, Loader2, Sparkles, X } from "lucide-react";
import { apiFetch } from "@/lib/api/client";
import type { ImproveBulletsOutput } from "@/lib/ai/schemas";
import { collectResumeSkills } from "./ai-helpers";
import { updateItemField } from "./resume-store";
import { useResumeStoreApi } from "./resume-store-context";

type Props = {
  sectionId: string;
  itemId: string;
  role: string;
  company: string;
  bullets: string[];
};

type ApiResponse = {
  output: ImproveBulletsOutput;
  meta: { provider: string; model: string; latencyMs: number };
  usage?: { used: number; limit: number };
};

export function AiBulletsBox({ sectionId, itemId, role, company, bullets }: Props) {
  const store = useResumeStoreApi();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ApiResponse | null>(null);
  const [applied, setApplied] = useState<Set<number>>(new Set());

  const nonEmpty = bullets.map((b) => b.trim()).filter(Boolean);

  async function improve() {
    if (!nonEmpty.length) return;
    setLoading(true);
    setError(null);
    setApplied(new Set());
    try {
      const skills = collectResumeSkills(store.getState().resume.content);
      const res = await apiFetch<ApiResponse>("/api/ai/improve_bullets", {
        method: "POST",
        json: {
          role: role || "Role",
          company: company || "",
          bullets: nonEmpty.slice(0, 20),
          skills,
        },
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not improve bullets.");
    } finally {
      setLoading(false);
    }
  }

  function applyOne(idx: number) {
    if (!result) return;
    const item = result.output.bullets[idx];
    if (!item) return;
    const next = [...bullets];
    // Match by index first, then fallback to matching original text
    const targetIdx = next[idx]?.trim() === item.original.trim()
      ? idx
      : next.findIndex((b) => b.trim() === item.original.trim());
    const pos = targetIdx !== -1 ? targetIdx : idx;
    if (pos < next.length) {
      next[pos] = item.improved;
      updateItemField(store, sectionId, itemId, "bullets", next);
      setApplied((prev) => new Set(prev).add(idx));
    }
  }

  function applyAll() {
    if (!result) return;
    const next = [...bullets];
    result.output.bullets.forEach((pair, idx) => {
      const targetIdx = next[idx]?.trim() === pair.original.trim()
        ? idx
        : next.findIndex((b) => b.trim() === pair.original.trim());
      const pos = targetIdx !== -1 ? targetIdx : idx;
      if (pos < next.length) next[pos] = pair.improved;
    });
    updateItemField(store, sectionId, itemId, "bullets", next);
    setResult(null);
  }

  if (!nonEmpty.length) return null;

  return (
    <div className="mt-2.5 border-t border-line/70 pt-2.5">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={loading}
          onClick={() => void improve()}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[12px] font-medium text-accent hover:bg-accent-soft disabled:opacity-50"
        >
          {loading ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
          {loading ? "Improving bullets…" : "Improve bullets with AI"}
        </button>
        {result && (
          <button
            type="button"
            aria-label="Close bullet suggestions"
            className="rounded p-1 text-ink-muted hover:bg-surface-sunk hover:text-ink"
            onClick={() => setResult(null)}
          >
            <X size={14} />
          </button>
        )}
      </div>

      {error && (
        <p role="alert" className="mt-2 rounded bg-danger-soft px-2.5 py-1.5 text-xs text-danger">
          {error}
        </p>
      )}

      {result && (
        <div className="mt-2 space-y-2 rounded-card border border-line bg-highlight/35 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-ink">
              Suggested bullet rewrites ({result.meta.provider}/{result.meta.model})
            </span>
            <button type="button" className="btn btn-primary h-7 px-2.5 text-xs" onClick={applyAll}>
              <Check size={12} />
              Apply all
            </button>
          </div>

          <ul className="space-y-2">
            {result.output.bullets.map((pair, idx) => {
              const unchanged = pair.original.trim() === pair.improved.trim();
              const done = applied.has(idx);
              return (
                <li key={idx} className="rounded-md border border-line bg-surface p-2.5 text-xs">
                  <p className="text-ink-faint line-through">{pair.original}</p>
                  <p className="mt-1 font-medium text-ink">{pair.improved}</p>
                  <div className="mt-2 flex items-center justify-end gap-1.5">
                    {unchanged ? (
                      <span className="text-[11px] text-ink-faint">Already strong</span>
                    ) : done ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-accent">
                        <Check size={12} /> Applied
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-secondary h-6 px-2 text-[11px]"
                        onClick={() => applyOne(idx)}
                      >
                        Apply
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
