import type { TemplateId } from "@/lib/resume/schema";

export type TemplateDef = {
  id: TemplateId;
  name: string;
  blurb: string;
  /** single-column layouts parse most reliably in ATS software */
  atsSafe: boolean;
};

/**
 * Every template renders the same semantic markup (`.rs-doc` in resume-document.tsx);
 * a template is only a stylesheet, so reading order — what ATS software sees — never changes.
 */
export const TEMPLATES: TemplateDef[] = [
  {
    id: "classic",
    name: "Classic",
    blurb: "Ruled headings and a left-aligned header. Quiet, correct everywhere.",
    atsSafe: true,
  },
  {
    id: "modern",
    name: "Modern",
    blurb: "Centred header and a thin timeline down each section.",
    atsSafe: true,
  },
  {
    id: "band",
    name: "Band",
    blurb: "A full-width colour band for your name and contact details.",
    atsSafe: true,
  },
  {
    id: "compact",
    name: "Compact",
    blurb: "Tighter spacing fits a long career on one page.",
    atsSafe: true,
  },
  {
    id: "editorial",
    name: "Editorial",
    blurb: "Serif headline and headings over a sans body. Reads like a magazine.",
    atsSafe: true,
  },
];

export function templateName(id: TemplateId): string {
  return TEMPLATES.find((t) => t.id === id)?.name ?? id;
}

/** Accent colours offered in the design panel. All pass 4.5:1 on white for headings. */
export const ACCENTS: { name: string; hex: string }[] = [
  { name: "Pine", hex: "#0e6b52" },
  { name: "Ink", hex: "#1f2937" },
  { name: "Navy", hex: "#1e3a8a" },
  { name: "Plum", hex: "#6d28d9" },
  { name: "Rust", hex: "#b45309" },
  { name: "Teal", hex: "#0e7490" },
];

export const FONTS: { id: "inter" | "lato" | "plex" | "serif"; name: string; note: string }[] = [
  { id: "inter", name: "Inter", note: "Neutral sans" },
  { id: "lato", name: "Lato", note: "Warm sans" },
  { id: "plex", name: "IBM Plex Sans", note: "Technical sans" },
  { id: "serif", name: "Source Serif", note: "Serif" },
];
