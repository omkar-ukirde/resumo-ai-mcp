import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { normalizeParsedResume } from "../../src/lib/ai/normalize";
import {
  gradeAtsSuggestions,
  gradeCoverLetter,
  gradeImproveBullets,
  gradeParseResume,
  gradeSummary,
  gradeTailor,
  type GradeResult,
} from "../../src/lib/ai/eval-graders";
import {
  atsSuggestionsOutputSchema,
  coverLetterOutputSchema,
  generateSummaryOutputSchema,
  improveBulletsOutputSchema,
  parseResumeOutputSchema,
  tailorOutputSchema,
  type AtsSuggestionsOutput,
  type CoverLetterOutput,
  type GenerateSummaryOutput,
  type ImproveBulletsInput,
  type ImproveBulletsOutput,
  type ParseResumeOutput,
  type TailorOutput,
} from "../../src/lib/ai/schemas";
import type { AiTaskName } from "../../src/lib/ai/tasks";

/**
 * Resumo AI Eval Harness.
 *
 * Usage:
 *   npm run eval                # deterministic mock dry-run (verifies fixtures + graders, zero API spend)
 *   npm run eval -- --live      # runs configured DB model routes over golden fixtures
 *   npm run eval -- --live --k=3 --task=parse_resume
 */

try {
  process.loadEnvFile(".env");
} catch {
  // Optional in CI / mock mode.
}

const FIXTURE_DIR = resolve(process.cwd(), "samples/fixtures");
const linkedinFixture = readFileSync(resolve(FIXTURE_DIR, "linkedin-security.txt"), "utf8");
const jdFixture = readFileSync(resolve(FIXTURE_DIR, "jd-appsec.txt"), "utf8");

// Golden mock outputs used in dry-run mode (also serves as reference examples).
const GOLDEN_PARSE: ParseResumeOutput = {
  header: {
    name: "Priya Nair",
    title: "Senior Application Security Engineer",
    email: "priya.nair@example.com",
    phone: "",
    location: "Bengaluru, Karnataka, India",
    website: "",
    linkedin: "www.linkedin.com/in/priya-nair-sec",
  },
  summary:
    "Application Security Engineer with 6 years of experience securing cloud-native web applications, APIs and CI/CD pipelines. Focus on threat modeling, manual penetration testing and developer-friendly remediation.",
  experience: [
    {
      role: "Senior Application Security Engineer",
      company: "Aegis Cloud Systems",
      location: "Bengaluru, India",
      link: "",
      startDate: "Mar 2023",
      endDate: "Present",
      bullets: [
        "Led threat modeling and penetration testing across 14 customer-facing microservices and GraphQL APIs.",
        "Built automated SAST and dependency scanning gates in GitHub Actions, cutting critical vulnerabilities in release branches by 65%.",
        "Mentored 25 backend engineers on OWASP Top 10 and secure OAuth 2.0 patterns.",
      ],
    },
    {
      role: "Security Engineer",
      company: "Northstar FinTech",
      location: "Pune, India",
      link: "",
      startDate: "Jul 2020",
      endDate: "Feb 2023",
      bullets: [
        "Performed web, mobile and API security assessments for payment workflows prior to PCI-DSS audits.",
        "Developed Python triage scripts that consolidated Burp Suite and Semgrep findings into Jira tickets.",
      ],
    },
  ],
  education: [
    {
      institution: "National Institute of Technology Karnataka",
      degree: "Bachelor of Technology - BTech",
      field: "Computer Science",
      location: "",
      gpa: "",
      notes: "",
      startDate: "2016",
      endDate: "2020",
    },
  ],
  skills: [{ label: "Security", skills: ["Application Security", "Penetration Testing", "AWS Security"] }],
  certifications: [
    { name: "OSCP - Offensive Security Certified Professional", issuer: "", credentialId: "", link: "", date: "" },
    { name: "AWS Certified Security - Specialty", issuer: "", credentialId: "", link: "", date: "" },
  ],
  projects: [],
  languages: [],
  custom: [],
  warnings: [],
};

const GOLDEN_CONTENT = normalizeParsedResume(GOLDEN_PARSE).content;

const BULLETS_INPUT: ImproveBulletsInput = {
  role: "Staff Software Engineer",
  company: "Harborline Logistics",
  bullets: [
    "Responsible for mentoring junior developers and helping to review architecture RFCs.",
    "Worked on the checkout service in TypeScript and Node.js serving 40k daily orders.",
  ],
  skills: ["TypeScript", "Node.js", "PostgreSQL"],
};

const GOLDEN_SUMMARY: GenerateSummaryOutput = {
  paragraphs: [
    "Senior Application Security Engineer with 6 years of experience securing cloud-native web applications, APIs, and CI/CD pipelines, holding OSCP and AWS Certified Security - Specialty certifications.",
    "Led threat modeling and penetration testing across 14 microservices and GraphQL APIs, built automated GitHub Actions security gates that cut critical release vulnerabilities by 65%, and mentored 25 engineers on OWASP Top 10 and OAuth 2.0.",
  ],
  questions: ["How many PCI-DSS assessments did you complete at Northstar FinTech?"],
};

