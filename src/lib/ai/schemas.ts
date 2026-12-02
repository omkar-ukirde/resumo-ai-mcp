import { z } from "zod";

/**
 * Input and output contracts for every AI task. Output schemas are deliberately flat
 * (top-level arrays per section type, dates as short strings): small models are far more
 * reliable with a simple shape than with nested discriminated unions.
 */

const str = (max: number) => z.string().max(max);
export const MAX_SOURCE_CHARS = 12_000;

// ---------------------------------------------------------------------------
// parse_resume
// ---------------------------------------------------------------------------

/** Free-form date the model may write: "Mar 2026", "2021", "Present", "" */
const outDate = str(24);

export const parseResumeInputSchema = z
  .object({
    text: str(MAX_SOURCE_CHARS),
    source: z.enum(["text", "pdf", "docx", "linkedin-pdf"]),
  })
  .strict();
export type ParseResumeInput = z.infer<typeof parseResumeInputSchema>;

export const parseResumeOutputSchema = z
  .object({
    header: z
      .object({
        name: str(120),
        title: str(160),
        email: str(200),
        phone: str(40),
        location: str(120),
        website: str(200),
        linkedin: str(200),
      })
      .strict(),
    summary: str(6000),
    experience: z
      .array(
        z
          .object({
            role: str(160),
            company: str(160),
            location: str(120),
            link: str(300),
            startDate: outDate,
            endDate: outDate,
            bullets: z.array(str(1000)).max(60),
          })
          .strict(),
      )
      .max(50),
    education: z
      .array(
        z
          .object({
            institution: str(160),
            degree: str(160),
            field: str(160),
            location: str(120),
            gpa: str(40),
            notes: str(1000),
            startDate: outDate,
            endDate: outDate,
          })
          .strict(),
      )
      .max(20),
    skills: z
      .array(z.object({ label: str(80), skills: z.array(str(80)).max(100) }).strict())
      .max(30),
    certifications: z
      .array(
        z
          .object({ name: str(200), issuer: str(160), credentialId: str(120), link: str(300), date: outDate })
          .strict(),
      )
      .max(50),
    projects: z
      .array(
        z
          .object({ name: str(200), link: str(300), description: str(2000), startDate: outDate, endDate: outDate, bullets: z.array(str(1000)).max(60) })
          .strict(),
      )
      .max(50),
    languages: z.array(z.object({ name: str(80), proficiency: str(40) }).strict()).max(30),
    custom: z
      .array(
        z
          .object({
            title: str(80),
            items: z.array(z.object({ title: str(200), subtitle: str(200), location: str(120), link: str(300), description: str(2000), startDate: outDate, endDate: outDate, bullets: z.array(str(1000)).max(60) }).strict()).max(50),
          })
          .strict(),
      )
      .max(10),
    /** Anything the model was unsure about or could not place. Shown on the review screen. */
    warnings: z.array(str(240)).max(30),
  })
  .strict();
export type ParseResumeOutput = z.infer<typeof parseResumeOutputSchema>;

// ---------------------------------------------------------------------------
// generate_summary
// ---------------------------------------------------------------------------

export const generateSummaryInputSchema = z
  .object({
    content: z.custom<unknown>(() => true), // validated as ResumeContent by the caller
    targetRole: str(160).optional(),
  })
  .strict();
export type GenerateSummaryInput = { content: unknown; targetRole?: string };

export const generateSummaryOutputSchema = z
  .object({
    paragraphs: z.array(str(1200)).min(1).max(3),
    /** facts the summary leans on that look uncertain or missing, phrased for the user */
    questions: z.array(str(200)).max(5),
  })
  .strict();
export type GenerateSummaryOutput = z.infer<typeof generateSummaryOutputSchema>;

// ---------------------------------------------------------------------------
// improve_bullets
// ---------------------------------------------------------------------------

export const improveBulletsInputSchema = z
  .object({
    role: str(160),
    company: str(160),
    bullets: z.array(str(1000)).min(1).max(20),
    skills: z.array(str(80)).max(40),
  })
  .strict();
export type ImproveBulletsInput = z.infer<typeof improveBulletsInputSchema>;

export const improveBulletsOutputSchema = z
  .object({
    /** same order and count as the input bullets */
    bullets: z.array(z.object({ original: str(1000), improved: str(1000) }).strict()).min(1).max(20),
  })
  .strict();
export type ImproveBulletsOutput = z.infer<typeof improveBulletsOutputSchema>;

// ---------------------------------------------------------------------------
// cover_letter
// ---------------------------------------------------------------------------

export const coverLetterInputSchema = z
  .object({
    content: z.custom<unknown>(() => true), // ResumeContent
    jobDescription: str(MAX_SOURCE_CHARS),
    companyName: str(160),
    hiringManager: str(160),
  })
  .strict();
export type CoverLetterInput = { content: unknown; jobDescription: string; companyName: string; hiringManager: string };

export const coverLetterOutputSchema = z
  .object({
    greeting: str(120),
    paragraphs: z.array(str(1500)).min(2).max(5),
    closing: str(120),
  })
  .strict();
export type CoverLetterOutput = z.infer<typeof coverLetterOutputSchema>;

// ---------------------------------------------------------------------------
// ats_suggestions
// ---------------------------------------------------------------------------

export const atsSuggestionsInputSchema = z
  .object({
    resumeText: str(MAX_SOURCE_CHARS),
    jobDescription: str(MAX_SOURCE_CHARS),
    missingKeywords: z.array(str(80)).max(60),
  })
  .strict();
export type AtsSuggestionsInput = z.infer<typeof atsSuggestionsInputSchema>;

export const atsSuggestionsOutputSchema = z
  .object({
    suggestions: z
      .array(
        z
          .object({
            keyword: str(80),
            where: z.enum(["summary", "skills", "experience"]),
            /** ready-to-paste sentence or bullet, or a skill tag when where === "skills" */
            text: str(400),
            reason: str(200),
          })
          .strict(),
      )
      .max(20),
  })
  .strict();
export type AtsSuggestionsOutput = z.infer<typeof atsSuggestionsOutputSchema>;

// ---------------------------------------------------------------------------
// tailor
// ---------------------------------------------------------------------------

export const tailorInputSchema = z
  .object({
    content: z.custom<unknown>(() => true), // ResumeContent
    jobDescription: str(MAX_SOURCE_CHARS),
  })
  .strict();
export type TailorInput = { content: unknown; jobDescription: string };

export const tailorOutputSchema = z
  .object({
    suggestions: z
      .array(
        z
          .object({
            /** 0-based index into content.sections / its items; itemIndex -1 means the section itself */
            sectionIndex: z.number().int().min(0).max(29),
            itemIndex: z.number().int().min(-1).max(49),
            /** bullet: replace one bullet (bulletIndex); text: replace the item's text/summary field */
            kind: z.enum(["bullet", "summary"]),
            bulletIndex: z.number().int().min(-1).max(59),
            original: str(1000),
            suggested: str(1000),
            reason: str(200),
          })
          .strict(),
      )
      .max(20),
  })
  .strict();
export type TailorOutput = z.infer<typeof tailorOutputSchema>;
