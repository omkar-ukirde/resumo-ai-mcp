import type { ResumeContent } from "@/lib/resume/schema";
import { resumeContentToText } from "@/lib/resume/text";

export type AtsFormatCheck = {
  id: string;
  label: string;
  status: "pass" | "warn" | "fail";
  detail: string;
  weight: number;
};

const METRIC_RE = /\b\d+(?:[.,]\d+)?(?:\s?%|k\b|m\b|ms\b|x\b|\+)/i;
const WEAK_START_RE = /^(?:responsible for|helped to|worked on|assisted with|duties included|tasked with)\b/i;

export function runAtsFormatChecks(content: ResumeContent): { checks: AtsFormatCheck[]; score: number } {
  const checks: AtsFormatCheck[] = [];
  const h = content.header;

  // 1. Contact info
  const hasContact = Boolean(h.name.trim() && h.email.trim());
  const hasExtraContact = Boolean(h.phone.trim() || h.location.trim() || h.linkedin.trim());
  checks.push({
    id: "contact",
    label: "Contact header",
    status: hasContact && hasExtraContact ? "pass" : hasContact ? "warn" : "fail",
    detail: !hasContact
      ? "Add your full name and email address so recruiters and ATS parsers can index your profile."
      : !hasExtraContact
        ? "Consider adding location, phone, or LinkedIn URL."
        : "Name, email, and location/links are present.",
    weight: 20,
  });

  // 2. Core sections
  const visible = content.sections.filter((s) => s.visible && s.items.length > 0);
  const types = new Set(visible.map((s) => s.type));
  const hasExperience = types.has("experience");
  const hasSkills = types.has("skills");
  const hasEducation = types.has("education");
  const missingCore = [
    !hasExperience ? "Experience" : null,
    !hasSkills ? "Skills" : null,
    !hasEducation ? "Education" : null,
  ].filter(Boolean) as string[];

  checks.push({
    id: "sections",
    label: "Standard ATS sections",
    status: missingCore.length === 0 ? "pass" : hasExperience ? "warn" : "fail",
    detail:
      missingCore.length === 0
        ? "Experience, Skills, and Education sections are present and visible."
        : `Missing visible section(s): ${missingCore.join(", ")}.`,
    weight: 20,
  });

  // 3. Experience bullets + measurable outcomes
  const expBullets: string[] = [];
  let rolesWithoutDates = 0;
  for (const s of visible) {
    if (s.type !== "experience") continue;
    for (const item of s.items) {
      expBullets.push(...item.bullets.map((b) => b.trim()).filter(Boolean));
      if (!item.dateRange?.start && !item.dateRange?.end && !item.dateRange?.current) {
        rolesWithoutDates += 1;
      }
    }
  }

  const withMetrics = expBullets.filter((b) => METRIC_RE.test(b)).length;
  const metricRatio = expBullets.length ? withMetrics / expBullets.length : 0;
  checks.push({
    id: "metrics",
    label: "Quantified achievements",
    status: expBullets.length === 0 ? "fail" : metricRatio >= 0.35 ? "pass" : "warn",
    detail:
      expBullets.length === 0
        ? "Add bullet points under your experience roles."
        : `${withMetrics} of ${expBullets.length} experience bullets include concrete numbers or metrics.`,
    weight: 20,
  });

  // 4. Action verbs vs filler openings
  const weakBullets = expBullets.filter((b) => WEAK_START_RE.test(b)).length;
  checks.push({
    id: "action_verbs",
    label: "Action-verb openings",
    status: weakBullets === 0 ? "pass" : "warn",
    detail:
      weakBullets === 0
        ? "No passive filler openings ('Responsible for', 'Worked on') detected."
        : `${weakBullets} bullet${weakBullets === 1 ? "" : "s"} start with passive phrasing. Use 'Improve bullets' to tighten them.`,
    weight: 15,
  });

  // 5. Experience dates
  checks.push({
    id: "dates",
    label: "Employment dates",
    status: !hasExperience ? "warn" : rolesWithoutDates === 0 ? "pass" : "warn",
    detail:
      !hasExperience
        ? "Add at least one role with dates."
        : rolesWithoutDates === 0
          ? "All experience roles have dates for ATS timeline parsing."
          : `${rolesWithoutDates} role${rolesWithoutDates === 1 ? "" : "s"} are missing dates.`,
    weight: 10,
  });

  // 6. Word count / length
  const words = resumeContentToText(content).trim().split(/\s+/).filter(Boolean).length;
  checks.push({
    id: "length",
    label: "Resume length",
    status: words >= 200 && words <= 1000 ? "pass" : words >= 100 && words <= 1300 ? "warn" : "fail",
    detail:
      words < 200
        ? `${words} words — a bit sparse; add concrete project or role details.`
        : words > 1000
          ? `${words} words — consider trimming to stay cleanly within 1–2 pages.`
          : `${words} words — ideal 1–2 page density.`,
    weight: 15,
  });

  const maxScore = checks.reduce((sum, c) => sum + c.weight, 0);
  const earned = checks.reduce((sum, c) => sum + (c.status === "pass" ? c.weight : c.status === "warn" ? c.weight * 0.55 : 0), 0);
  const score = maxScore ? Math.round((earned / maxScore) * 100) : 100;

  return { checks, score };
}
