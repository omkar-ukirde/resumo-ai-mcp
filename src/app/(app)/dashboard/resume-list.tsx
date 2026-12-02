"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Copy, FileText, MoreHorizontal, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { apiFetch } from "@/lib/api/client";
import { relativeTime } from "@/lib/format/time";
import { templateName } from "@/components/resume/templates";
import type { ResumeDocument, ResumePatch } from "@/lib/resume/schema";
import type { ResumeSummary } from "@/lib/resumes/service";

type Props = { resumes: ResumeSummary[]; limit: number };

export function ResumeList({ resumes, limit }: Props) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    setPending("create");
    setError(null);
    try {
      const { resume } = await apiFetch<{ resume: ResumeDocument }>("/api/resumes", { method: "POST", json: {} });
      router.push(`/resumes/${resume.id}`);
    } catch (e) {
      setError(messageOf(e));
      setPending(null);
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-8 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Your resumes</h1>
          <p className="mt-1 text-[14px] text-ink-muted">
            {resumes.length === 0 ? "Start from a blank resume, or import one." : `${resumes.length} of ${limit} on the free plan`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/import" className="btn btn-secondary">
            <Upload size={15} />
            Import
          </Link>
          <button type="button" className="btn btn-primary" disabled={pending !== null || resumes.length >= limit} onClick={create}>
            <Plus size={16} />
            New resume
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="form-alert form-alert-error mt-4">
          {error}
        </p>
      )}

      {resumes.length === 0 ? (
        <EmptyState onCreate={create} busy={pending !== null} />
      ) : (
        <ul className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {resumes.map((r) => (
            <ResumeCard key={r.id} resume={r} busy={pending !== null} onPending={setPending} onError={setError} onDone={() => router.refresh()} />
          ))}
        </ul>
      )}
    </div>
  );
}

function EmptyState({ onCreate, busy }: { onCreate: () => void; busy: boolean }) {
  return (
    <div className="mt-6 rounded-card border border-dashed border-line-strong bg-surface/60 px-6 py-14 text-center">
      <FileText size={28} className="mx-auto text-ink-faint" />
      <h2 className="mt-3 text-lg font-semibold text-ink">No resumes yet</h2>
      <p className="mx-auto mt-1 max-w-sm text-[14px] text-ink-muted">
        Create a blank resume and fill it in, or import an existing one from LinkedIn or a PDF.
      </p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
        <button type="button" className="btn btn-primary" disabled={busy} onClick={onCreate}>
          <Plus size={16} />
          Create your first resume
        </button>
        <Link href="/import" className="btn btn-secondary">
          <Upload size={15} />
          Import LinkedIn / PDF
        </Link>
      </div>
    </div>
  );
}

function messageOf(e: unknown) {
  return e instanceof Error ? e.message : "Something went wrong.";
}

type CardProps = {
  resume: ResumeSummary;
  busy: boolean;
  onPending: (k: string | null) => void;
  onError: (m: string | null) => void;
  onDone: () => void;
};

