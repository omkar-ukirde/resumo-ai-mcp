"use client";

import { useId, useState, type KeyboardEvent } from "react";
import { X } from "lucide-react";
import { formatDateRange, type DateRange } from "@/lib/resume/schema";

export const inputClass =
  "w-full rounded-md border border-line-strong bg-surface px-2.5 py-1.5 text-[14px] text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent-soft";

const labelClass = "mb-1 block text-[12px] font-medium text-ink-muted";

function Field({ label, htmlFor, children, className = "" }: { label: string; htmlFor: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label className={labelClass} htmlFor={htmlFor}>
        {label}
      </label>
      {children}
    </div>
  );
}

type TextProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  autoComplete?: string;
  className?: string;
};

export function TextField({ label, value, onChange, placeholder, type = "text", autoComplete, className }: TextProps) {
  const id = useId();
  return (
    <Field label={label} htmlFor={id} className={className}>
      <input
        id={id}
        type={type}
        autoComplete={autoComplete}
        className={inputClass}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );
}

export function TextAreaField({ label, value, onChange, placeholder, rows = 3, className }: Omit<TextProps, "type" | "autoComplete"> & { rows?: number }) {
  const id = useId();
  return (
    <Field label={label} htmlFor={id} className={className}>
      <textarea
        id={id}
        rows={rows}
        className={`${inputClass} resize-y leading-relaxed`}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

type DateParts = { start?: DateRange["start"]; end?: DateRange["end"]; current?: boolean };

export function DateRangeField({ label, value, onChange, className }: { label: string; value?: DateRange; onChange: (v: DateRange | undefined) => void; className?: string }) {
  const current = Boolean(value?.current);

  function update(patch: Partial<DateParts>) {
    const next: DateRange = { start: value?.start, end: value?.end, current: value?.current, ...patch };
    const hasStart = Boolean(next.start?.year);
    const hasEnd = Boolean(next.end?.year) || next.current;
    if (!hasStart && !hasEnd) {
      onChange(undefined);
      return;
    }
    const clean: DateRange = { start: hasStart ? { year: next.start!.year, ...(next.start!.month ? { month: next.start!.month } : {}) } : undefined };
    if (next.current) clean.current = true;
    else if (hasEnd && next.end?.year) clean.end = { year: next.end.year, ...(next.end.month ? { month: next.end.month } : {}) };
    onChange(clean);
  }

  const yearInput = (part: "start" | "end", year: number | undefined, onYear: (y: number | undefined) => void) => (
    <input
      type="number"
      inputMode="numeric"
      min={1900}
      max={2200}
      placeholder="Year"
      aria-label={`${part === "start" ? "Start" : "End"} year`}
      className={`${inputClass} w-[88px]`}
      value={year ?? ""}
      onChange={(e) => {
        const n = e.target.value === "" ? undefined : Number(e.target.value);
        onYear(n && n >= 1900 && n <= 2200 ? n : undefined);
      }}
    />
  );

  return (
    <div className={className}>
      <span className={labelClass}>{label}</span>
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Start month"
          className={`${inputClass} w-[104px]`}
          value={value?.start?.month ?? ""}
          onChange={(e) => update({ start: { year: value?.start?.year ?? new Date().getFullYear(), month: e.target.value ? Number(e.target.value) : undefined } })}
        >
          <option value="">Month</option>
          {MONTHS.map((m, i) => (
            <option key={m} value={i + 1}>
              {m}
            </option>
          ))}
        </select>
        {yearInput("start", value?.start?.year, (y) => update({ start: { year: y ?? new Date().getFullYear(), month: value?.start?.month } }))}
        <span className="text-ink-faint" aria-hidden>
          →
        </span>
        {current ? (
          <span className="rounded-md bg-accent-soft px-2.5 py-1.5 text-[14px] font-medium text-accent">Present</span>
        ) : (
          <>
            <select
              aria-label="End month"
              className={`${inputClass} w-[104px]`}
              value={value?.end?.month ?? ""}
              onChange={(e) => update({ end: { year: value?.end?.year ?? new Date().getFullYear(), month: e.target.value ? Number(e.target.value) : undefined } })}
            >
              <option value="">Month</option>
              {MONTHS.map((m, i) => (
                <option key={m} value={i + 1}>
                  {m}
                </option>
              ))}
            </select>
            {yearInput("end", value?.end?.year, (y) => update({ end: { year: y ?? new Date().getFullYear(), month: value?.end?.month } }))}
          </>
        )}
        <label className="ml-1 inline-flex cursor-pointer items-center gap-1.5 text-[13px] text-ink-muted">
          <input type="checkbox" className="h-4 w-4 accent-accent" checked={current} onChange={(e) => update({ current: e.target.checked })} />
          Currently
        </label>
        {(value?.start || value?.end || value?.current) && (
          <button type="button" className="text-[12px] text-ink-faint hover:text-danger" onClick={() => onChange(undefined)}>
            Clear
          </button>
        )}
      </div>
      <p className="mt-1 text-[12px] text-ink-faint">Shows as: {formatDateRange(value) || "—"}</p>
    </div>
  );
}

/** One bullet per line — pasting multi-line text naturally becomes several bullets. */
export function BulletsField({ label, value, onChange, placeholder, className, rows }: Omit<TextProps, "type" | "autoComplete" | "value" | "onChange"> & { value: string[]; onChange: (v: string[]) => void; rows?: number }) {
  const id = useId();
  return (
    <Field label={label} htmlFor={id} className={className}>
      <textarea
        id={id}
        rows={rows ?? Math.min(8, Math.max(2, value.length + 1))}
        className={`${inputClass} resize-y leading-relaxed`}
        value={value.join("\n")}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value.split("\n"))}
        onBlur={() => {
          const cleaned = value.map((b) => b.trim()).filter(Boolean);
          if (cleaned.length !== value.length || cleaned.some((b, i) => b !== value[i])) onChange(cleaned);
        }}
      />
    </Field>
  );
}

/** Enter or comma adds a skill; Backspace on an empty input removes the last one. */
export function TagField({ label, value, onChange, placeholder, className }: Omit<TextProps, "type" | "autoComplete" | "value" | "onChange"> & { value: string[]; onChange: (v: string[]) => void }) {
  const id = useId();
  const [draft, setDraft] = useState("");

  function commit() {
    const parts = draft
      .split(/[,，]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!parts.length) return;
    const existing = new Set(value.map((v) => v.toLowerCase()));
    onChange([...value, ...parts.filter((p) => !existing.has(p.toLowerCase()))]);
    setDraft("");
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      commit();
    } else if (e.key === "Backspace" && draft === "" && value.length) {
      onChange(value.slice(0, -1));
    }
  }

  return (
    <Field label={label} htmlFor={id} className={className}>
      <div className={`${inputClass} flex h-auto flex-wrap items-center gap-1.5 py-1.5 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent-soft`}>
        {value.map((tag) => (
          <span key={tag} className="inline-flex items-center gap-1 rounded-md bg-accent-soft px-2 py-0.5 text-[13px] font-medium text-accent">
            {tag}
            <button
              type="button"
              aria-label={`Remove ${tag}`}
              className="rounded hover:text-danger"
              onClick={() => onChange(value.filter((v) => v !== tag))}
            >
              <X size={12} strokeWidth={2.5} />
            </button>
          </span>
        ))}
        <input
          id={id}
          className="min-w-[120px] flex-1 bg-transparent text-[14px] text-ink placeholder:text-ink-faint focus:outline-none"
          value={draft}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={commit}
        />
      </div>
    </Field>
  );
}
