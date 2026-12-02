"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, FileArchive, FileText, Sparkles, Upload } from "lucide-react";
import { ResumeSheet } from "@/components/resume/resume-document";
import { TEMPLATES } from "@/components/resume/templates";
import { apiFetch } from "@/lib/api/client";
import { DEFAULT_THEME } from "@/lib/resume/defaults";
import type { ResumeContent, ResumeDocument, TemplateId } from "@/lib/resume/schema";

type ParseResponse = {
  content: ResumeContent;
  warnings: string[];
  source: string;
  usedAi: boolean;
  filesFound?: string[];
  suggestedTitle?: string;
  meta?: { provider: string; model: string; latencyMs: number; costUsd: number } | null;
};

type InputTab = "file" | "paste" | "ai";

export function ImportFlow() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<InputTab>("file");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [pastedText, setPastedText] = useState("");
  const [aiTargetRole, setAiTargetRole] = useState("");
  const [aiBackground, setAiBackground] = useState("");
  const [aiHighlights, setAiHighlights] = useState("");
  const [aiSkills, setAiSkills] = useState("");
  const [localOnly, setLocalOnly] = useState(false);

  const [parsing, setParsing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [parsed, setParsed] = useState<ParseResponse | null>(null);
  const [title, setTitle] = useState("");
  const [templateId, setTemplateId] = useState<TemplateId>("classic");
  const [content, setContent] = useState<ResumeContent | null>(null);

  async function handleParse(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setParsing(true);
    try {
      let data: ParseResponse;
      if (tab === "file") {
        if (!selectedFile) throw new Error("Choose a file to upload first.");
        const form = new FormData();
        form.append("file", selectedFile);
        form.append("mode", localOnly ? "local" : "auto");
        const res = await fetch("/api/import/parse", { method: "POST", body: form });
        const payload = (await res.json()) as ParseResponse & { error?: { message?: string } };
        if (!res.ok) throw new Error(payload.error?.message ?? "Import failed.");
        data = payload;
      } else if (tab === "paste") {
        if (pastedText.trim().length < 20) {
          throw new Error("Paste at least a few lines of resume or LinkedIn text.");
        }
        data = await apiFetch<ParseResponse>("/api/import/parse", {
          method: "POST",
          json: { text: pastedText, mode: localOnly ? "local" : "auto" },
        });
      } else {
        if (aiTargetRole.trim().length < 2 || aiBackground.trim().length < 20) {
          throw new Error("Enter your target role and at least a couple sentences about your experience.");
        }
        const aiRes = await apiFetch<{
          normalized: { content: ResumeContent; warnings: string[] };
          meta: { provider: string; model: string; latencyMs: number; costUsd: number };
        }>("/api/ai/build_from_prompt", {
          method: "POST",
          json: {
            targetRole: aiTargetRole.trim(),
            background: aiBackground.trim(),
            ...(aiHighlights.trim() ? { highlights: aiHighlights.trim() } : {}),
            ...(aiSkills.trim() ? { skillsHint: aiSkills.trim() } : {}),
          },
        });
        data = {
          content: aiRes.normalized.content,
          warnings: aiRes.normalized.warnings,
          source: "ai-builder",
          usedAi: true,
          meta: aiRes.meta,
          suggestedTitle: aiRes.normalized.content.header.name
            ? `${aiRes.normalized.content.header.name} — ${aiTargetRole.trim()}`
            : aiTargetRole.trim(),
        };
      }
      setParsed(data);
      setContent(data.content);
      setTitle(data.suggestedTitle || data.content.header.name || "Imported resume");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not parse that input.");
    } finally {
      setParsing(false);
    }
  }

  async function handleCreate() {
    if (!content) return;
    setCreating(true);
    setError(null);
    try {
      const { resume } = await apiFetch<{ resume: ResumeDocument }>("/api/resumes", {
        method: "POST",
        json: {
          title: title.trim() || "Imported resume",
          templateId,
          content,
        },
      });
      router.push(`/resumes/${resume.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create resume.");
      setCreating(false);
    }
  }

  if (parsed && content) {
    const previewDoc: ResumeDocument = {
      id: "preview",
      title: title || "Imported resume",
      templateId,
      theme: DEFAULT_THEME,
      page: { size: "a4" },
      content,
      version: 1,
    };

    const updateHeaderField = (key: keyof ResumeContent["header"], value: string) => {
      setContent((prev) => (prev ? { ...prev, header: { ...prev.header, [key]: value } } : prev));
    };

    return (
      <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-ink">Review your import</h1>
            <p className="mt-1 text-sm text-ink-muted">
              Check the extracted details before saving. Everything stays editable once you open the editor.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="btn btn-secondary h-10 px-4 text-sm"
              onClick={() => {
                setParsed(null);
                setContent(null);
                setError(null);
              }}
            >
              Start over
            </button>
            <button
              type="button"
              disabled={creating}
              className="btn btn-primary h-10 px-5 text-sm"
              onClick={() => void handleCreate()}
            >
              {creating ? "Creating…" : "Create resume & open editor"}
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 font-medium text-accent">
            <CheckCircle2 size={14} />
            {parsed.source === "linkedin-zip"
              ? `Parsed directly from LinkedIn ZIP (${parsed.filesFound?.length ?? 0} CSV files · 0 AI calls)`
              : parsed.usedAi && parsed.meta
                ? `Parsed with ${parsed.meta.provider}/${parsed.meta.model} (${parsed.meta.latencyMs}ms)`
                : "Parsed locally (0 AI calls)"}
          </span>
          {content.sections.map((s) => (
            <span key={s.id} className="rounded-full border border-line bg-surface px-2.5 py-1 text-ink-muted">
              {s.title}: {s.items.length}
            </span>
          ))}
        </div>

        {error && (
          <p role="alert" className="mt-4 rounded-lg border border-danger/25 bg-danger-soft px-4 py-2.5 text-sm text-danger">
            {error}
          </p>
        )}

        {parsed.warnings.length > 0 && (
          <div className="mt-4 rounded-card border border-attention/30 bg-attention-soft/70 p-4 text-sm text-attention">
            <div className="flex items-center gap-2 font-medium">
              <AlertTriangle size={16} />
              Items to double-check
            </div>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px]">
              {parsed.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-6 grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
          <div className="flex flex-col gap-4 rounded-card border border-line bg-surface p-5 self-start">
            <div>
              <label className="field-label" htmlFor="imp-title">Resume title</label>
              <input
                id="imp-title"
                className="field-input h-9 text-sm"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div>
              <label className="field-label" htmlFor="imp-tpl">Starting template</label>
              <select
                id="imp-tpl"
                className="field-input h-9 text-sm"
                value={templateId}
                onChange={(e) => setTemplateId(e.target.value as TemplateId)}
              >
                {TEMPLATES.map((t) => (
                  <option key={t.id} value={t.id}>{t.name} — {t.blurb}</option>
                ))}
              </select>
            </div>

            <div className="border-t border-line pt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Header quick check</p>
              <div className="mt-3 grid gap-2.5">
                {(
                  [
                    ["name", "Full name"],
                    ["title", "Headline / Role"],
                    ["email", "Email"],
                    ["phone", "Phone"],
                    ["location", "Location"],
                    ["linkedin", "LinkedIn URL"],
                    ["website", "Website"],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key}>
                    <label className="mb-1 block text-xs font-medium text-ink-muted" htmlFor={`hdr-${key}`}>
                      {label}
                    </label>
                    <input
                      id={`hdr-${key}`}
                      className="field-input h-8 text-xs"
                      value={content.header[key]}
                      onChange={(e) => updateHeaderField(key, e.target.value)}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-card border border-line bg-surface-sunk/60 p-4 sm:p-6">
            <div className="mx-auto max-w-[794px] shadow-[0_8px_28px_-10px_rgba(21,24,26,0.2)]">
              <ResumeSheet resume={previewDoc} mode="sheet" />
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl px-5 py-8 sm:px-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Import a resume or LinkedIn profile</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Upload a LinkedIn data-export ZIP (instant, zero AI cost), a LinkedIn PDF export, an existing PDF/DOCX resume, or paste text.
        </p>
      </div>

      <div className="mt-6 flex gap-1 border-b border-line" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "file"}
          onClick={() => setTab("file")}
          className={`-mb-px border-b-2 px-4 py-2.5 text-sm font-medium ${
            tab === "file" ? "border-accent text-accent" : "border-transparent text-ink-muted hover:text-ink"
          }`}
        >
          Upload file
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "paste"}
          onClick={() => setTab("paste")}
          className={`-mb-px border-b-2 px-4 py-2.5 text-sm font-medium ${
            tab === "paste" ? "border-accent text-accent" : "border-transparent text-ink-muted hover:text-ink"
          }`}
        >
          Paste text
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "ai"}
          onClick={() => setTab("ai")}
          className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-medium ${
            tab === "ai" ? "border-accent text-accent" : "border-transparent text-ink-muted hover:text-ink"
          }`}
        >
          <Sparkles size={14} />
          Build with AI
        </button>
      </div>

      <form onSubmit={handleParse} className="mt-6 rounded-card border border-line bg-surface p-6">
        {tab === "file" ? (
          <div>
            <input
              ref={fileInputRef}
              id="import-file"
              type="file"
              accept=".pdf,.docx,.txt,.md,.zip,application/pdf,application/zip"
              className="sr-only"
              onChange={(e) => {
                setSelectedFile(e.target.files?.[0] ?? null);
                setError(null);
              }}
            />
            <label
              htmlFor="import-file"
              className="flex cursor-pointer flex-col items-center justify-center rounded-card border-2 border-dashed border-line-strong bg-paper/50 px-6 py-10 text-center transition-colors hover:border-accent hover:bg-accent-soft/20"
            >
              {selectedFile ? (
                <>
                  <FileArchive size={28} className="text-accent" />
                  <p className="mt-3 text-sm font-medium text-ink">{selectedFile.name}</p>
                  <p className="mt-1 text-xs text-ink-muted">
                    {(selectedFile.size / 1024).toFixed(1)} KB · Click to choose a different file
                  </p>
                </>
              ) : (
                <>
                  <Upload size={28} className="text-ink-faint" />
                  <p className="mt-3 text-sm font-medium text-ink">Choose a PDF, DOCX, TXT, or LinkedIn ZIP</p>
                  <p className="mt-1 text-xs text-ink-muted">Up to 5 MB · Nothing is shared publicly</p>
                </>
              )}
            </label>
          </div>
        ) : tab === "paste" ? (
          <div>
            <label className="field-label" htmlFor="import-paste">
              Resume or LinkedIn profile text
            </label>
            <textarea
              id="import-paste"
              rows={12}
              placeholder="Paste your LinkedIn profile text or existing resume here…"
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              className="field-input h-auto py-3 font-mono text-xs leading-relaxed"
            />
          </div>
        ) : (
          <div className="space-y-3.5">
            <div>
              <label className="field-label" htmlFor="ai-target-role">Target role</label>
              <input
                id="ai-target-role"
                placeholder="e.g. Senior Security Engineer or Full-Stack Developer"
                value={aiTargetRole}
                onChange={(e) => setAiTargetRole(e.target.value)}
                className="field-input h-10 text-sm"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="ai-background">Your work history &amp; background (rough notes are fine)</label>
              <textarea
                id="ai-background"
                rows={6}
                placeholder="Tell AI about your roles, companies, dates, education, and what you built — AI will structure it into an ATS-safe resume without inventing facts…"
                value={aiBackground}
                onChange={(e) => setAiBackground(e.target.value)}
                className="field-input h-auto py-2.5 text-xs leading-relaxed"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="field-label" htmlFor="ai-highlights">Key wins / projects (optional)</label>
                <textarea
                  id="ai-highlights"
                  rows={3}
                  placeholder="Metrics, launches, certifications, open-source work…"
                  value={aiHighlights}
                  onChange={(e) => setAiHighlights(e.target.value)}
                  className="field-input h-auto py-2 text-xs leading-relaxed"
                />
              </div>
              <div>
                <label className="field-label" htmlFor="ai-skills">Skills &amp; tools (optional)</label>
                <textarea
                  id="ai-skills"
                  rows={3}
                  placeholder="TypeScript, Go, AWS, Burp Suite, Kubernetes…"
                  value={aiSkills}
                  onChange={(e) => setAiSkills(e.target.value)}
                  className="field-input h-auto py-2 text-xs leading-relaxed"
                />
              </div>
            </div>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          {tab !== "ai" ? (
            <label className="flex items-center gap-2 text-xs text-ink-muted">
              <input
                type="checkbox"
                checked={localOnly}
                onChange={(e) => setLocalOnly(e.target.checked)}
              />
              Parse locally without using AI quota (LinkedIn ZIPs always parse locally)
            </label>
          ) : (
            <span className="text-xs text-ink-muted">Grounded strictly in your notes — never invents fake metrics or employers.</span>
          )}

          <button
            type="submit"
            disabled={
              parsing ||
              (tab === "file"
                ? !selectedFile
                : tab === "paste"
                  ? pastedText.trim().length < 20
                  : aiTargetRole.trim().length < 2 || aiBackground.trim().length < 20)
            }
            className="btn btn-primary h-10 px-5 text-sm"
          >
            <Sparkles size={15} />
            {parsing ? (tab === "ai" ? "Building draft…" : "Parsing…") : tab === "ai" ? "Generate resume draft" : "Parse & review"}
          </button>
        </div>

        {error && (
          <p role="alert" className="mt-4 rounded-lg border border-danger/25 bg-danger-soft px-4 py-2.5 text-sm text-danger">
            {error}
          </p>
        )}
      </form>

      <section className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-card border border-line bg-surface p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink">
            <FileText size={16} className="text-accent" />
            Export from LinkedIn as PDF (10 seconds)
          </div>
          <ol className="mt-2.5 list-decimal space-y-1.5 pl-5 text-xs leading-relaxed text-ink-muted">
            <li>Open your LinkedIn profile page.</li>
            <li>Click <strong>Resources</strong> (or <strong>More</strong>) under your headline.</li>
            <li>Choose <strong>Save to PDF</strong> and upload the downloaded file above.</li>
          </ol>
        </div>

        <div className="rounded-card border border-line bg-surface p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink">
            <FileArchive size={16} className="text-accent" />
            Export LinkedIn Data ZIP (100% exact, 0 AI cost)
          </div>
          <ol className="mt-2.5 list-decimal space-y-1.5 pl-5 text-xs leading-relaxed text-ink-muted">
            <li>Go to LinkedIn <strong>Settings → Data privacy → Get a copy of your data</strong>.</li>
            <li>Select <strong>Profile, Positions, Education, Skills, Certifications</strong>.</li>
            <li>Download the ZIP archive and drop it right here — parsed deterministically from CSVs.</li>
          </ol>
        </div>
      </section>
    </main>
  );
}
