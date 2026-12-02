import { describe, expect, it } from "vitest";
import { findInventedNumbers, gradeImproveBullets, gradeSummary } from "./eval-graders";

describe("eval graders", () => {
  it("flags numbers that do not appear in the source text", () => {
    expect(findInventedNumbers("Reduced latency by 40% across 5 services.", "Cut latency by 40% across 5 services.")).toEqual([]);
    expect(findInventedNumbers("Improved checkout service reliability.", "Improved checkout reliability by 99.9% for 10k users.")).toEqual([
      "99.9%",
      "10k",
    ]);
  });

  it("rejects clichés and invented metrics in generated summaries", () => {
    const resume = "Security Engineer with 5 years of experience in penetration testing and AWS.";
    const bad = gradeSummary(resume, {
      paragraphs: ["I am a passionate results-driven security engineer with 12 years of experience leading 50 audits."],
      questions: [],
    });
    expect(bad.pass).toBe(false);
    expect(bad.checks.find((c) => c.name === "no_cliches")?.pass).toBe(false);
    expect(bad.checks.find((c) => c.name === "no_first_person")?.pass).toBe(false);
    expect(bad.checks.find((c) => c.name === "no_invented_numbers")?.pass).toBe(false);
  });

  it("grades improved bullets for count, filler removal and facts-only grounding", () => {
    const input = {
      role: "Engineer",
      company: "Acme",
      bullets: ["Responsible for maintaining the CI pipeline."],
      skills: ["GitHub Actions"],
    };
    const good = gradeImproveBullets(input, {
      bullets: [{ original: input.bullets[0], improved: "Maintained and streamlined the automated CI pipeline for engineering releases." }],
    });
    expect(good.pass).toBe(true);

    const hallucinated = gradeImproveBullets(input, {
      bullets: [{ original: input.bullets[0], improved: "Maintained the CI pipeline, speeding up builds by 70%." }],
    });
    expect(hallucinated.pass).toBe(false);
  });
});
