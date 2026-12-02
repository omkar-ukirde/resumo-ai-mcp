import { describe, expect, it } from "vitest";
import { createBlankContent, createBlankResume, createSection, DEFAULT_THEME } from "./defaults";
import { formatDateRange, resumeContentSchema, resumeDocumentSchema, resumePatchSchema } from "./schema";
import { resumeToText } from "./text";

function sampleResume() {
  const resume = createBlankResume("r1", "Omkar Ukirde — Resume");
  resume.content.header = {
    name: "Omkar Ukirde",
    title: "Offensive AI Security",
    email: "ukirdeom@gmail.com",
    phone: "+91 88063 23696",
    location: "Pune, India",
    website: "",
    linkedin: "linkedin.com/in/omkar-ukirde007",
  };
  const [summary, experience, education, skills] = resume.content.sections;
  if (summary.type === "summary") summary.items[0].text = "OSCP certified security professional.\n7+ years of experience.";
  if (experience.type === "experience") {
    experience.items.push({
      id: "e1",
      role: "Senior Security Consultant",
      company: "Payatu",
      location: "Pune",
      link: "",
      dateRange: { start: { year: 2026, month: 3 }, current: true },
      bullets: ["Lead AI red teaming engagements.", "Built agentic pentest pipelines."],
    });
  }
  if (education.type === "education") {
    education.items.push({ id: "ed1", institution: "IIIT Pune", degree: "B.E.", field: "IT", location: "", gpa: "65.92%", notes: "", dateRange: { start: { year: 2013, month: 6 }, end: { year: 2018, month: 4 } } });
  }
  if (skills.type === "skills") {
    skills.items.push({ id: "s1", label: "AI Security", skills: ["AI Red Teaming", "LLM Security"] });
  }
  const hidden = createSection("languages");
  if (hidden.type === "languages") hidden.items.push({ id: "l1", name: "English", proficiency: "Native" });
  hidden.visible = false;
  resume.content.sections.push(hidden);
  return resume;
}

describe("resume schema", () => {
  it("round-trips a blank resume", () => {
    const resume = createBlankResume("abc");
    expect(resumeDocumentSchema.safeParse(resume).success).toBe(true);
    expect(resume.theme).toEqual(DEFAULT_THEME);
  });

  it("round-trips a filled resume", () => {
    const resume = sampleResume();
    const parsed = resumeDocumentSchema.safeParse(resume);
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data).toEqual(resume);
  });

  it("rejects unknown template ids and malformed accents", () => {
    const resume = createBlankResume("abc");
    expect(resumeDocumentSchema.safeParse({ ...resume, templateId: "fancy" }).success).toBe(false);
    expect(resumeDocumentSchema.safeParse({ ...resume, theme: { ...resume.theme, accent: "green" } }).success).toBe(false);
  });

  it("rejects items in a section whose shape does not match the section type", () => {
    const content = createBlankContent();
    const experience = content.sections[1];
    if (experience.type === "experience") {
      // @ts-expect-error deliberately wrong shape
      experience.items.push({ id: "x", institution: "MIT" });
    }
    expect(resumeContentSchema.safeParse(content).success).toBe(false);
  });

  it("requires a version on patches and rejects fields outside the editable set", () => {
    expect(resumePatchSchema.safeParse({ title: "New" }).success).toBe(false);
    expect(resumePatchSchema.safeParse({ version: 1, title: "New" }).success).toBe(true);
    expect(resumePatchSchema.safeParse({ version: 1, userId: "someone-else" }).success).toBe(false);
  });
});

describe("formatDateRange", () => {
  it("formats the cases a resume needs", () => {
    expect(formatDateRange({ start: { year: 2026, month: 3 }, current: true })).toBe("Mar 2026 – Present");
    expect(formatDateRange({ start: { year: 2021 }, end: { year: 2023 } })).toBe("2021 – 2023");
    expect(formatDateRange({ start: { year: 2019, month: 7 } })).toBe("Jul 2019");
    expect(formatDateRange({ end: { year: 2018, month: 4 } })).toBe("Apr 2018");
    expect(formatDateRange({ current: true })).toBe("Present");
    expect(formatDateRange(undefined)).toBe("");
  });

  it("ignores end when current is set", () => {
    expect(formatDateRange({ start: { year: 2020 }, end: { year: 2021 }, current: true })).toBe("2020 – Present");
  });
});

describe("resumeToText", () => {
  it("renders in reading order with contact on one line and hidden sections omitted", () => {
    const text = resumeToText(sampleResume());
    const lines = text.split("\n");
    expect(lines[0]).toBe("Omkar Ukirde");
    expect(lines[1]).toBe("Offensive AI Security");
    expect(lines[2]).toBe("ukirdeom@gmail.com | +91 88063 23696 | Pune, India | linkedin.com/in/omkar-ukirde007");
    expect(text).toContain("SUMMARY");
    expect(text).toContain("OSCP certified security professional.");
    expect(text).toContain("EXPERIENCE");
    expect(text).toContain("Senior Security Consultant — Payatu");
    expect(text).toContain("Mar 2026 – Present (Pune)");
    expect(text).toContain("- Lead AI red teaming engagements.");
    expect(text).toContain("B.E., IT — IIIT Pune");
    expect(text).toContain("Jun 2013 – Apr 2018 | GPA 65.92%");
    expect(text).toContain("AI Security: AI Red Teaming, LLM Security");
    expect(text).not.toContain("LANGUAGES");
    expect(text).not.toContain("English");
    // reading order: summary before experience before education before skills
    expect(text.indexOf("SUMMARY")).toBeLessThan(text.indexOf("EXPERIENCE"));
    expect(text.indexOf("EXPERIENCE")).toBeLessThan(text.indexOf("EDUCATION"));
    expect(text.indexOf("EDUCATION")).toBeLessThan(text.indexOf("SKILLS"));
  });

  it("ends with a single newline and no long blank runs", () => {
    const text = resumeToText(sampleResume());
    expect(text.endsWith("\n")).toBe(true);
    expect(text.endsWith("\n\n")).toBe(false);
    expect(text).not.toMatch(/\n{3,}/);
  });

  it("renders an empty resume without empty section headings", () => {
    const text = resumeToText(createBlankResume("x"));
    expect(text).toBe("\n");
  });
});
