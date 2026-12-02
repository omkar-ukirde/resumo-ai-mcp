"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, ChevronDown, Download, FileText, Loader2, Mail, MonitorSmartphone, Palette, Pencil, Plug, RefreshCw, Sparkles, Target, TriangleAlert, Wand2, X } from "lucide-react";
import { McpConnectCard } from "@/components/mcp/mcp-connect-card";
import { AiCopilotPanel } from "./ai-copilot-panel";
import { AiReviewPanel } from "./ai-review-panel";
import { AtsPanel } from "./ats-panel";
import { CoverLetterPanel } from "./cover-letter-panel";
import { EditPanel } from "./edit-panel";
import { DesignPanel } from "./design-panel";
import { PreviewPane } from "./preview-pane";
import { createResumeStore, setTitle } from "./resume-store";
import { ResumeStoreProvider, useResumeStore, useResumeStoreApi } from "./resume-store-context";
import { saveNow, useResumeAutosave } from "./autosave";
import { inputClass } from "./fields";
import { type ResumeDocument } from "@/lib/resume/schema";

export function ResumeEditor({ initial }: { initial: ResumeDocument }) {
  // One store per editor, seeded with the server's document so the first render is complete.
  const [store] = useState(() => createResumeStore(initial));
  useResumeAutosave(store);

  const [mobileTab, setMobileTab] = useState<"edit" | "preview">("edit");
  const [copilotOpen, setCopilotOpen] = useState(false);

  return (
    <ResumeStoreProvider store={store}>
      <div className="flex h-dvh flex-col bg-paper">
        <Toolbar
          mobileTab={mobileTab}
          onMobileTab={setMobileTab}
          copilotOpen={copilotOpen}
          onToggleCopilot={() => setCopilotOpen((v) => !v)}
        />
        <ConflictBanner />
        <div
          className={`min-h-0 flex-1 ${
            copilotOpen
              ? "lg:grid lg:grid-cols-[minmax(0,360px)_minmax(0,440px)_minmax(0,1fr)]"
              : "lg:grid lg:grid-cols-[minmax(0,480px)_minmax(0,1fr)]"
          }`}
        >
          {copilotOpen && (
            <div className="min-h-0 h-full overflow-hidden max-lg:fixed max-lg:inset-0 max-lg:z-40">
              <AiCopilotPanel onClose={() => setCopilotOpen(false)} />
            </div>
          )}
          <div className={`${mobileTab === "edit" ? "block" : "hidden"} h-full overflow-y-auto lg:block`}>
            <div className="mx-auto max-w-[520px] p-4">
              <EditPanel />
            </div>
          </div>
          <div className={`${mobileTab === "preview" ? "block" : "hidden"} min-h-0 border-l border-line max-lg:h-[calc(100dvh-8.5rem)] lg:block`}>
            <PreviewPane />
          </div>
        </div>
      </div>
    </ResumeStoreProvider>
  );
}

