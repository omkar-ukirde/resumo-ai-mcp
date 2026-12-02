import { newId, resumeContentSchema, type DateRange, type ResumeContent, type Section } from "@/lib/resume/schema";
import { SECTION_LABELS } from "@/lib/resume/defaults";
import type { ParseResumeOutput } from "./schemas";

/**
 * Turns the model's free-form parse output into a valid ResumeContent. The model writes
 * dates as short strings and leaves sections empty; this makes the result schema-valid and
 * collects anything it could not place into warnings for the review screen.
 */

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

export type ParsedDate = { year: number; month?: number } | "present" | null;

/** "Mar 2026" | "March 2026" | "2026-03" | "03/2026" | "2026" | "Present" → structured date. */
export function parseFlexibleDate(raw: string | undefined): ParsedDate {
  const s = (raw ?? "").trim().toLowerCase().replace(/[.,]/g, "").replace(/\s+/g, " ");
  if (!s) return null;
  if (/^(present|current(ly)?|now|till date|tilldate|ongoing|today)$/.test(s)) return "present";

  let m = /^([a-z]{3,9})\s+(\d{4})$/.exec(s);
  if (m) {
    const month = MONTHS[m[1].slice(0, 4)] ?? MONTHS[m[1].slice(0, 3)];
    if (month) return { year: Number(m[2]), month };
  }

  m = /^(\d{4})\s*[-/]\s*(\d{1,2})$/.exec(s);
  if (m) return monthOrYear(Number(m[2]), Number(m[1]));

  m = /^(\d{1,2})\s*[-/]\s*(\d{4})$/.exec(s);
  if (m) return monthOrYear(Number(m[1]), Number(m[2]));

  m = /^(\d{4})$/.exec(s);
  if (m) return { year: Number(m[1]) };

  return null;
}

function monthOrYear(month: number, year: number): ParsedDate {
  return month >= 1 && month <= 12 ? { year, month } : { year };
}

export function toDateRange(start?: string, end?: string): DateRange | undefined {
  const s = parseFlexibleDate(start);
  const e = parseFlexibleDate(end);
  if (s === null && e === null) return undefined;
  const range: DateRange = {};
  if (s && s !== "present") range.start = s;
  if (e === "present") range.current = true;
  else if (e) range.end = e;
  else if (s === "present") range.current = true;
  return range;
}

const clean = (s: string | undefined) => (s ?? "").trim();
const cleanList = (list: string[] | undefined) => (list ?? []).map((b) => b.trim()).filter(Boolean);

export type NormalizedParse = { content: ResumeContent; warnings: string[] };

export function normalizeParsedResume(output: ParseResumeOutput): NormalizedParse {
  const warnings: string[] = [...output.warnings.map((w) => w.trim()).filter(Boolean)];
  const warnUnparsed = (label: string, value: string | undefined) => {
    if (clean(value) && parseFlexibleDate(value) === null) warnings.push(`Could not read the date "${clean(value)}" (${label}).`);
  };
  const h = output.header;
  const sections: Section[] = [];

  const summary = clean(output.summary);
  if (summary) {
    sections.push({ id: newId(), type: "summary", title: SECTION_LABELS.summary, visible: true, items: [{ id: newId(), text: summary }] });
  }

  const experience = output.experience.filter((x) => clean(x.role) || clean(x.company) || x.bullets.length);
  if (experience.length) {
    sections.push({
      id: newId(),
      type: "experience",
      title: SECTION_LABELS.experience,
      visible: true,
      items: experience.map((x) => {
        warnUnparsed(`${clean(x.role)} start`, x.startDate);
        warnUnparsed(`${clean(x.role)} end`, x.endDate);
        return { id: newId(), role: clean(x.role), company: clean(x.company), location: clean(x.location), link: clean(x.link), dateRange: toDateRange(x.startDate, x.endDate), bullets: cleanList(x.bullets) };
      }),
    });
  }

  const education = output.education.filter((x) => clean(x.institution) || clean(x.degree));
  if (education.length) {
    sections.push({
      id: newId(),
      type: "education",
      title: SECTION_LABELS.education,
      visible: true,
      items: education.map((x) => {
        warnUnparsed(`${clean(x.institution)} start`, x.startDate);
        warnUnparsed(`${clean(x.institution)} end`, x.endDate);
        return { id: newId(), institution: clean(x.institution), degree: clean(x.degree), field: clean(x.field), location: clean(x.location), gpa: clean(x.gpa), notes: clean(x.notes), dateRange: toDateRange(x.startDate, x.endDate) };
      }),
    });
  }

  const skills = output.skills.filter((x) => clean(x.label) || x.skills.length);
  if (skills.length) {
    sections.push({ id: newId(), type: "skills", title: SECTION_LABELS.skills, visible: true, items: skills.map((x) => ({ id: newId(), label: clean(x.label), skills: cleanList(x.skills) })) });
  }

  const certifications = output.certifications.filter((x) => clean(x.name));
  if (certifications.length) {
    sections.push({
      id: newId(),
      type: "certifications",
      title: SECTION_LABELS.certifications,
      visible: true,
      items: certifications.map((x) => {
        warnUnparsed(`${clean(x.name)} date`, x.date);
        return { id: newId(), name: clean(x.name), issuer: clean(x.issuer), credentialId: clean(x.credentialId), link: clean(x.link), dateRange: toDateRange(x.date, undefined) };
      }),
    });
  }

  const projects = output.projects.filter((x) => clean(x.name) || clean(x.description) || x.bullets.length);
  if (projects.length) {
    sections.push({
      id: newId(),
      type: "projects",
      title: SECTION_LABELS.projects,
      visible: true,
      items: projects.map((x) => ({ id: newId(), name: clean(x.name), link: clean(x.link), description: clean(x.description), dateRange: toDateRange(x.startDate, x.endDate), bullets: cleanList(x.bullets) })),
    });
  }

  const languages = output.languages.filter((x) => clean(x.name));
  if (languages.length) {
    sections.push({ id: newId(), type: "languages", title: SECTION_LABELS.languages, visible: true, items: languages.map((x) => ({ id: newId(), name: clean(x.name), proficiency: clean(x.proficiency) })) });
  }

  for (const group of output.custom) {
    const items = group.items.filter((x) => clean(x.title) || clean(x.description) || x.bullets.length);
    if (!items.length) continue;
    sections.push({
      id: newId(),
      type: "custom",
      title: clean(group.title) || SECTION_LABELS.custom,
      visible: true,
      items: items.map((x) => ({ id: newId(), title: clean(x.title), subtitle: clean(x.subtitle), location: clean(x.location), link: clean(x.link), description: clean(x.description), dateRange: toDateRange(x.startDate, x.endDate), bullets: cleanList(x.bullets) })),
    });
  }

  const content = {
    header: {
      name: clean(h.name),
      title: clean(h.title),
      email: clean(h.email),
      phone: clean(h.phone),
      location: clean(h.location),
      website: clean(h.website),
      linkedin: clean(h.linkedin),
    },
    sections,
  };
  return { content: resumeContentSchema.parse(content), warnings };
}
