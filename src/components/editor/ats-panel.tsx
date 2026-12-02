"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Check, CheckCircle2, Loader2, Plus, Sparkles, X, XCircle } from "lucide-react";
import { apiFetch } from "@/lib/api/client";
import type { AtsSuggestionsOutput, TailorOutput } from "@/lib/ai/schemas";
import { analyzeResumeAts } from "@/lib/ats/score";
import { resumeContentToText } from "@/lib/resume/text";
import { addSkillTag, applyTailorSuggestion } from "./resume-store";
import { useResumeStore, useResumeStoreApi } from "./resume-store-context";

type AtsSuggestRes = {
  output: AtsSuggestionsOutput;
  meta: { provider: string; model: string; latencyMs: number };
};

type TailorRes = {
  output: TailorOutput;
  meta: { provider: string; model: string; latencyMs: number };
};

export function AtsPanel({ onClose }: { onClose: () => void }) {
  const store = useResumeStoreApi();
  const content = useResumeStore((s) => s.resume.content);

  const [jobDescription, setJobDescription] = useState("");
  const [loadingAts, setLoadingAts] = useState(false);
  const [loadingTailor, setLoadingTailor] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [atsSuggestions, setAtsSuggestions] = useState<AtsSuggestRes | null>(null);
  const [tailorSuggestions, setTailorSuggestions] = useState<TailorRes | null>(null);
  const [appliedKw, setAppliedKw] = useState<Set<number>>(new Set());
  const [appliedTailor, setAppliedTailor] = useState<Set<number>>(new Set());

  const report = useMemo(() => analyzeResumeAts(content, jobDescription), [content, jobDescription]);

  async function runKeywordSuggestions() {
    if (!jobDescription.trim() || !report.missingKeywords.length) return;
    setLoadingAts(true);
    setError(null);
    setAppliedKw(new Set());
    try {
      const res = await apiFetch<AtsSuggestRes>("/api/ai/ats_suggestions", {
        method: "POST",
        json: {
          resumeText: resumeContentToText(content),
          jobDescription: jobDescription.trim(),
          missingKeywords: report.missingKeywords.slice(0, 40),
        },
      });
      setAtsSuggestions(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate keyword suggestions.");
    } finally {
      setLoadingAts(false);
    }
  }

  async function runTailor() {
    if (!jobDescription.trim()) return;
    setLoadingTailor(true);
    setError(null);
    setAppliedTailor(new Set());
    try {
      const res = await apiFetch<TailorRes>("/api/ai/tailor", {
        method: "POST",
        json: {
          content,
          jobDescription: jobDescription.trim(),
        },
      });
      setTailorSuggestions(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate tailoring suggestions.");
    } finally {
      setLoadingTailor(false);
    }
  }

  const scoreTone =
    report.score >= 75 ? "text-accent bg-accent-soft" : report.score >= 50 ? "text-attention bg-attention-soft" : "text-danger bg-danger-soft";

  return (
    <div className="flex max-h-[84vh] flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div>
          <h2 className="text-[15px] font-semibold text-ink">ATS check &amp; job tailoring</h2>
          <p className="text-xs text-ink-muted">Instant deterministic scoring (0 AI calls), plus optional AI tailoring.</p>
        </div>
        <button
          type="button"
          aria-label="Close ATS panel"
          className="rounded p-1 text-ink-muted hover:bg-surface-sunk hover:text-ink"
          onClick={onClose}
        >
          <X size={16} />
        </button>
      </div>

      <div className="space-y-4 overflow-y-auto p-4">
        {/* Live score summary */}
        <div className="flex items-center justify-between gap-3 rounded-card border border-line bg-paper/70 p-3.5">
          <div>
            <p className="text-xs font-medium text-ink-muted">ATS readiness score</p>
            <p className="mt-0.5 text-xs text-ink-faint">
              Structure {report.formatScore}/100
              {report.keywordScore !== null ? ` · JD keywords ${report.keywordScore}/100` : " · Paste a JD to score keywords"}
            </p>
          </div>
          <span className={`rounded-full px-3.5 py-1.5 text-lg font-bold tabular-nums ${scoreTone}`} data-testid="ats-score">
            {report.score}
          </span>
        </div>

        {/* Job description input */}
        <div>
          <label className="mb-1 block text-xs font-medium text-ink-muted" htmlFor="ats-jd">
            Target job description
          </label>
          <textarea
            id="ats-jd"
            rows={4}
            placeholder="Paste a job posting here to extract required keywords and tailor bullets…"
            value={jobDescription}
            onChange={(e) => setJobDescription(e.target.value)}
            className="field-input h-auto py-2 text-xs leading-relaxed"
          />
          {jobDescription.trim().length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={loadingTailor}
                onClick={() => void runTailor()}
                className="btn btn-primary h-8 px-3 text-xs"
              >
                {loadingTailor ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                {loadingTailor ? "Tailoring…" : "Tailor bullets with AI"}
              </button>
              {report.missingKeywords.length > 0 && (
                <button
                  type="button"
                  disabled={loadingAts}
                  onClick={() => void runKeywordSuggestions()}
                  className="btn btn-secondary h-8 px-3 text-xs"
                >
                  {loadingAts ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                  Suggest honest keyword placements
                </button>
              )}
            </div>
          )}
        </div>

        {error && (
          <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">
            {error}
          </p>
        )}

        {/* Deterministic keyword breakdown */}
        {report.keywordScore !== null && (
          <div className="space-y-3 rounded-card border border-line bg-surface p-3.5">
            {report.missingKeywords.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-ink">Missing keywords ({report.missingKeywords.length})</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {report.missingKeywords.map((kw) => (
                    <span key={kw} className="inline-flex items-center gap-1 rounded-full bg-attention-soft px-2.5 py-0.5 text-[11px] font-medium text-attention">
                      {kw}
                      <button
                        type="button"
                        title={`Add "${kw}" to Skills`}
                        aria-label={`Add ${kw} to Skills`}
                        className="rounded-full p-0.5 hover:bg-attention/15"
                        onClick={() => addSkillTag(store, kw)}
                      >
                        <Plus size={11} />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {report.matchedKeywords.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-ink">Matched keywords ({report.matchedKeywords.length})</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {report.matchedKeywords.map((kw) => (
                    <span key={kw} className="rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-medium text-accent">
                      {kw}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* AI Tailor suggestions */}
        {tailorSuggestions && (
          <div className="space-y-2 rounded-card border border-line bg-highlight/35 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-ink">
                Tailoring suggestions ({tailorSuggestions.meta.provider}/{tailorSuggestions.meta.model})
              </p>
              <button type="button" className="text-xs text-ink-muted underline" onClick={() => setTailorSuggestions(null)}>
                Clear
              </button>
            </div>
            {tailorSuggestions.output.suggestions.length === 0 ? (
              <p className="text-xs text-ink-muted">No edits needed — your bullets already align well with this JD.</p>
            ) : (
              <ul className="space-y-2">
                {tailorSuggestions.output.suggestions.map((s, idx) => {
                  const done = appliedTailor.has(idx);
                  return (
                    <li key={idx} className="rounded-md border border-line bg-surface p-2.5 text-xs">
                      <p className="text-ink-faint line-through">{s.original}</p>
                      <p className="mt-1 font-medium text-ink">{s.suggested}</p>
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-ink-muted">{s.reason}</span>
                        {done ? (
                          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-accent">
                            <Check size={12} /> Applied
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-primary h-6 shrink-0 px-2.5 text-[11px]"
                            onClick={() => {
                              if (applyTailorSuggestion(store, s)) {
                                setAppliedTailor((prev) => new Set(prev).add(idx));
                              }
                            }}
                          >
                            Apply
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {/* AI Keyword placement suggestions */}
        {atsSuggestions && (
          <div className="space-y-2 rounded-card border border-line bg-highlight/35 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-ink">
                Honest keyword placements ({atsSuggestions.meta.provider}/{atsSuggestions.meta.model})
              </p>
              <button type="button" className="text-xs text-ink-muted underline" onClick={() => setAtsSuggestions(null)}>
                Clear
              </button>
            </div>
            {atsSuggestions.output.suggestions.length === 0 ? (
              <p className="text-xs text-ink-muted">None of the missing keywords were backed by your resume — we will not invent them.</p>
            ) : (
              <ul className="space-y-2">
                {atsSuggestions.output.suggestions.map((s, idx) => {
                  const done = appliedKw.has(idx);
                  return (
                    <li key={idx} className="rounded-md border border-line bg-surface p-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-ink">
                          {s.keyword} <span className="font-normal text-ink-muted">→ {s.where}</span>
                        </span>
                        {s.where === "skills" &&
                          (done ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-accent">
                              <Check size={12} /> Added
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-secondary h-6 px-2 text-[11px]"
                              onClick={() => {
                                addSkillTag(store, s.text || s.keyword);
                                setAppliedKw((prev) => new Set(prev).add(idx));
                              }}
                            >
                              Add to Skills
                            </button>
                          ))}
                      </div>
                      <p className="mt-1 text-ink">{s.text}</p>
                      <p className="mt-0.5 text-[11px] text-ink-muted">{s.reason}</p>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {/* Deterministic format checklist */}
        <div className="rounded-card border border-line bg-surface p-3.5">
          <p className="text-xs font-semibold text-ink">ATS structure checks</p>
          <ul className="mt-2 space-y-2">
            {report.checks.map((c) => (
              <li key={c.id} className="flex items-start gap-2 text-xs">
                {c.status === "pass" ? (
                  <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-accent" />
                ) : c.status === "warn" ? (
                  <AlertTriangle size={14} className="mt-0.5 shrink-0 text-attention" />
                ) : (
                  <XCircle size={14} className="mt-0.5 shrink-0 text-danger" />
                )}
                <div>
                  <span className="font-medium text-ink">{c.label}: </span>
                  <span className="text-ink-muted">{c.detail}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
