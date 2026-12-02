"use client";

import { useState } from "react";
import { Check, Copy, Download, Loader2, Sparkles, X } from "lucide-react";
import { apiFetch } from "@/lib/api/client";
import type { CoverLetterOutput } from "@/lib/ai/schemas";
import { formatCoverLetterText } from "./ai-helpers";
import { useResumeStoreApi } from "./resume-store-context";

type ApiResponse = {
  output: CoverLetterOutput;
  meta: { provider: string; model: string; latencyMs: number };
  usage?: { used: number; limit: number };
};

export function CoverLetterPanel({ onClose }: { onClose: () => void }) {
  const store = useResumeStoreApi();
  const [companyName, setCompanyName] = useState("");
  const [hiringManager, setHiringManager] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [letterText, setLetterText] = useState("");
  const [metaText, setMetaText] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function generate(e: React.FormEvent) {
    e.preventDefault();
    if (!jobDescription.trim()) return;
    setLoading(true);
    setError(null);
    setCopied(false);
    try {
      const content = store.getState().resume.content;
      const res = await apiFetch<ApiResponse>("/api/ai/cover_letter", {
        method: "POST",
        json: {
          content,
          jobDescription: jobDescription.trim(),
          companyName: companyName.trim(),
          hiringManager: hiringManager.trim(),
        },
      });
      setLetterText(formatCoverLetterText(res.output, content.header.name));
      setMetaText(
        `${res.meta.provider}/${res.meta.model}${res.usage ? ` · ${res.usage.used}/${res.usage.limit} today` : ""}`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate cover letter.");
    } finally {
      setLoading(false);
    }
  }

  async function copyLetter() {
    if (!letterText) return;
    await navigator.clipboard.writeText(letterText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  function downloadLetter() {
    if (!letterText) return;
    const blob = new Blob([letterText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const slug = (companyName.trim() || "cover-letter").toLowerCase().replace(/[^a-z0-9]+/g, "-");
    a.href = url;
    a.download = `cover-letter-${slug}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex max-h-[82vh] flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div>
          <h2 className="text-[15px] font-semibold text-ink">Cover letter</h2>
          <p className="text-xs text-ink-muted">Grounded strictly in this resume and the job description.</p>
        </div>
        <button
          type="button"
          aria-label="Close cover letter panel"
          className="rounded p-1 text-ink-muted hover:bg-surface-sunk hover:text-ink"
          onClick={onClose}
        >
          <X size={16} />
        </button>
      </div>

      <div className="overflow-y-auto p-4">
        <form onSubmit={generate} className="space-y-3">
          <div className="grid gap-2.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-muted" htmlFor="cl-company">Company</label>
              <input
                id="cl-company"
                className="field-input h-8 text-xs"
                placeholder="e.g. Veridian Payments"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-muted" htmlFor="cl-hm">Hiring manager (optional)</label>
              <input
                id="cl-hm"
                className="field-input h-8 text-xs"
                placeholder="Leave blank for Hiring Manager"
                value={hiringManager}
                onChange={(e) => setHiringManager(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-ink-muted" htmlFor="cl-jd">Job description</label>
            <textarea
              id="cl-jd"
              required
              rows={5}
              className="field-input h-auto py-2 text-xs leading-relaxed"
              placeholder="Paste the job posting here…"
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
            />
          </div>

          <div className="flex justify-end">
            <button type="submit" disabled={loading || !jobDescription.trim()} className="btn btn-primary h-9 px-4 text-xs">
              {loading ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
              {loading ? "Writing…" : letterText ? "Regenerate" : "Generate cover letter"}
            </button>
          </div>
        </form>

        {error && (
          <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">
            {error}
          </p>
        )}

        {letterText && (
          <div className="mt-4 space-y-2.5 border-t border-line pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-ink-faint">{metaText}</span>
              <div className="flex items-center gap-1.5">
                <button type="button" className="btn btn-secondary h-7 px-2.5 text-xs" onClick={() => void copyLetter()}>
                  {copied ? <Check size={12} className="text-accent" /> : <Copy size={12} />}
                  {copied ? "Copied" : "Copy"}
                </button>
                <button type="button" className="btn btn-secondary h-7 px-2.5 text-xs" onClick={downloadLetter}>
                  <Download size={12} />
                  Download .txt
                </button>
              </div>
            </div>
            <textarea
              aria-label="Generated cover letter"
              rows={11}
              value={letterText}
              onChange={(e) => setLetterText(e.target.value)}
              className="field-input h-auto py-2.5 text-xs leading-relaxed"
            />
          </div>
        )}
      </div>
    </div>
  );
}