function Toolbar({
  mobileTab,
  onMobileTab,
  copilotOpen,
  onToggleCopilot,
}: {
  mobileTab: "edit" | "preview";
  onMobileTab: (t: "edit" | "preview") => void;
  copilotOpen: boolean;
  onToggleCopilot: () => void;
}) {
  const store = useResumeStoreApi();
  const router = useRouter();
  const title = useResumeStore((s) => s.resume.title);
  const [menuOpen, setMenuOpen] = useState(false);
  const [designOpen, setDesignOpen] = useState(false);
  const [coverOpen, setCoverOpen] = useState(false);
  const [atsOpen, setAtsOpen] = useState(false);
  const [mcpOpen, setMcpOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const designRef = useRef<HTMLDivElement>(null);
  const coverRef = useRef<HTMLDivElement>(null);
  const atsRef = useRef<HTMLDivElement>(null);
  const mcpRef = useRef<HTMLDivElement>(null);
  const reviewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onPointerDown(e: PointerEvent) {
      if (menuOpen && !menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
      if (designOpen && !designRef.current?.contains(e.target as Node)) setDesignOpen(false);
      if (coverOpen && !coverRef.current?.contains(e.target as Node)) setCoverOpen(false);
      if (atsOpen && !atsRef.current?.contains(e.target as Node)) setAtsOpen(false);
      if (mcpOpen && !mcpRef.current?.contains(e.target as Node)) setMcpOpen(false);
      if (reviewOpen && !reviewRef.current?.contains(e.target as Node)) setReviewOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setMenuOpen(false);
        setDesignOpen(false);
        setCoverOpen(false);
        setAtsOpen(false);
        setMcpOpen(false);
        setReviewOpen(false);
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen, designOpen, coverOpen, atsOpen, mcpOpen, reviewOpen]);

  async function exportPdf() {
    await saveNow(store);
    window.open(`/r/${store.getState().resume.id}/print?auto=1`, "_blank", "noopener");
  }

  async function exportText() {
    await saveNow(store);
    const a = document.createElement("a");
    a.href = `/api/resumes/${store.getState().resume.id}/text`;
    a.download = "";
    a.click();
  }

  return (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-surface px-3 py-2.5 sm:px-4">
      <Link
        href="/dashboard"
        className="flex items-center gap-1 rounded-md px-2 py-1.5 text-[13px] font-medium text-ink-muted hover:bg-surface-sunk hover:text-ink"
        // Save first: a debounced save would otherwise still be pending when the dashboard reads.
        onClick={(e) => {
          e.preventDefault();
          void saveNow(store).finally(() => router.push("/dashboard"));
        }}
      >
        <ArrowLeft size={15} />
        Resumes
      </Link>

      <input
        aria-label="Resume title"
        className={`${inputClass} w-[180px] border-transparent bg-transparent px-2 text-[15px] font-semibold hover:border-line-strong sm:w-[240px]`}
        value={title}
        onChange={(e) => setTitle(store, e.target.value)}
      />

      <SaveStatus />

      <div className="ml-auto flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={copilotOpen}
          className={`btn h-9 px-3 text-[13px] ${copilotOpen ? "btn-primary" : "btn-secondary border-accent/40 text-accent"}`}
          onClick={onToggleCopilot}
        >
          <Sparkles size={14} />
          AI Copilot
        </button>

        <div ref={reviewRef} className="relative">
          <button
            type="button"
            className="btn btn-secondary h-9 px-3 text-[13px]"
            aria-haspopup="dialog"
            aria-expanded={reviewOpen}
            onClick={() => {
              setDesignOpen(false);
              setMenuOpen(false);
              setCoverOpen(false);
              setAtsOpen(false);
              setMcpOpen(false);
              setReviewOpen((v) => !v);
            }}
          >
            <Wand2 size={14} />
            Fix Mistakes
          </button>
          {reviewOpen && (
            <div
              role="dialog"
              aria-label="AI Fix Mistakes"
              className="absolute right-0 top-full z-30 mt-1.5 w-[min(94vw,540px)] rounded-card border border-line bg-surface shadow-[0_16px_40px_-12px_rgba(21,24,26,0.35)]"
            >
              <AiReviewPanel onClose={() => setReviewOpen(false)} />
            </div>
          )}
        </div>

        <div ref={mcpRef} className="relative">
          <button
            type="button"
            className="btn btn-secondary h-9 px-3 text-[13px]"
            aria-haspopup="dialog"
            aria-expanded={mcpOpen}
            onClick={() => {
              setDesignOpen(false);
              setMenuOpen(false);
              setCoverOpen(false);
              setAtsOpen(false);
              setMcpOpen((v) => !v);
            }}
          >
            <Plug size={14} />
            MCP
          </button>
          {mcpOpen && (
            <div
              role="dialog"
              aria-label="Connect your AI via MCP"
              className="absolute right-0 top-full z-30 mt-1.5 max-h-[82vh] w-[min(94vw,540px)] overflow-y-auto rounded-card border border-line bg-surface p-4 shadow-[0_16px_40px_-12px_rgba(21,24,26,0.35)]"
            >
              <div className="mb-2 flex justify-end">
                <button
                  type="button"
                  aria-label="Close MCP panel"
                  className="rounded p-1 text-ink-muted hover:bg-surface-sunk hover:text-ink"
                  onClick={() => setMcpOpen(false)}
                >
                  <X size={15} />
                </button>
              </div>
              <McpConnectCard compact />
            </div>
          )}
        </div>

        <div ref={atsRef} className="relative">
          <button
            type="button"
            className="btn btn-secondary h-9 px-3 text-[13px]"
            aria-haspopup="dialog"
            aria-expanded={atsOpen}
            onClick={() => {
              setDesignOpen(false);
              setMenuOpen(false);
              setCoverOpen(false);
              setAtsOpen((v) => !v);
            }}
          >
            <Target size={15} />
            ATS &amp; Tailor
          </button>
          {atsOpen && (
            <div
              role="dialog"
              aria-label="ATS and Tailor"
              className="absolute right-0 top-full z-30 mt-1.5 w-[min(94vw,540px)] rounded-card border border-line bg-surface shadow-[0_16px_40px_-12px_rgba(21,24,26,0.35)]"
            >
              <AtsPanel onClose={() => setAtsOpen(false)} />
            </div>
          )}
        </div>

        <div ref={coverRef} className="relative">
          <button
            type="button"
            className="btn btn-secondary h-9 px-3 text-[13px]"
            aria-haspopup="dialog"
            aria-expanded={coverOpen}
            onClick={() => {
              setDesignOpen(false);
              setMenuOpen(false);
              setAtsOpen(false);
              setCoverOpen((v) => !v);
            }}
          >
            <Mail size={15} />
            Cover letter
          </button>
          {coverOpen && (
            <div
              role="dialog"
              aria-label="Cover letter"
              className="absolute right-0 top-full z-30 mt-1.5 w-[min(92vw,520px)] rounded-card border border-line bg-surface shadow-[0_16px_40px_-12px_rgba(21,24,26,0.35)]"
            >
              <CoverLetterPanel onClose={() => setCoverOpen(false)} />
            </div>
          )}
        </div>

        <div ref={designRef} className="relative">
          <button type="button" className="btn btn-secondary h-9 px-3 text-[13px]" aria-haspopup="dialog" aria-expanded={designOpen} onClick={() => setDesignOpen((v) => !v)}>
            <Palette size={15} />
            Design
            <ChevronDown size={14} />
          </button>
          {designOpen && (
            <div role="dialog" aria-label="Design" className="absolute right-auto top-full z-30 mt-1.5 w-[min(92vw,460px)] rounded-card border border-line bg-surface shadow-[0_16px_40px_-12px_rgba(21,24,26,0.35)]">
              <DesignPanel onClose={() => setDesignOpen(false)} />
            </div>
          )}
        </div>

        <div ref={menuRef} className="relative">
          <button type="button" className="btn btn-primary h-9 px-3 text-[13px]" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)}>
            <Download size={15} />
            Download
            <ChevronDown size={14} />
          </button>
          {menuOpen && (
            <div role="menu" className="absolute right-0 top-full z-30 mt-1.5 w-56 rounded-card border border-line bg-surface p-1.5 shadow-[0_8px_24px_-8px_rgba(21,24,26,0.25)]">
              <button
                type="button"
                role="menuitem"
                className="flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left hover:bg-surface-sunk"
                onClick={() => {
                  setMenuOpen(false);
                  void exportPdf();
                }}
              >
                <FileText size={16} className="mt-0.5 text-accent" />
                <span>
                  <span className="block text-[14px] font-medium text-ink">PDF</span>
                  <span className="block text-[12px] text-ink-muted">Opens the print view — choose “Save as PDF”.</span>
                </span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left hover:bg-surface-sunk"
                onClick={() => {
                  setMenuOpen(false);
                  void exportText();
                }}
              >
                <FileText size={16} className="mt-0.5 text-accent" />
                <span>
                  <span className="block text-[14px] font-medium text-ink">Plain text (.txt)</span>
                  <span className="block text-[12px] text-ink-muted">For pasting into application portals.</span>
                </span>
              </button>
            </div>
          )}
        </div>

        <div className="flex rounded-md border border-line-strong p-0.5 lg:hidden" role="tablist" aria-label="Editor view">
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === "edit"}
            className={`flex items-center gap-1 rounded px-2.5 py-1 text-[13px] font-medium ${mobileTab === "edit" ? "bg-accent-soft text-accent" : "text-ink-muted"}`}
            onClick={() => onMobileTab("edit")}
          >
            <Pencil size={13} />
            Edit
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === "preview"}
            className={`flex items-center gap-1 rounded px-2.5 py-1 text-[13px] font-medium ${mobileTab === "preview" ? "bg-accent-soft text-accent" : "text-ink-muted"}`}
            onClick={() => onMobileTab("preview")}
          >
            <MonitorSmartphone size={13} />
            Preview
          </button>
        </div>
      </div>
    </header>
  );
}

