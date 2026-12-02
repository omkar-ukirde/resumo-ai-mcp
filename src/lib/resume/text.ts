import { formatDateRange, type ResumeContent, type ResumeDocument, type Section } from "./schema";

/**
 * ATS-friendly plain-text rendering: reading order top-to-bottom, no columns, no tables.
 * Also the text the ATS keyword engine matches against.
 */
export function resumeToText(resume: ResumeDocument): string {
  return resumeContentToText(resume.content);
}

export function resumeContentToText(content: ResumeContent): string {
  const { header, sections } = content;
  const lines: string[] = [];

  lines.push(header.name.trim());
  if (header.title.trim()) lines.push(header.title.trim());

  const contact = [header.email, header.phone, header.location, header.linkedin, header.website]
    .map((v) => v.trim())
    .filter(Boolean);
  if (contact.length) lines.push(contact.join(" | "));
  lines.push("");

  for (const section of sections) {
    if (!section.visible) continue;
    const body = sectionToLines(section);
    if (!body.length) continue;
    lines.push(section.title.trim().toUpperCase());
    lines.push(...body);
    lines.push("");
  }

  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

function compact(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

/** Each case sees `section` narrowed, so `section.items` carries the right item type. */
function sectionToLines(section: Section): string[] {
  const out: string[] = [];

  switch (section.type) {
    case "summary": {
      for (const item of section.items) {
        const text = item.text.trim();
        if (!text) continue;
        out.push(...text.split(/\n+/).map((p) => p.trim()), "");
      }
      break;
    }
    case "experience": {
      for (const item of section.items) {
        const dates = formatDateRange(item.dateRange);
        const where = [item.location.trim(), item.link.trim()].filter(Boolean).join(" · ");
        out.push(compact([item.role.trim(), item.company.trim() ? `— ${item.company.trim()}` : ""].join(" ")));
        if (dates || where) out.push(compact([dates, where ? `(${where})` : ""].join(" ")));
        out.push(...item.bullets.map((b) => `- ${b.trim()}`), "");
      }
      break;
    }
    case "education": {
      for (const item of section.items) {
        const dates = formatDateRange(item.dateRange);
        const degree = compact([item.degree.trim(), item.field.trim()].filter(Boolean).join(", "));
        out.push(compact([degree ? `${degree} —` : "", item.institution.trim()].join(" ")));
        const extra = [dates, item.location.trim(), item.gpa.trim() ? `GPA ${item.gpa.trim()}` : ""].filter(Boolean).join(" | ");
        if (extra) out.push(extra);
        if (item.notes.trim()) out.push(item.notes.trim());
        out.push("");
      }
      break;
    }
    case "skills": {
      for (const item of section.items) {
        if (!item.skills.length && !item.label.trim()) continue;
        out.push(compact([item.label.trim() ? `${item.label.trim()}:` : "", item.skills.join(", ")].join(" ")), "");
      }
      break;
    }
    case "certifications": {
      for (const item of section.items) {
        const by = item.issuer.trim() ? ` — ${item.issuer.trim()}` : "";
        const id = item.credentialId.trim() ? `, ID ${item.credentialId.trim()}` : "";
        const dates = formatDateRange(item.dateRange);
        out.push(compact([`${item.name.trim()}${by}${id}`, dates ? `(${dates})` : ""].join(" ")), "");
      }
      break;
    }
    case "projects": {
      for (const item of section.items) {
        const dates = formatDateRange(item.dateRange);
        out.push(compact([item.name.trim(), item.link.trim() ? `— ${item.link.trim()}` : ""].join(" ")));
        if (dates) out.push(dates);
        if (item.description.trim()) out.push(item.description.trim());
        out.push(...item.bullets.map((b) => `- ${b.trim()}`), "");
      }
      break;
    }
    case "languages": {
      for (const item of section.items) {
        const level = item.proficiency.trim();
        out.push(level ? `${item.name.trim()} — ${level}` : item.name.trim());
      }
      break;
    }
    case "custom": {
      for (const item of section.items) {
        const dates = formatDateRange(item.dateRange);
        out.push(compact([item.title.trim(), item.subtitle.trim() ? `— ${item.subtitle.trim()}` : ""].join(" ")));
        const meta = [dates, item.location.trim(), item.link.trim()].filter(Boolean).join(" | ");
        if (meta) out.push(meta);
        if (item.description.trim()) out.push(item.description.trim());
        out.push(...item.bullets.map((b) => `- ${b.trim()}`), "");
      }
      break;
    }
  }

  while (out.length && out[out.length - 1] === "") out.pop();
  return out;
}
