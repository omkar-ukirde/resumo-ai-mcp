"use client";

import { Check } from "lucide-react";
import { setMeta } from "./resume-store";
import { useResumeStore, useResumeStoreApi } from "./resume-store-context";
import { ACCENTS, FONTS, TEMPLATES } from "@/components/resume/templates";
import type { TemplateId } from "@/lib/resume/schema";

/** Tiny, purely decorative thumbnail that echoes each template's defining move. */
function Thumb({ template }: { template: TemplateId }) {
  const line = "h-[3px] rounded-sm bg-line-strong";
  const short = "h-[3px] w-2/3 rounded-sm bg-line-strong";
  switch (template) {
    case "classic":
      return (
        <div className="space-y-[5px] p-2.5">
          <div className="h-[7px] w-1/2 rounded-sm bg-ink" />
          <div className="h-[4px] w-1/3 rounded-sm bg-accent" />
          <div className="mt-2 h-[2px] w-full bg-accent" />
          <div className={line} />
          <div className={short} />
          <div className="mt-1 h-[2px] w-full bg-accent" />
          <div className={line} />
        </div>
      );
    case "modern":
      return (
        <div className="space-y-[5px] p-2.5">
          <div className="mx-auto h-[7px] w-1/2 rounded-sm bg-ink" />
          <div className="ml-2 h-[4px] w-2 rounded-[2px] bg-accent" />
          <div className="ml-[3px] border-l-2 border-accent/30 pl-2">
            <div className={line} />
            <div className={`${short} mt-[4px]`} />
          </div>
          <div className="ml-2 mt-1 h-[4px] w-2 rounded-[2px] bg-accent" />
          <div className="ml-[3px] border-l-2 border-accent/30 pl-2">
            <div className={line} />
          </div>
        </div>
      );
    case "band":
      return (
        <div className="p-2.5">
          <div className="-mx-2.5 -mt-2.5 bg-accent px-2.5 pb-2 pt-2">
            <div className="h-[6px] w-1/2 rounded-sm bg-white" />
            <div className="mt-[4px] h-[3px] w-2/3 rounded-sm bg-white/60" />
          </div>
          <div className="mt-2 text-[6px] font-bold uppercase tracking-widest text-ink">Heading</div>
          <div className="mt-[3px] h-px w-full bg-line" />
          <div className={`${line} mt-[5px]`} />
          <div className={short} />
        </div>
      );
    case "compact":
      return (
        <div className="space-y-[4px] p-2.5">
          <div className="flex items-baseline justify-between">
            <div className="h-[6px] w-2/5 rounded-sm bg-ink" />
            <div className="h-[3px] w-1/3 rounded-sm bg-accent" />
          </div>
          <div className="h-[2px] w-3/4 bg-line-strong" />
          <div className="mt-1 text-[6px] font-bold text-accent">Heading</div>
          <div className={line} />
          <div className={short} />
          <div className="mt-1 text-[6px] font-bold text-accent">Heading</div>
          <div className={line} />
        </div>
      );
    case "editorial":
      return (
        <div className="space-y-[5px] p-2.5">
          <div className="mx-auto h-[7px] w-1/2 rounded-sm bg-ink font-serif" />
          <div className="mx-auto h-[3px] w-1/3 rounded-sm bg-ink/50" />
          <div className="border-b-[3px] border-double border-accent" />
          <div className="font-serif text-[7px] font-semibold text-ink">Heading</div>
          <div className={line} />
          <div className={short} />
          <div className="mt-1 font-serif text-[7px] font-semibold text-ink">Heading</div>
          <div className={line} />
        </div>
      );
  }
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="border-0 p-0">
      <legend className="mb-2 text-[12px] font-medium text-ink-muted">{title}</legend>
      {children}
    </fieldset>
  );
}

const segButton = (active: boolean) =>
  `h-8 flex-1 rounded-md px-2 text-[13px] font-medium transition-colors ${active ? "bg-accent-soft text-accent" : "text-ink-muted hover:bg-surface-sunk hover:text-ink"}`;