function SaveStatus() {
  const status = useResumeStore((s) => s.status);
  const lastSavedAt = useResumeStore((s) => s.lastSavedAt);
  const store = useResumeStoreApi();

  if (status === "conflict") return null;

  const time = lastSavedAt ? new Date(lastSavedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : null;

  return (
    <span className="flex items-center gap-1.5 text-[12px] text-ink-muted" role="status" aria-live="polite">
      {status === "saving" && (
        <>
          <Loader2 size={13} className="animate-spin" />
          Saving…
        </>
      )}
      {status === "saved" && (
        <>
          <Check size={13} className="text-accent" />
          Saved{time ? ` ${time}` : ""}
        </>
      )}
      {status === "error" && (
        <>
          <TriangleAlert size={13} className="text-danger" />
          Couldn’t save
          <button type="button" className="ml-1 inline-flex items-center gap-1 font-medium text-accent hover:underline" onClick={() => void saveNow(store)}>
            <RefreshCw size={12} />
            Retry
          </button>
        </>
      )}
    </span>
  );
}

function ConflictBanner() {
  const status = useResumeStore((s) => s.status);
  const conflictVersion = useResumeStore((s) => s.conflictVersion);
  const store = useResumeStoreApi();

  if (status !== "conflict") return null;

  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 border-b border-attention/30 bg-attention-soft px-4 py-2.5 text-[13px] text-attention">
      <TriangleAlert size={15} />
      <span className="flex-1">This resume was changed in another tab or device. Your unsaved edits are still here.</span>
      <button type="button" className="rounded-md border border-attention/40 px-2.5 py-1 font-medium hover:bg-surface" onClick={() => window.location.reload()}>
        Reload the saved version
      </button>
      <button
        type="button"
        className="rounded-md bg-attention px-2.5 py-1 font-medium text-white hover:opacity-90"
        disabled={conflictVersion === null}
        onClick={() => void saveNow(store, conflictVersion ?? undefined)}
      >
        Keep my edits
      </button>
    </div>
  );
}