const GOLDEN_BULLETS: ImproveBulletsOutput = {
  bullets: [
    {
      original: BULLETS_INPUT.bullets[0],
      improved: "Mentored junior developers and reviewed architecture RFCs across engineering teams.",
    },
    {
      original: BULLETS_INPUT.bullets[1],
      improved: "Engineered TypeScript and Node.js checkout services handling 40k daily orders.",
    },
  ],
};

const GOLDEN_COVER: CoverLetterOutput = {
  greeting: "Dear Hiring Manager",
  paragraphs: [
    "With 6 years in Application Security, OSCP and AWS Certified Security - Specialty certifications, and hands-on testing of payment workflows, my background directly aligns with Veridian Payments' Staff Application Security Engineer role.",
    "At Aegis Cloud Systems, I led threat modeling and penetration testing across 14 microservices and GraphQL APIs and built GitHub Actions SAST and dependency gates that cut critical release vulnerabilities by 65%. Previously at Northstar FinTech, I assessed payment APIs ahead of PCI-DSS audits and automated Burp Suite and Semgrep triage in Python.",
    "Veridian Payments' focus on REST and GraphQL payment APIs, OAuth 2.0, and developer-partnered remediation matches the exact work I enjoy owning end to end.",
  ],
  closing: "Sincerely",
};

const MISSING_KEYWORDS = ["SCA", "OWASP API Security", "REST", "mTLS"];
const GOLDEN_ATS: AtsSuggestionsOutput = {
  suggestions: [
    {
      keyword: "SCA",
      where: "experience",
      text: "Built automated SAST and SCA dependency scanning gates in GitHub Actions, cutting critical vulnerabilities in release branches by 65%.",
      reason: "Resume already mentions automated dependency scanning in GitHub Actions.",
    },
  ],
};

const GOLDEN_TAILOR: TailorOutput = {
  suggestions: [
    {
      sectionIndex: 1,
      itemIndex: 0,
      kind: "bullet",
      bulletIndex: 1,
      original:
        "Built automated SAST and dependency scanning gates in GitHub Actions, cutting critical vulnerabilities in release branches by 65%.",
      suggested:
        "Built automated SAST and SCA dependency scanning CI/CD security gates in GitHub Actions, cutting critical vulnerabilities in release branches by 65%.",
      reason: "Aligns wording with CI/CD security automation and SCA in the job description without changing facts.",
    },
  ],
};

type EvalCase = {
  task: AiTaskName;
  run: (live: boolean) => Promise<{ grade: GradeResult; model?: string; latencyMs?: number; costUsd?: number }>;
};

async function runLive<K extends AiTaskName>(task: K, input: unknown) {
  const { runAiTask } = await import("../../src/lib/ai/router");
  return runAiTask(task, input as never, { skipQuota: true, timeoutMs: 45_000 });
}

