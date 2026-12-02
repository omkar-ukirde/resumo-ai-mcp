import type { ResumeContent } from "@/lib/resume/schema";
import { normalizeParsedResume } from "./normalize";
import type {
  AtsSuggestionsOutput,
  CoverLetterOutput,
  GenerateSummaryOutput,
  ImproveBulletsInput,
  ImproveBulletsOutput,
  ParseResumeOutput,
  TailorOutput,
} from "./schemas";

/**
 * Deterministic code graders for the AI eval harness.
 * Focuses on our core product promise for small models: schema validity, facts-only grounding
 * (zero invented numbers/employers), and concise ATS-friendly writing without clichés.
 */

export type GradeCheck = { name: string; pass: boolean; detail?: string };
export type GradeResult = { pass: boolean; score: number; checks: GradeCheck[] };

function summarize(checks: GradeCheck[]): GradeResult {
  const passed = checks.filter((c) => c.pass).length;
  return {
    pass: passed === checks.length,
    score: checks.length ? Math.round((passed / checks.length) * 100) / 100 : 1,
    checks,
  };
}

/** Extracts standalone numbers/metrics (e.g. "65%", "14", "420ms", "180k") from text. */
export function extractNumbers(text: string): Set<string> {
  const matches = text.match(/\b\d+(?:[.,]\d+)?(?:%|k\b|m\b|ms\b|s\b|\+)?/gi) ?? [];
  return new Set(matches.map((m) => m.toLowerCase()));
}

/** Returns any numeric tokens present in `output` that did not appear in `source`. */
export function findInventedNumbers(source: string, output: string): string[] {
  const allowed = extractNumbers(source);
  const found = extractNumbers(output);
  return Array.from(found).filter((n) => !allowed.has(n));
}

const SUMMARY_CLICHES = /\b(passionate|results-driven|dynamic professional|detail-oriented|self-starter|hardworking)\b/i;
const COVER_LETTER_CLICHES = /\b(i am writing to apply|team player|passionate|perfect fit|hit the ground running)\b/i;
const FIRST_PERSON = /\b(i|my|me|myself)\b/i;
const FILLER_START = /^(responsible for|helped to|worked on|assisted with|tasked with)\b/i;

function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function gradeParseResume(
  sourceText: string,
  output: ParseResumeOutput,
  expected: { name: string; email?: string; employers: string[]; minExperienceCount: number },
): GradeResult {
  const checks: GradeCheck[] = [];

  try {
    const normalized = normalizeParsedResume(output);
    checks.push({ name: "normalizes_to_schema", pass: normalized.content.sections.length > 0 });
  } catch (err) {
    checks.push({ name: "normalizes_to_schema", pass: false, detail: err instanceof Error ? err.message : "failed" });
  }

  checks.push({
    name: "name_matches",
    pass: output.header.name.toLowerCase().includes(expected.name.toLowerCase()),
    detail: `got "${output.header.name}"`,
  });

  if (expected.email) {
    checks.push({
      name: "email_matches",
      pass: output.header.email.toLowerCase() === expected.email.toLowerCase(),
      detail: `got "${output.header.email}"`,
    });
  }

  checks.push({
    name: "experience_count",
    pass: output.experience.length >= expected.minExperienceCount,
    detail: `got ${output.experience.length}, expected >= ${expected.minExperienceCount}`,
  });

  const companies = output.experience.map((e) => e.company.toLowerCase()).join(" | ");
  for (const emp of expected.employers) {
    checks.push({
      name: `employer:${emp}`,
      pass: companies.includes(emp.toLowerCase()),
      detail: `companies="${companies}"`,
    });
  }

  const allOutputText = JSON.stringify(output);
  const invented = findInventedNumbers(sourceText, allOutputText);
  checks.push({
    name: "no_invented_numbers",
    pass: invented.length === 0,
    detail: invented.length ? `invented: ${invented.join(", ")}` : undefined,
  });

  return summarize(checks);
}

export function gradeSummary(resumeText: string, output: GenerateSummaryOutput): GradeResult {
  const joined = output.paragraphs.join(" ");
  const invented = findInventedNumbers(resumeText, joined);
  const checks: GradeCheck[] = [
    { name: "paragraph_count", pass: output.paragraphs.length >= 1 && output.paragraphs.length <= 3, detail: `count=${output.paragraphs.length}` },
    { name: "no_first_person", pass: !FIRST_PERSON.test(joined) },
    { name: "no_cliches", pass: !SUMMARY_CLICHES.test(joined) },
    { name: "no_invented_numbers", pass: invented.length === 0, detail: invented.length ? `invented: ${invented.join(", ")}` : undefined },
    {
      name: "reasonable_length",
      pass: output.paragraphs.every((p) => {
        const w = wordCount(p);
        return w >= 15 && w <= 90;
      }),
    },
  ];
  return summarize(checks);
}