export function DesignPanel({ onClose }: { onClose: () => void }) {
  const store = useResumeStoreApi();
  const templateId = useResumeStore((s) => s.resume.templateId);
  const theme = useResumeStore((s) => s.resume.theme);
  const page = useResumeStore((s) => s.resume.page);

  return (
    <div className="space-y-5 p-4 text-left">
      <Group title="Template">
        <div className="grid grid-cols-3 gap-2">
          {TEMPLATES.map((t) => {
            const active = t.id === templateId;
            return (
              <button
                key={t.id}
                type="button"
                title={t.blurb}
                aria-pressed={active}
                className={`group relative overflow-hidden rounded-lg border bg-paper text-left transition-colors ${active ? "border-accent ring-2 ring-accent-soft" : "border-line hover:border-line-strong"}`}
                onClick={() => setMeta(store, { templateId: t.id })}
              >
                <div className="aspect-[1.3/1] overflow-hidden">
                  <Thumb template={t.id} />
                </div>
                <span className="block px-2 py-1.5 text-[12px] font-medium text-ink">{t.name}</span>
                {active && (
                  <span className="absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-accent text-white">
                    <Check size={12} strokeWidth={3} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </Group>

      <div className="grid grid-cols-2 gap-5">
        <Group title="Colour">
          <div className="flex flex-wrap gap-2">
            {ACCENTS.map((c) => {
              const active = c.hex.toLowerCase() === theme.accent.toLowerCase();
              return (
                <button
                  key={c.hex}
                  type="button"
                  title={c.name}
                  aria-label={`Accent colour ${c.name}`}
                  aria-pressed={active}
                  className={`h-8 w-8 rounded-full border-2 transition-transform ${active ? "scale-110 border-ink" : "border-transparent hover:scale-105"}`}
                  style={{ background: c.hex }}
                  onClick={() => setMeta(store, { theme: { ...theme, accent: c.hex } })}
                />
              );
            })}
          </div>
        </Group>

        <Group title="Font">
          <div className="flex flex-col gap-1">
            {FONTS.map((f) => {
              const active = f.id === theme.font;
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={active}
                  className={`flex items-baseline justify-between rounded-md px-2 py-1 text-left text-[14px] transition-colors ${active ? "bg-accent-soft text-accent" : "text-ink hover:bg-surface-sunk"}`}
                  style={{ fontFamily: `var(--rs-font-${f.id})` }}
                  onClick={() => setMeta(store, { theme: { ...theme, font: f.id } })}
                >
                  <span className="font-medium">{f.name}</span>
                  <span className="text-[11px] text-ink-faint">{f.note}</span>
                </button>
              );
            })}
          </div>
        </Group>
      </div>

      <div className="grid grid-cols-2 gap-5">
        <Group title="Text size">
          <div className="flex gap-1 rounded-lg bg-surface-sunk p-1">
            {(["sm", "md", "lg"] as const).map((size) => (
              <button key={size} type="button" aria-pressed={theme.fontSize === size} className={segButton(theme.fontSize === size)} onClick={() => setMeta(store, { theme: { ...theme, fontSize: size } })}>
                {size === "sm" ? "Small" : size === "md" ? "Medium" : "Large"}
              </button>
            ))}
          </div>
        </Group>
        <Group title="Spacing">
          <div className="flex gap-1 rounded-lg bg-surface-sunk p-1">
            {(["compact", "normal", "spacious"] as const).map((lh) => (
              <button key={lh} type="button" aria-pressed={theme.lineHeight === lh} className={segButton(theme.lineHeight === lh)} onClick={() => setMeta(store, { theme: { ...theme, lineHeight: lh } })}>
                {lh === "compact" ? "Tight" : lh === "normal" ? "Normal" : "Airy"}
              </button>
            ))}
          </div>
        </Group>
        <Group title="Margins">
          <div className="flex gap-1 rounded-lg bg-surface-sunk p-1">
            {(["narrow", "normal", "wide"] as const).map((m) => (
              <button key={m} type="button" aria-pressed={theme.margin === m} className={segButton(theme.margin === m)} onClick={() => setMeta(store, { theme: { ...theme, margin: m } })}>
                {m === "narrow" ? "Narrow" : m === "normal" ? "Normal" : "Wide"}
              </button>
            ))}
          </div>
        </Group>
        <Group title="Paper">
          <div className="flex gap-1 rounded-lg bg-surface-sunk p-1">
            {(["a4", "letter"] as const).map((size) => (
              <button key={size} type="button" aria-pressed={page.size === size} className={segButton(page.size === size)} onClick={() => setMeta(store, { page: { size } })}>
                {size === "a4" ? "A4" : "US Letter"}
              </button>
            ))}
          </div>
        </Group>
      </div>

      <button type="button" className="btn btn-secondary h-9 w-full text-[13px]" onClick={onClose}>
        Done
      </button>
    </div>
  );
}
