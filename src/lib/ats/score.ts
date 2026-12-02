import type { ResumeContent } from "@/lib/resume/schema";
import { resumeContentToText } from "@/lib/resume/text";
import { runAtsFormatChecks, type AtsFormatCheck } from "./format";
import { matchKeywords } from "./keywords";

export type AtsReport = {
  score: number;
  formatScore: number;
  keywordScore: number | null;
  matchedKeywords: string[];
  missingKeywords: string[];
  checks: AtsFormatCheck[];
};

/**
 * Computes a deterministic 0–100 ATS score.
 * Without a job description: 100% formatting/structure checks.
 * With a job description: 60% keyword match + 40% formatting/structure checks.
 */
export function analyzeResumeAts(content: ResumeContent, jobDescription = ""): AtsReport {
  const { checks, score: formatScore } = runAtsFormatChecks(content);
  const jd = jobDescription.trim();

  if (!jd) {
    return {
      score: formatScore,
      formatScore,
      keywordScore: null,
      matchedKeywords: [],
      missingKeywords: [],
      checks,
    };
  }

  const resumeText = resumeContentToText(content);
  const kw = matchKeywords(resumeText, jd);
  const score = Math.round(kw.score * 0.6 + formatScore * 0.4);

  return {
    score,
    formatScore,
    keywordScore: kw.score,
    matchedKeywords: kw.matched,
    missingKeywords: kw.missing,
    checks,
  };
}
