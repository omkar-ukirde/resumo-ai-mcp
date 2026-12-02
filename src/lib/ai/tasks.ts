import { z } from "zod";
import { resumeContentSchema } from "@/lib/resume/schema";
import { resumeContentToText } from "@/lib/resume/text";
import {
  atsSuggestionsInputSchema,
  atsSuggestionsOutputSchema,
  coverLetterInputSchema,
  coverLetterOutputSchema,
  generateSummaryInputSchema,
  generateSummaryOutputSchema,
  improveBulletsInputSchema,
  improveBulletsOutputSchema,
  parseResumeInputSchema,
  parseResumeOutputSchema,
  tailorInputSchema,
  tailorOutputSchema,
  type AtsSuggestionsInput,
  type AtsSuggestionsOutput,
  type CoverLetterInput,
  type CoverLetterOutput,
  type GenerateSummaryInput,
  type GenerateSummaryOutput,
  type ImproveBulletsInput,
  type ImproveBulletsOutput,
  type ParseResumeInput,
  type ParseResumeOutput,
  type TailorInput,
  type TailorOutput,
} from "./schemas";
import {
  atsSuggestionsPrompt,
  coverLetterPrompt,
  generateSummaryPrompt,
  improveBulletsPrompt,
  parseResumePrompt,
  resumeOutline,
  tailorPrompt,
} from "./prompts";

export const AI_TASK_NAMES = [
  "parse_resume",
  "generate_summary",
  "improve_bullets",
  "cover_letter",
  "ats_suggestions",
  "tailor",
] as const;

export type AiTaskName = (typeof AI_TASK_NAMES)[number];

export function isAiTaskName(value: string): value is AiTaskName {
  return (AI_TASK_NAMES as readonly string[]).includes(value);
}

export type AiTaskInputMap = {
  parse_resume: ParseResumeInput;
  generate_summary: GenerateSummaryInput;
  improve_bullets: ImproveBulletsInput;
  cover_letter: CoverLetterInput;
  ats_suggestions: AtsSuggestionsInput;
  tailor: TailorInput;
};

export type AiTaskOutputMap = {
  parse_resume: ParseResumeOutput;
  generate_summary: GenerateSummaryOutput;
  improve_bullets: ImproveBulletsOutput;
  cover_letter: CoverLetterOutput;
  ats_suggestions: AtsSuggestionsOutput;
  tailor: TailorOutput;
};

export type AiTaskSpec<K extends AiTaskName> = {
  name: K;
  label: string;
  description: string;
  inputSchema: z.ZodType<AiTaskInputMap[K]>;
  outputSchema: z.ZodType<AiTaskOutputMap[K]>;
  buildPrompt: (input: AiTaskInputMap[K]) => { system: string; prompt: string };
  temperature: number;
  maxOutputTokens: number;
};

export const AI_TASKS: { [K in AiTaskName]: AiTaskSpec<K> } = {
  parse_resume: {
    name: "parse_resume",
    label: "Parse resume / LinkedIn PDF",
    description: "Extracts structured resume sections from uploaded PDF, DOCX, LinkedIn PDF or pasted text.",
    inputSchema: parseResumeInputSchema,
    outputSchema: parseResumeOutputSchema,
    buildPrompt: (input) => parseResumePrompt(input),
    temperature: 0,
    maxOutputTokens: 4000,
  },
  generate_summary: {
    name: "generate_summary",
    label: "Generate summary",
    description: "Writes a 2–3 paragraph professional summary grounded strictly in the resume.",
    inputSchema: generateSummaryInputSchema.superRefine((val, ctx) => {
      const parsed = resumeContentSchema.safeParse(val.content);
      if (!parsed.success) {
        ctx.addIssue({ code: "custom", path: ["content"], message: "Invalid resume content." });
      }
    }),
    outputSchema: generateSummaryOutputSchema,
    buildPrompt: (input) => {
      const content = resumeContentSchema.parse(input.content);
      return generateSummaryPrompt({ resumeText: resumeContentToText(content), targetRole: input.targetRole });
    },
    temperature: 0.3,
    maxOutputTokens: 1200,
  },
  improve_bullets: {
    name: "improve_bullets",
    label: "Improve bullets",
    description: "Sharpens existing experience bullets without inventing facts or numbers.",
    inputSchema: improveBulletsInputSchema,
    outputSchema: improveBulletsOutputSchema,
    buildPrompt: (input) => improveBulletsPrompt(input),
    temperature: 0.2,
    maxOutputTokens: 1600,
  },
  cover_letter: {
    name: "cover_letter",
    label: "Write cover letter",
    description: "Drafts a concise 3-paragraph cover letter from the resume and job description.",
    inputSchema: coverLetterInputSchema.superRefine((val, ctx) => {
      const parsed = resumeContentSchema.safeParse(val.content);
      if (!parsed.success) {
        ctx.addIssue({ code: "custom", path: ["content"], message: "Invalid resume content." });
      }
    }),
    outputSchema: coverLetterOutputSchema,
    buildPrompt: (input) => {
      const content = resumeContentSchema.parse(input.content);
      return coverLetterPrompt({
        resumeText: resumeContentToText(content),
        jobDescription: input.jobDescription,
        companyName: input.companyName,
        hiringManager: input.hiringManager,
      });
    },
    temperature: 0.35,
    maxOutputTokens: 1500,
  },
  ats_suggestions: {
    name: "ats_suggestions",
    label: "ATS keyword suggestions",
    description: "Suggests honest placements for missing JD keywords backed by the resume.",
    inputSchema: atsSuggestionsInputSchema,
    outputSchema: atsSuggestionsOutputSchema,
    buildPrompt: (input) => atsSuggestionsPrompt(input),
    temperature: 0.2,
    maxOutputTokens: 1600,
  },
  tailor: {
    name: "tailor",
    label: "Tailor to job description",
    description: "Produces indexed bullet/summary replacement suggestions for a target JD.",
    inputSchema: tailorInputSchema.superRefine((val, ctx) => {
      const parsed = resumeContentSchema.safeParse(val.content);
      if (!parsed.success) {
        ctx.addIssue({ code: "custom", path: ["content"], message: "Invalid resume content." });
      }
    }),
    outputSchema: tailorOutputSchema,
    buildPrompt: (input) => {
      const content = resumeContentSchema.parse(input.content);
      return tailorPrompt({
        outline: resumeOutline(content as unknown as Parameters<typeof resumeOutline>[0]),
        jobDescription: input.jobDescription,
      });
    },
    temperature: 0.2,
    maxOutputTokens: 2000,
  },
};
