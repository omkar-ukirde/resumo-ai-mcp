import { expect, test } from "@playwright/test";
import { createBlankResume } from "../src/lib/resume/defaults";
import { TEMPLATE_IDS, type TemplateId } from "../src/lib/resume/schema";
import { createResume, patchResume, signUp } from "./helpers";
import { assertReadingOrder, pdfText } from "../scripts/pdf/pdf";

/**
 * ATS readability: every template must print to a PDF whose extracted text contains the
 * resume's content in reading order, with embedded fonts and real page breaks.
 */
function richResume(title: string) {
  const resume = createBlankResume("", title);
  resume.content.header = {
    name: "Omkar Ukirde",
    title: "Offensive AI Security",
    email: "ukirdeom@gmail.com",
    phone: "+91 88063 23696",
    location: "Pune, Maharashtra, India",
    website: "omkar.dev",
    linkedin: "linkedin.com/in/omkar-ukirde007",
  };
  const [summary, experience, education, skills] = resume.content.sections;
  if (summary.type === "summary") {
    summary.items[0].text = "OSCP and C-AI/MLPen certified security professional with 7+ years of experience.";
  }
  if (experience.type === "experience") {
    experience.items = [
      { id: "x1", role: "Senior Security Consultant", company: "Payatu", location: "Pune, India", link: "", dateRange: { start: { year: 2026, month: 3 }, current: true }, bullets: ["Lead targeted AI red teaming engagements for a global client portfolio.", "Architect AI applications and agentic pipelines (LangGraph, LLM APIs)."] },
      { id: "x2", role: "Assistant Manager", company: "KPMG India", location: "India", link: "", dateRange: { start: { year: 2025, month: 4 }, end: { year: 2026, month: 3 } }, bullets: ["Designed and executed RAG security assessments.", "Conducted agentic system (LLM agent) red teaming."] },
      { id: "x3", role: "Cyber Security Consultant", company: "KPMG India", location: "Pune, India", link: "", dateRange: { start: { year: 2023, month: 4 }, end: { year: 2025, month: 4 } }, bullets: ["Carried out penetration testing of web, API, network and AI/ML applications."] },
    ];
  }
  if (education.type === "education") {
    education.items = [{ id: "e1", institution: "International Institute of Information Technology, Pune", degree: "B.E.", field: "Information Technology", location: "", gpa: "65.92%", notes: "", dateRange: { start: { year: 2013, month: 6 }, end: { year: 2018, month: 4 } } }];
  }
  if (skills.type === "skills") {
    skills.items = [{ id: "s1", label: "AI & LLM Security", skills: ["AI Red Teaming", "Adversarial Machine Learning", "GenAI & LLM Security"] }];
  }
  resume.content.sections.push({
    id: "certs",
    type: "certifications",
    title: "Certifications",
    visible: true,
    items: [{ id: "c1", name: "Offensive Security Certified Professional (OSCP)", issuer: "Offensive Security", credentialId: "OS-101-018401", link: "", dateRange: undefined }],
  });
  return resume;
}

const IN_ORDER = [
  "Omkar Ukirde",
  "Offensive AI Security",
  "ukirdeom@gmail.com",
  "Summary",
  "OSCP and C-AI/MLPen certified security professional",
  "Experience",
  "Senior Security Consultant",
  "Payatu",
  "Mar 2026 – Present",
  "Lead targeted AI red teaming engagements",
  "Assistant Manager",
  "KPMG India",
  "Apr 2025 – Mar 2026",
  "Cyber Security Consultant",
  "Education",
  "International Institute of Information Technology",
  "Jun 2013 – Apr 2018",
  "Skills",
  "AI & LLM Security: AI Red Teaming, Adversarial Machine Learning",
  "Certifications",
  "Offensive Security Certified Professional (OSCP)",
];

test.describe("ATS readability", () => {
  for (const template of TEMPLATE_IDS) {
    test(`template "${template}": PDF text is complete, in order, with embedded fonts`, async ({ page }) => {
      await signUp(page);
      const content = richResume(`ats-${template}`).content;
      const created = await createResume(page, { title: `ats-${template}`, templateId: template as TemplateId, content });
      await patchResume(page, created.id, created.version, { theme: { accent: "#1e3a8a", font: "inter", fontSize: "md", lineHeight: "normal", margin: "normal" } });

      await page.goto(`/r/${created.id}/print`, { waitUntil: "networkidle" });
      await page.evaluate(() => document.fonts.ready);
      const pdf = new Uint8Array(await page.pdf({ printBackground: true, preferCSSPageSize: true }));

      const { pages, text } = await pdfText(pdf);
      expect(pages, "a resume this short must not spill past one page").toBe(1);
      expect(text).not.toMatch(/[\uFFFD]/);

      const problems = assertReadingOrder(text, IN_ORDER);
      expect(problems, problems.join("\n")).toEqual([]);

      // Correctly mapped glyphs: webfonts must carry real Unicode maps into the PDF, or
      // dashes and ampersands come out as wrong characters (or nothing) in ATS parsers.
      expect(text).toContain("Mar 2026 – Present");
      expect(text).toContain("AI & LLM Security");
      expect(text).toContain("Senior Security Consultant — Payatu");

      // Same content from the text export, in the same order
      const txt = await page.request.get(`/api/resumes/${created.id}/text`);
      expect(txt.status()).toBe(200);
      expect(txt.headers()["content-type"]).toContain("text/plain");
      expect(txt.headers()["content-disposition"]).toContain("attachment");
      expect(await txt.text()).toContain("Omkar Ukirde");
    });
  }
});