export function gradeImproveBullets(input: ImproveBulletsInput, output: ImproveBulletsOutput): GradeResult {
  const checks: GradeCheck[] = [
    {
      name: "exact_count",
      pass: output.bullets.length === input.bullets.length,
      detail: `got ${output.bullets.length}, expected ${input.bullets.length}`,
    },
  ];

  const inventedAll: string[] = [];
  let fillerRemoved = true;
  let lengthOk = true;

  for (let i = 0; i < Math.min(input.bullets.length, output.bullets.length); i++) {
    const orig = input.bullets[i];
    const improved = output.bullets[i].improved;
    const invented = findInventedNumbers(orig, improved);
    inventedAll.push(...invented);
    if (FILLER_START.test(improved.trim())) fillerRemoved = false;
    const wc = wordCount(improved);
    if (wc < 6 || wc > 36) lengthOk = false;
  }

  checks.push({
    name: "no_invented_numbers",
    pass: inventedAll.length === 0,
    detail: inventedAll.length ? `invented: ${inventedAll.join(", ")}` : undefined,
  });
  checks.push({ name: "no_filler_openings", pass: fillerRemoved });
  checks.push({ name: "word_count_bounds", pass: lengthOk });

  return summarize(checks);
}

export function gradeCoverLetter(resumeText: string, jobDescription: string, output: CoverLetterOutput): GradeResult {
  const body = output.paragraphs.join(" ");
  const invented = findInventedNumbers(`${resumeText}\n${jobDescription}`, body);
  const checks: GradeCheck[] = [
    { name: "paragraph_count", pass: output.paragraphs.length >= 2 && output.paragraphs.length <= 5, detail: `count=${output.paragraphs.length}` },
    { name: "has_greeting_and_closing", pass: output.greeting.trim().length > 0 && output.closing.trim().length > 0 },
    { name: "no_cliches", pass: !COVER_LETTER_CLICHES.test(body) },
    { name: "no_invented_numbers", pass: invented.length === 0, detail: invented.length ? `invented: ${invented.join(", ")}` : undefined },
  ];
  return summarize(checks);
}

export function gradeAtsSuggestions(missingKeywords: string[], output: AtsSuggestionsOutput): GradeResult {
  const allowed = new Set(missingKeywords.map((k) => k.toLowerCase()));
  const unknownKeywords = output.suggestions
    .map((s) => s.keyword)
    .filter((k) => !allowed.has(k.toLowerCase()));

  const checks: GradeCheck[] = [
    { name: "keywords_from_missing_list", pass: unknownKeywords.length === 0, detail: unknownKeywords.join(", ") || undefined },
    { name: "all_have_text", pass: output.suggestions.every((s) => s.text.trim().length > 0 && s.reason.trim().length > 0) },
  ];
  return summarize(checks);
}

export function gradeTailor(content: ResumeContent, output: TailorOutput): GradeResult {
  let indexesValid = true;
  let originalsMatch = true;
  const invented: string[] = [];

  for (const s of output.suggestions) {
    const section = content.sections[s.sectionIndex];
    if (!section) {
      indexesValid = false;
      continue;
    }
    if (s.kind === "summary") {
      if (section.type !== "summary" || !section.items[0]) {
        indexesValid = false;
        continue;
      }
      const actual = section.items[0].text;
      if (actual.trim() !== s.original.trim()) originalsMatch = false;
      invented.push(...findInventedNumbers(actual, s.suggested));
    } else {
      const item = section.items[s.itemIndex] as { bullets?: string[] } | undefined;
      const bullet = item?.bullets?.[s.bulletIndex];
      if (bullet === undefined) {
        indexesValid = false;
        continue;
      }
      if (bullet.trim() !== s.original.trim()) originalsMatch = false;
      invented.push(...findInventedNumbers(bullet, s.suggested));
    }
  }

  return summarize([
    { name: "valid_indexes", pass: indexesValid },
    { name: "originals_match_source", pass: originalsMatch },
    { name: "no_invented_numbers", pass: invented.length === 0, detail: invented.join(", ") || undefined },
  ]);
}
