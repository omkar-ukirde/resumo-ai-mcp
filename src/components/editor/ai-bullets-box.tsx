"use client";

import { useState } from "react";
import { Check, Loader2, Plus, Sparkles, X } from "lucide-react";
import { apiFetch } from "@/lib/api/client";
import type { GenerateBulletsOutput, ImproveBulletsOutput } from "@/lib/ai/schemas";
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

type ImproveResponse = {
  output: ImproveBulletsOutput;
  meta: { provider: string; model: string; latencyMs: number };
  usage?: { used: number; limit: number };
};

type GenerateResponse = {
  output: GenerateBulletsOutput;
  meta: { provider: string; model: string; latencyMs: number };
  usage?: { used: number; limit: number };
};

export function AiBulletsBox({ sectionId, itemId, role, company, bullets }: Props) {
  const store = useResumeStoreApi();
  const [loading, setLoading] = useState<"improve" | "generate" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ImproveResponse | null>(null);
  const [applied, setApplied] = useState<Set<number>>(new Set());

  const [genOpen, setGenOpen] = useState(false);
  const [genContext, setGenContext] = useState("");
  const [generated, setGenerated] = useState<GenerateResponse | null>(null);
  const [addedGenerated, setAddedGenerated] = useState<Set<number>>(new Set());

  const nonEmpty = bullets.map((b) => b.trim()).filter(Boolean);

  async function improve() {
    if (!nonEmpty.length) return;
    setLoading("improve");
    setError(null);
    setApplied(new Set());
    try {
      const skills = collectResumeSkills(store.getState().resume.content);
      const res = await apiFetch<ImproveResponse>("/api/ai/improve_bullets", {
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
      setLoading(null);
    }
  }

  async function generateStarter() {
    setLoading("generate");
    setError(null);
    setAddedGenerated(new Set());
    try {
      const skills = collectResumeSkills(store.getState().resume.content);
      const res = await apiFetch<GenerateResponse>("/api/ai/generate_bullets", {
        method: "POST",
        json: {
          role: role || "Role",
          company: company || "",
          ...(genContext.trim() ? { context: genContext.trim() } : {}),
          skills,
          count: 4,
        },
      });
      setGenerated(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate starter bullets.");
    } finally {
      setLoading(null);
    }
  }

  function applyOne(idx: number) {
    if (!result) return;
    const item = result.output.bullets[idx];
    if (!item) return;
    const next = [...bullets];
    const targetIdx =
      next[idx]?.trim() === item.original.trim()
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
      const targetIdx =
        next[idx]?.trim() === pair.original.trim()
          ? idx
          : next.findIndex((b) => b.trim() === pair.original.trim());
      const pos = targetIdx !== -1 ? targetIdx : idx;
      if (pos < next.length) next[pos] = pair.improved;
    });
    updateItemField(store, sectionId, itemId, "bullets", next);
    setResult(null);
  }

  function addGeneratedBullet(idx: number, text: string) {
    const clean = bullets.filter((b) => b.trim().length > 0);
    updateItemField(store, sectionId, itemId, "bullets", [...clean, text]);
    setAddedGenerated((prev) => new Set(prev).add(idx));
  }

  function addAllGenerated() {
    if (!generated) return;
    const clean = bullets.filter((b) => b.trim().length > 0);
    const toAdd = generated.output.bullets.filter((_, idx) => !addedGenerated.has(idx));
    if (toAdd.length) {
      updateItemField(store, sectionId, itemId, "bullets", [...clean, ...toAdd]);
    }
    setGenerated(null);
    setGenOpen(false);
  }

  return (
    <div className="mt-2.5 border-t border-line/70 pt-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {nonEmpty.length > 0 && (
            <button
              type="button"
              disabled={loading !== null}
              onClick={() => void improve()}
              className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[12px] font-medium text-accent hover:bg-accent-soft disabled:opacity-50"
            >
              {loading === "improve" ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
              {loading === "improve" ? "Improving bullets…" : "Improve bullets with AI"}
            </button>
          )}
          <button
            type="button"
            disabled={loading !== null}
            onClick={() => setGenOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[12px] font-medium text-accent hover:bg-accent-soft disabled:opacity-50"
          >
            <Plus size={13} />
            {nonEmpty.length > 0 ? "Generate more bullets" : "Generate bullets with AI"}
          </button>
        </div>

        {(result || genOpen) && (
          <button
            type="button"
            aria-label="Close bullet AI panel"
            className="rounded p-1 text-ink-muted hover:bg-surface-sunk hover:text-ink"
            onClick={() => {
              setResult(null);
              setGenOpen(false);
              setGenerated(null);
            }}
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

      {genOpen && (
        <div className="mt-2 space-y-2 rounded-card border border-line bg-highlight/35 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              aria-label="Rough notes for bullet generation"
              placeholder="Optional rough notes (e.g. built payment webhooks, led 3 pentests)…"
              value={genContext}
              onChange={(e) => setGenContext(e.target.value)}
              className="field-input h-8 flex-1 text-xs"
            />
            <button
              type="button"
              disabled={loading !== null}
              onClick={() => void generateStarter()}
              className="btn btn-primary h-8 px-3 text-xs"
            >
              {loading === "generate" ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
              {loading === "generate" ? "Drafting…" : "Draft bullets"}
            </button>
          </div>

          {generated && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-ink">
                  Draft bullets ({generated.meta.provider}/{generated.meta.model}) — replace any [placeholders] with real numbers
                </span>
                <button type="button" className="btn btn-primary h-6 px-2.5 text-[11px]" onClick={addAllGenerated}>
                  Add all
                </button>
              </div>
              <ul className="space-y-1.5">
                {generated.output.bullets.map((b, idx) => {
                  const done = addedGenerated.has(idx);
                  return (
                    <li key={idx} className="flex items-start justify-between gap-2 rounded-md border border-line bg-surface p-2 text-xs">
                      <span className="text-ink">{b}</span>
                      {done ? (
                        <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-accent">
                          <Check size={12} /> Added
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-secondary h-6 shrink-0 px-2 text-[11px]"
                          onClick={() => addGeneratedBullet(idx, b)}
                        >
                          Add
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
              {generated.output.metricPrompts.length > 0 && (
                <div className="rounded bg-paper px-2.5 py-2 text-[11px] text-ink-muted">
                  <p className="font-medium text-ink">Real numbers that would strengthen these:</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    {generated.output.metricPrompts.map((q, i) => (
                      <li key={i}>{q}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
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
