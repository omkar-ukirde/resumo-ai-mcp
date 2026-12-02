import { toDateRange } from "@/lib/ai/normalize";
import { SECTION_LABELS } from "@/lib/resume/defaults";
import { newId, resumeContentSchema, type ResumeContent, type Section } from "@/lib/resume/schema";

/**
 * Deterministic fallback parser for plain text / LinkedIn PDF text when no AI provider key
 * is configured or the user explicitly chooses local (no-AI) parsing. Extracts contact details
 * and splits standard resume headings cleanly so users can still import without an API key.
 */

const HEADING_MAP: Array<{ pattern: RegExp; type: Section["type"] | "contact" }> = [
  { pattern: /^contact$/i, type: "contact" },
  { pattern: /^(?:professional\s+)?(?:summary|about|profile|objective)$/i, type: "summary" },
  { pattern: /^(?:work\s+|professional\s+)?experience$/i, type: "experience" },
  { pattern: /^education$/i, type: "education" },
  { pattern: /^(?:top\s+|technical\s+|core\s+)?skills$/i, type: "skills" },
  { pattern: /^(?:licenses?\s*(?:&|and)\s*)?certifications?$/i, type: "certifications" },
  { pattern: /^(?:selected\s+)?projects?$/i, type: "projects" },
  { pattern: /^languages?$/i, type: "languages" },
];

const DATE_RANGE_LINE =
  /((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}|\d{4})\s*[-–—to]+\s*((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}|\d{4}|Present|Current|Now)/i;

function matchHeading(line: string): Section["type"] | "contact" | null {
  const clean = line.replace(/[:\-_]+$/, "").trim();
  if (!clean || clean.length > 48) return null;
  for (const h of HEADING_MAP) {
    if (h.pattern.test(clean)) return h.type;
  }
  return null;
}