function ResumeCard({ resume, busy, onPending, onError, onDone }: CardProps) {
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [title, setTitle] = useState(resume.title);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const rootRef = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (!menu) return;
    function onPointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setMenu(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [menu]);

  async function mutate<T>(url: string, method: string, body?: ResumePatch) {
    onPending(resume.id);
    onError(null);
    try {
      await apiFetch<T>(url, body ? { method, json: body } : { method });
      onDone();
    } catch (e) {
      onError(messageOf(e));
    } finally {
      onPending(null);
    }
  }

  async function duplicate() {
    setMenu(false);
    onPending(resume.id);
    onError(null);
    try {
      const { resume: copy } = await apiFetch<{ resume: ResumeDocument }>(`/api/resumes/${resume.id}/duplicate`, { method: "POST" });
      router.push(`/resumes/${copy.id}`);
    } catch (e) {
      onError(messageOf(e));
      onPending(null);
    }
  }

  function commitRename() {
    setRenaming(false);
    const next = title.trim();
    if (next && next !== resume.title) void mutate(`/api/resumes/${resume.id}`, "PATCH", { version: resume.version, title: next });
    else setTitle(resume.title);
  }

  return (
    <li ref={rootRef} className="relative flex flex-col rounded-card border border-line bg-surface p-4 transition-shadow hover:shadow-[0_8px_24px_-12px_rgba(21,24,26,0.25)]">
      <Link href={`/resumes/${resume.id}`} className="flex-1 rounded-md focus-visible:outline-none">
        <span className="block aspect-[1.414/1] w-full rounded-md border border-line bg-paper p-3" aria-hidden>
          <span className="block h-2 w-1/2 rounded-sm bg-ink/80" />
          <span className="mt-1.5 block h-1.5 w-1/3 rounded-sm bg-accent/60" />
          <span className="mt-4 block h-1 w-full rounded-sm bg-line-strong" />
          <span className="mt-1 block h-1 w-11/12 rounded-sm bg-line-strong" />
          <span className="mt-4 block h-1.5 w-1/4 rounded-sm bg-ink/50" />
          <span className="mt-2 block h-1 w-full rounded-sm bg-line-strong" />
          <span className="mt-1 block h-1 w-10/12 rounded-sm bg-line-strong" />
        </span>
        {renaming ? (
          <input
            autoFocus
            aria-label="Resume title"
            className="mt-3 w-full rounded-md border border-line-strong px-2 py-1 text-[15px] font-semibold text-ink focus:border-accent focus:outline-none"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitRename();
              if (e.key === "Escape") {
                setRenaming(false);
                setTitle(resume.title);
              }
            }}
            onBlur={commitRename}
          />
        ) : (
          <span className="mt-3 block truncate text-[15px] font-semibold text-ink">{resume.title}</span>
        )}
        <span className="mt-0.5 block text-[12px] text-ink-faint">Edited {relativeTime(resume.updatedAt)}</span>
      </Link>

      <div className="mt-2 flex items-center justify-between">
        <span className="rounded-md bg-surface-sunk px-1.5 py-0.5 text-[11px] font-medium text-ink-muted">{templateName(resume.templateId)}</span>
        <button
          type="button"
          className="rounded-md p-1.5 text-ink-muted hover:bg-surface-sunk hover:text-ink disabled:opacity-50"
          aria-label={`Actions for ${resume.title}`}
          aria-haspopup="menu"
          aria-expanded={menu}
          disabled={busy}
          onClick={() => setMenu((v) => !v)}
        >
          <MoreHorizontal size={16} />
        </button>
      </div>

      {menu && (
        <div role="menu" className="absolute bottom-10 right-3 z-20 w-44 rounded-card border border-line bg-surface p-1.5 shadow-[0_8px_24px_-8px_rgba(21,24,26,0.25)]">
          <button
            type="button"
            role="menuitem"
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[14px] text-ink hover:bg-surface-sunk"
            onClick={() => {
              setMenu(false);
              setRenaming(true);
            }}
          >
            <Pencil size={14} /> Rename
          </button>
          <button type="button" role="menuitem" className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[14px] text-ink hover:bg-surface-sunk" onClick={() => void duplicate()}>
            <Copy size={14} /> Duplicate
          </button>
          <button
            type="button"
            role="menuitem"
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[14px] text-danger hover:bg-danger-soft"
            onClick={() => {
              setMenu(false);
              setConfirmDelete(true);
            }}
          >
            <Trash2 size={14} /> Delete
          </button>
        </div>
      )}

      {confirmDelete && (
        <div className="absolute inset-0 z-30 flex items-center justify-center rounded-card bg-surface/95 p-4 backdrop-blur" role="dialog" aria-modal="true" aria-label="Delete resume">
          <div className="text-center">
            <p className="text-[14px] font-medium text-ink">Delete “{resume.title}”?</p>
            <p className="mt-1 text-[12px] text-ink-muted">This cannot be undone.</p>
            <div className="mt-3 flex justify-center gap-2">
              <button type="button" className="btn btn-secondary h-9 px-3 text-[13px]" onClick={() => setConfirmDelete(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn h-9 bg-danger px-3 text-[13px] text-white hover:opacity-90"
                disabled={busy}
                onClick={() => {
                  setConfirmDelete(false);
                  void mutate(`/api/resumes/${resume.id}`, "DELETE");
                }}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </li>
  );
}