const CASES: EvalCase[] = [
  {
    task: "parse_resume",
    run: async (live) => {
      if (!live) {
        const out = parseResumeOutputSchema.parse(GOLDEN_PARSE);
        return {
          grade: gradeParseResume(linkedinFixture, out, {
            name: "Priya Nair",
            email: "priya.nair@example.com",
            employers: ["Aegis Cloud Systems", "Northstar FinTech"],
            minExperienceCount: 2,
          }),
          model: "mock/golden",
        };
      }
      const res = await runLive("parse_resume", { text: linkedinFixture, source: "linkedin-pdf" });
      return {
        grade: gradeParseResume(linkedinFixture, res.output, {
          name: "Priya Nair",
          email: "priya.nair@example.com",
          employers: ["Aegis Cloud Systems", "Northstar FinTech"],
          minExperienceCount: 2,
        }),
        model: `${res.meta.provider}/${res.meta.model}`,
        latencyMs: res.meta.latencyMs,
        costUsd: res.meta.costUsd,
      };
    },
  },
  {
    task: "generate_summary",
    run: async (live) => {
      if (!live) {
        return { grade: gradeSummary(linkedinFixture, generateSummaryOutputSchema.parse(GOLDEN_SUMMARY)), model: "mock/golden" };
      }
      const res = await runLive("generate_summary", { content: GOLDEN_CONTENT, targetRole: "Staff Application Security Engineer" });
      return {
        grade: gradeSummary(linkedinFixture, res.output),
        model: `${res.meta.provider}/${res.meta.model}`,
        latencyMs: res.meta.latencyMs,
        costUsd: res.meta.costUsd,
      };
    },
  },
  {
    task: "improve_bullets",
    run: async (live) => {
      if (!live) {
        return { grade: gradeImproveBullets(BULLETS_INPUT, improveBulletsOutputSchema.parse(GOLDEN_BULLETS)), model: "mock/golden" };
      }
      const res = await runLive("improve_bullets", BULLETS_INPUT);
      return {
        grade: gradeImproveBullets(BULLETS_INPUT, res.output),
        model: `${res.meta.provider}/${res.meta.model}`,
        latencyMs: res.meta.latencyMs,
        costUsd: res.meta.costUsd,
      };
    },
  },
  {
    task: "cover_letter",
    run: async (live) => {
      if (!live) {
        return { grade: gradeCoverLetter(linkedinFixture, jdFixture, coverLetterOutputSchema.parse(GOLDEN_COVER)), model: "mock/golden" };
      }
      const res = await runLive("cover_letter", {
        content: GOLDEN_CONTENT,
        jobDescription: jdFixture,
        companyName: "Veridian Payments",
        hiringManager: "",
      });
      return {
        grade: gradeCoverLetter(linkedinFixture, jdFixture, res.output),
        model: `${res.meta.provider}/${res.meta.model}`,
        latencyMs: res.meta.latencyMs,
        costUsd: res.meta.costUsd,
      };
    },
  },
  {
    task: "ats_suggestions",
    run: async (live) => {
      if (!live) {
        return { grade: gradeAtsSuggestions(MISSING_KEYWORDS, atsSuggestionsOutputSchema.parse(GOLDEN_ATS)), model: "mock/golden" };
      }
      const res = await runLive("ats_suggestions", {
        resumeText: linkedinFixture,
        jobDescription: jdFixture,
        missingKeywords: MISSING_KEYWORDS,
      });
      return {
        grade: gradeAtsSuggestions(MISSING_KEYWORDS, res.output),
        model: `${res.meta.provider}/${res.meta.model}`,
        latencyMs: res.meta.latencyMs,
        costUsd: res.meta.costUsd,
      };
    },
  },
  {
    task: "tailor",
    run: async (live) => {
      if (!live) {
        return { grade: gradeTailor(GOLDEN_CONTENT, tailorOutputSchema.parse(GOLDEN_TAILOR)), model: "mock/golden" };
      }
      const res = await runLive("tailor", { content: GOLDEN_CONTENT, jobDescription: jdFixture });
      return {
        grade: gradeTailor(GOLDEN_CONTENT, res.output),
        model: `${res.meta.provider}/${res.meta.model}`,
        latencyMs: res.meta.latencyMs,
        costUsd: res.meta.costUsd,
      };
    },
  },
];

function parseArgs() {
  const args = process.argv.slice(2);
  const live = args.includes("--live");
  const kArg = args.find((a) => a.startsWith("--k="));
  const taskArg = args.find((a) => a.startsWith("--task="));
  const k = Math.max(1, Math.min(10, Number(kArg?.split("=")[1] ?? "1") || 1));
  const taskFilter = taskArg?.split("=")[1] ?? null;
  return { live, k, taskFilter };
}

async function main() {
  const { live, k, taskFilter } = parseArgs();
  const selected = taskFilter ? CASES.filter((c) => c.task === taskFilter) : CASES;
  if (!selected.length) {
    console.error(`No eval cases matched --task=${taskFilter}`);
    process.exitCode = 1;
    return;
  }

  console.log(`Resumo Eval Harness (${live ? "LIVE" : "MOCK dry-run"}, k=${k})\n`);
  let allPassed = true;
  let totalCost = 0;

  for (const c of selected) {
    let passes = 0;
    let lastModel = "";
    let latencySum = 0;
    const failureNotes: string[] = [];

    for (let trial = 0; trial < k; trial++) {
      try {
        const res = await c.run(live);
        lastModel = res.model ?? lastModel;
        latencySum += res.latencyMs ?? 0;
        totalCost += res.costUsd ?? 0;
        if (res.grade.pass) {
          passes += 1;
        } else {
          const failed = res.grade.checks.filter((ch) => !ch.pass).map((ch) => `${ch.name}${ch.detail ? ` (${ch.detail})` : ""}`);
          failureNotes.push(`trial ${trial + 1}: ${failed.join(", ")}`);
        }
      } catch (err) {
        failureNotes.push(`trial ${trial + 1}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    const passAtK = passes > 0;
    const passPowK = passes === k;
    if (!passPowK) allPassed = false;
    const avgMs = Math.round(latencySum / k);
    const status = passPowK ? "PASS" : passAtK ? "FLAKY" : "FAIL";
    console.log(
      `[${status}] ${c.task.padEnd(18)} ${passes}/${k}  model=${lastModel || "n/a"}  avg=${avgMs}ms`,
    );
    for (const note of failureNotes) {
      console.log(`       ↳ ${note}`);
    }
  }

  console.log(`\nTotal estimated cost: $${totalCost.toFixed(6)}`);
  if (!allPassed) process.exitCode = 1;
}

void main();
