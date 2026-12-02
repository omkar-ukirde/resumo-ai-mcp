"use client";

import { useMemo, useRef, useState } from "react";
import { Check, Loader2, Send, Sparkles, X } from "lucide-react";
import { apiFetch } from "@/lib/api/client";
import type { CopilotAction, CopilotChatOutput } from "@/lib/ai/schemas";
import { analyzeResumeAts } from "@/lib/ats/score";
import { applyCopilotAction } from "./resume-store";
import { useResumeStore, useResumeStoreApi } from "./resume-store-context";

type ChatTurn =
  | { id: string; role: "user"; text: string }
  | {
      id: string;
      role: "assistant";
      text: string;
      actions: CopilotAction[];
      followUpQuestions: string[];
      meta?: string;
    };

type ApiResponse = {
  output: CopilotChatOutput;
  meta: { provider: string; model: string; latencyMs: number };
  usage?: { used: number; limit: number };
};

const QUICK_PROMPTS = [
  "Would this resume get me an interview? Be brutally honest and suggest concrete edits.",
  "Rewrite my weakest bullets across the entire resume without inventing numbers.",
  "Ask me 5 short questions to pull out real metrics and achievements I should add.",
  "Extract real skills already mentioned in my experience and propose adding them to Skills.",
  "Draft a sharper professional summary and headline based strictly on my resume.",
];

const ACTION_LABELS: Record<CopilotAction["kind"], string> = {
  set_summary: "Update summary",
  replace_bullet: "Rewrite bullet",
  add_bullet: "Add bullet",
  add_skills: "Add skills",
  update_header_title: "Update headline",
};

