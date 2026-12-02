import type { TemplateId } from "@/lib/resume/schema";

export type TemplateDef = {
  id: TemplateId;
  name: string;
  blurb: string;
  /** single-column layouts parse most reliably in ATS software */
  atsSafe: boolean;
};

/** Templates that exist today. Templates are added here once they are implemented. */
export const TEMPLATES: TemplateDef[] = [
  {
    id: "classic",
    name: "Classic",
    blurb: "One column, ruled headings, green accents. The safest choice for ATS software.",
    atsSafe: true,
  },
];

export function templateName(id: TemplateId): string {
  return TEMPLATES.find((t) => t.id === id)?.name ?? id;
}