export function parseResumeLocally(rawText: string): { content: ResumeContent; warnings: string[] } {
  const text = rawText.replace(/\r\n?/g, "\n").trim();
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);

  const email = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.exec(text)?.[0] ?? "";
  const phone = /(?:\+?\d[\d\s().-]{8,}\d)/.exec(text)?.[0]?.trim() ?? "";
  const linkedin = /(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[A-Za-z0-9_-]+/i.exec(text)?.[0] ?? "";
  const websiteMatch = text
    .match(/https?:\/\/[^\s|,)]+/gi)
    ?.find((u) => !/linkedin\.com/i.test(u));

  // Bucket lines by heading
  const buckets = new Map<string, string[]>();
  let current = "preamble";
  buckets.set(current, []);

  for (const line of lines) {
    const heading = matchHeading(line);
    if (heading) {
      current = heading;
      if (!buckets.has(current)) buckets.set(current, []);
      continue;
    }
    buckets.get(current)!.push(line);
  }

  // Try to locate name + title from preamble (or first non-contact lines in LinkedIn PDF)
  const preamble = (buckets.get("preamble") ?? []).filter(
    (l) => !l.includes("@") && !/linkedin\.com/i.test(l) && !/^\+?\d[\d\s().-]{7,}$/.test(l),
  );
  const name = (preamble[0] ?? "").slice(0, 120);
  const title = (preamble[1] && preamble[1].length < 100 ? preamble[1] : "").slice(0, 160);

  const sections: Section[] = [];

  const summaryLines = buckets.get("summary") ?? [];
  if (summaryLines.length) {
    sections.push({
      id: newId(),
      type: "summary",
      title: SECTION_LABELS.summary,
      visible: true,
      items: [{ id: newId(), text: summaryLines.join(" ").slice(0, 6000) }],
    });
  }

  const expLines = buckets.get("experience") ?? [];
  if (expLines.length) {
    const items: Array<{
      id: string;
      role: string;
      company: string;
      location: string;
      link: string;
      dateRange?: ReturnType<typeof toDateRange>;
      bullets: string[];
    }> = [];
    let active: (typeof items)[number] | null = null;

    for (const line of expLines) {
      const isBullet = /^[-•*▪●◦]\s+/.test(line);
      const dateMatch = DATE_RANGE_LINE.exec(line);
      if (isBullet) {
        if (!active) {
          active = { id: newId(), role: "", company: "", location: "", link: "", bullets: [] };
          items.push(active);
        }
        active.bullets.push(line.replace(/^[-•*▪●◦]\s+/, "").trim());
      } else if (dateMatch) {
        const range = toDateRange(dateMatch[1], dateMatch[2]);
        const beforeDate = line.slice(0, dateMatch.index).replace(/[—–\-|,(]+$/, "").trim();
        if (beforeDate) {
          const parts = beforeDate.split(/\s+[—–-]\s+|\s+at\s+/i);
          active = {
            id: newId(),
            company: (parts[0] ?? "").slice(0, 160),
            role: (parts[1] ?? parts[0] ?? "").slice(0, 160),
            location: "",
            link: "",
            dateRange: range,
            bullets: [],
          };
          items.push(active);
        } else if (active && !active.dateRange) {
          active.dateRange = range;
        } else {
          active = { id: newId(), role: "", company: "", location: "", link: "", dateRange: range, bullets: [] };
          items.push(active);
        }
      } else if (!active || active.bullets.length > 0) {
        active = { id: newId(), company: line.slice(0, 160), role: "", location: "", link: "", bullets: [] };
        items.push(active);
      } else if (!active.role) {
        active.role = line.slice(0, 160);
      } else if (!active.location && line.length < 60) {
        active.location = line.slice(0, 120);
      } else {
        active.bullets.push(line);
      }
    }

    if (items.length) {
      sections.push({ id: newId(), type: "experience", title: SECTION_LABELS.experience, visible: true, items });
    }
  }

  const eduLines = buckets.get("education") ?? [];
  if (eduLines.length) {
    const dateMatch = DATE_RANGE_LINE.exec(eduLines.join(" "));
    sections.push({
      id: newId(),
      type: "education",
      title: SECTION_LABELS.education,
      visible: true,
      items: [
        {
          id: newId(),
          institution: (eduLines[0] ?? "").slice(0, 160),
          degree: (eduLines[1] ?? "").slice(0, 160),
          field: "",
          location: "",
          gpa: "",
          notes: eduLines.slice(2).filter((l) => !DATE_RANGE_LINE.test(l)).join(" · ").slice(0, 1000),
          dateRange: dateMatch ? toDateRange(dateMatch[1], dateMatch[2]) : undefined,
        },
      ],
    });
  }

  const skillLines = buckets.get("skills") ?? [];
  if (skillLines.length) {
    const groups: Array<{ id: string; label: string; skills: string[] }> = [];
    const loose: string[] = [];
    for (const line of skillLines) {
      const colon = line.indexOf(":");
      if (colon > 0 && colon < 32) {
        const label = line.slice(0, colon).trim();
        const skills = line
          .slice(colon + 1)
          .split(/[,|•·]/)
          .map((s) => s.trim())
          .filter(Boolean);
        if (skills.length) groups.push({ id: newId(), label, skills });
      } else {
        loose.push(
          ...line
            .split(/[,|•·]/)
            .map((s) => s.trim())
            .filter(Boolean),
        );
      }
    }
    if (loose.length) groups.push({ id: newId(), label: "Skills", skills: Array.from(new Set(loose)).slice(0, 80) });
    if (groups.length) {
      sections.push({ id: newId(), type: "skills", title: SECTION_LABELS.skills, visible: true, items: groups });
    }
  }

  const certLines = buckets.get("certifications") ?? [];
  if (certLines.length) {
    sections.push({
      id: newId(),
      type: "certifications",
      title: SECTION_LABELS.certifications,
      visible: true,
      items: certLines.slice(0, 30).map((name) => ({
        id: newId(),
        name: name.replace(/^[-•*]\s+/, "").slice(0, 200),
        issuer: "",
        credentialId: "",
        link: "",
      })),
    });
  }

  const warnings = [
    "Parsed locally without AI. Review job titles, dates, and sections before saving.",
  ];

  return {
    content: resumeContentSchema.parse({
      header: {
        name,
        title,
        email,
        phone,
        location: "",
        website: websiteMatch ?? "",
        linkedin,
      },
      sections,
    }),
    warnings,
  };
}