export function AiCopilotPanel({ onClose }: { onClose: () => void }) {
  const store = useResumeStoreApi();
  const content = useResumeStore((s) => s.resume.content);

  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState("");
  const [jd, setJd] = useState("");
  const [showJd, setShowJd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [appliedKeys, setAppliedKeys] = useState<Set<string>>(new Set());
  const seqRef = useRef(0);

  const diagnosis = useMemo(() => {
    const report = analyzeResumeAts(content, jd);
    const firstIssue = report.checks.find((c) => c.status === "fail") ?? report.checks.find((c) => c.status === "warn");
    return {
      score: report.score,
      headline: firstIssue
        ? `${firstIssue.label}: ${firstIssue.detail}`
        : "Your structure looks solid — ask Copilot to sharpen impact or tailor for a target role.",
    };
  }, [content, jd]);

  async function sendMessage(textRaw: string) {
    const text = textRaw.trim();
    if (!text || loading) return;

    const userTurn: ChatTurn = { id: `u-${++seqRef.current}`, role: "user", text };
    const nextHistory = [...turns, userTurn];
    setTurns(nextHistory);
    setInput("");
    setError(null);
    setLoading(true);

    try {
      const apiMessages = nextHistory.map((t) => ({ role: t.role, text: t.text })).slice(-16);
      const res = await apiFetch<ApiResponse>("/api/ai/copilot_chat", {
        method: "POST",
        json: {
          content: store.getState().resume.content,
          messages: apiMessages,
          ...(jd.trim() ? { jobDescription: jd.trim() } : {}),
        },
      });
      const assistantTurn: ChatTurn = {
        id: `a-${++seqRef.current}`,
        role: "assistant",
        text: res.output.reply,
        actions: res.output.actions,
        followUpQuestions: res.output.followUpQuestions,
        meta: `${res.meta.provider}/${res.meta.model}${res.usage ? ` · ${res.usage.used}/${res.usage.limit} today` : ""}`,
      };
      setTurns((prev) => [...prev, assistantTurn]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Copilot request failed.");
    } finally {
      setLoading(false);
    }
  }

  function applyOne(turnId: string, idx: number, action: CopilotAction) {
    if (applyCopilotAction(store, action)) {
      setAppliedKeys((prev) => new Set(prev).add(`${turnId}:${idx}`));
    }
  }

  function applyAllInTurn(turnId: string, actions: CopilotAction[]) {
    const next = new Set(appliedKeys);
    actions.forEach((action, idx) => {
      const key = `${turnId}:${idx}`;
      if (!next.has(key) && applyCopilotAction(store, action)) {
        next.add(key);
      }
    });
    setAppliedKeys(next);
  }

  return (
    <aside
      aria-label="AI Resume Copilot"
      className="flex h-full flex-col border-r border-line bg-surface"
    >
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-accent-soft text-accent">
            <Sparkles size={15} />
          </span>
          <div>
            <h2 className="text-[14px] font-semibold text-ink">AI Copilot</h2>
            <p className="text-[11px] text-ink-muted">Ask anything or apply edits in one click</p>
          </div>
        </div>
        <button
          type="button"
          aria-label="Close AI Copilot"
          className="rounded p-1 text-ink-muted hover:bg-surface-sunk hover:text-ink"
          onClick={onClose}
        >
          <X size={16} />
        </button>
      </div>

      {/* Live proactive diagnosis */}
      <div className="border-b border-line bg-paper/70 px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Live diagnosis</span>
          <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent tabular-nums">
            ATS {diagnosis.score}/100
          </span>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-ink">{diagnosis.headline}</p>
        <button
          type="button"
          className="mt-1.5 text-[11px] font-medium text-accent hover:underline"
          onClick={() => setShowJd((v) => !v)}
        >
          {showJd ? "Hide target job description" : jd.trim() ? "Edit target job description (attached)" : "+ Attach a target job description"}
        </button>
        {showJd && (
          <textarea
            aria-label="Target job description for Copilot"
            rows={3}
            placeholder="Optional: paste a job posting so Copilot tailors its advice and edits…"
            value={jd}
            onChange={(e) => setJd(e.target.value)}
            className="field-input mt-2 h-auto py-1.5 text-xs leading-relaxed"
          />
        )}
      </div>

      {/* Conversation feed */}
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {turns.length === 0 && (
          <div className="space-y-2">
            <p className="text-xs font-medium text-ink-muted">Quick actions:</p>
            <div className="flex flex-col gap-1.5">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={loading}
                  onClick={() => void sendMessage(q)}
                  className="rounded-lg border border-line bg-paper/60 px-3 py-2 text-left text-xs text-ink transition-colors hover:border-accent/50 hover:bg-accent-soft/40"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {turns.map((turn) =>
          turn.role === "user" ? (
            <div key={turn.id} className="ml-6 rounded-card bg-accent px-3.5 py-2.5 text-xs leading-relaxed text-white">
              {turn.text}
            </div>
          ) : (
            <div key={turn.id} className="space-y-2.5 rounded-card border border-line bg-paper/70 p-3.5 text-xs">
              <p className="whitespace-pre-wrap leading-relaxed text-ink">{turn.text}</p>

              {turn.actions.length > 0 && (
                <div className="space-y-2 rounded-lg border border-line bg-highlight/35 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-ink">
                      Proposed edits ({turn.actions.length})
                    </span>
                    {turn.actions.length > 1 && (
                      <button
                        type="button"
                        className="btn btn-primary h-6 px-2 text-[11px]"
                        onClick={() => applyAllInTurn(turn.id, turn.actions)}
                      >
                        Apply all
                      </button>
                    )}
                  </div>

                  {turn.actions.map((action, idx) => {
                    const done = appliedKeys.has(`${turn.id}:${idx}`);
                    return (
                      <div key={idx} className="rounded-md border border-line bg-surface p-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded bg-surface-sunk px-1.5 py-0.5 text-[10px] font-semibold uppercase text-ink-muted">
                            {ACTION_LABELS[action.kind]}
                          </span>
                          {done ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-accent">
                              <Check size={12} /> Applied
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-primary h-6 px-2.5 text-[11px]"
                              onClick={() => applyOne(turn.id, idx, action)}
                            >
                              Apply
                            </button>
                          )}
                        </div>
                        {action.original && (
                          <p className="mt-1.5 text-[11px] text-ink-faint line-through">{action.original}</p>
                        )}
                        <p className="mt-1 font-medium text-ink">{action.value}</p>
                        {action.reason && <p className="mt-1 text-[11px] text-ink-muted">{action.reason}</p>}
                      </div>
                    );
                  })}
                </div>
              )}

              {turn.followUpQuestions.length > 0 && (
                <div className="space-y-1">
                  <p className="text-[11px] font-medium text-ink-muted">Reply to strengthen with real facts:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {turn.followUpQuestions.map((q, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setInput(`${q} `)}
                        className="rounded-full border border-line bg-surface px-2.5 py-1 text-left text-[11px] text-ink hover:border-accent"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {turn.meta && <p className="text-[10px] text-ink-faint">{turn.meta}</p>}
            </div>
          ),
        )}

        {loading && (
          <div className="flex items-center gap-2 rounded-card border border-line bg-paper/70 px-3.5 py-2.5 text-xs text-ink-muted">
            <Loader2 size={14} className="animate-spin text-accent" />
            Thinking and checking your resume…
          </div>
        )}

        {error && (
          <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">
            {error}
          </p>
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage(input);
        }}
        className="border-t border-line bg-surface p-3"
      >
        <div className="flex items-end gap-2">
          <textarea
            aria-label="Ask AI Copilot"
            rows={2}
            placeholder="Make changes, rewrite bullets, or ask anything about your resume…"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void sendMessage(input);
              }
            }}
            className="field-input h-auto flex-1 resize-none py-2 text-xs leading-relaxed"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label="Send message to AI Copilot"
            className="btn btn-primary h-9 px-3"
          >
            <Send size={14} />
          </button>
        </div>
      </form>
    </aside>
  );
}
