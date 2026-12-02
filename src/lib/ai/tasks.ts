import { z } from "zod";
import { resumeContentSchema } from "@/lib/resume/schema";
import { resumeContentToText } from "@/lib/resume/text";
import {
  atsSuggestionsInputSchema,
  atsSuggestionsOutputSchema,
  buildFromPromptInputSchema,
  copilotChatInputSchema,
  copilotChatOutputSchema,
  coverLetterInputSchema,
  coverLetterOutputSchema,
  generateBulletsInputSchema,
  generateBulletsOutputSchema,
  generateSummaryInputSchema,
  generateSummaryOutputSchema,
  improveBulletsInputSchema,
  improveBulletsOutputSchema,
  parseResumeInputSchema,
  parseResumeOutputSchema,
  reviewResumeInputSchema,
  reviewResumeOutputSchema,
  tailorInputSchema,
  tailorOutputSchema,
  type AtsSuggestionsInput,
  type AtsSuggestionsOutput,
  type BuildFromPromptInput,
  type CopilotChatInput,
  type CopilotChatOutput,
  type CoverLetterInput,
  type CoverLetterOutput,
  type GenerateBulletsInput,
  type GenerateBulletsOutput,
  type GenerateSummaryInput,
  type GenerateSummaryOutput,
  type ImproveBulletsInput,
  type ImproveBulletsOutput,
  type ParseResumeInput,
  type ParseResumeOutput,
  type ReviewResumeInput,
  type ReviewResumeOutput,
  type TailorInput,
  type TailorOutput,
} from "./schemas";
import {
  atsSuggestionsPrompt,
  buildFromPromptPrompt,
  copilotChatPrompt,
  coverLetterPrompt,
  generateBulletsPrompt,
  generateSummaryPrompt,
  improveBulletsPrompt,
  parseResumePrompt,
  resumeOutline,
  reviewResumePrompt,
  tailorPrompt,
} from "./prompts";

export const AI_TASK_NAMES = [
  "parse_resume",
  "generate_summary",
  "improve_bullets",
  "cover_letter",
  "ats_suggestions",
  "tailor",
  "copilot_chat",
  "review_resume",
  "generate_bullets",
  "build_from_prompt",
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
  copilot_chat: CopilotChatInput;
  review_resume: ReviewResumeInput;
  generate_bullets: GenerateBulletsInput;
  build_from_prompt: BuildFromPromptInput;
};

export type AiTaskOutputMap = {
  parse_resume: ParseResumeOutput;
  generate_summary: GenerateSummaryOutput;
  improve_bullets: ImproveBulletsOutput;
  cover_letter: CoverLetterOutput;
  ats_suggestions: AtsSuggestionsOutput;
  tailor: TailorOutput;
  copilot_chat: CopilotChatOutput;
  review_resume: ReviewResumeOutput;
  generate_bullets: GenerateBulletsOutput;
  build_from_prompt: ParseResumeOutput;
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

function withValidContent<T extends { content: unknown }>(schema: z.ZodType<T>) {
  return schema.superRefine((val, ctx) => {
    const parsed = resumeContentSchema.safeParse(val.content);
    if (!parsed.success) {
      ctx.addIssue({ code: "custom", path: ["content"], message: "Invalid resume content." });
    }
  });
}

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
    inputSchema: withValidContent(generateSummaryInputSchema),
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
    inputSchema: withValidContent(coverLetterInputSchema),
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
    inputSchema: withValidContent(tailorInputSchema),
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
  copilot_chat: {
    name: "copilot_chat",
    label: "AI Resume Copilot",
    description: "Conversational resume coach that answers questions and proposes one-click structured edits.",
    inputSchema: withValidContent(copilotChatInputSchema),
    outputSchema: copilotChatOutputSchema,
    buildPrompt: (input) => {
      const content = resumeContentSchema.parse(input.content);
      return copilotChatPrompt({
        outline: resumeOutline(content as unknown as Parameters<typeof resumeOutline>[0]),
        resumeText: resumeContentToText(content),
        messages: input.messages,
        jobDescription: input.jobDescription,
      });
    },
    temperature: 0.3,
    maxOutputTokens: 2400,
  },
  review_resume: {
    name: "review_resume",
    label: "AI Fix Mistakes (whole-resume audit)",
    description: "Scans the full resume for grammar, tense, clarity, filler, and impact issues with one-click fixes.",
    inputSchema: withValidContent(reviewResumeInputSchema),
    outputSchema: reviewResumeOutputSchema,
    buildPrompt: (input) => {
      const content = resumeContentSchema.parse(input.content);
      return reviewResumePrompt({
        outline: resumeOutline(content as unknown as Parameters<typeof resumeOutline>[0]),
        resumeText: resumeContentToText(content),
        targetRole: input.targetRole,
      });
    },
    temperature: 0.2,
    maxOutputTokens: 2400,
  },
  generate_bullets: {
    name: "generate_bullets",
    label: "Generate starter bullets",
    description: "Drafts action-verb starter bullets for a blank or thin experience/project entry with explicit metric placeholders.",
    inputSchema: generateBulletsInputSchema,
    outputSchema: generateBulletsOutputSchema,
    buildPrompt: (input) => generateBulletsPrompt(input),
    temperature: 0.3,
    maxOutputTokens: 1200,
  },
  build_from_prompt: {
    name: "build_from_prompt",
    label: "Build resume from notes",
    description: "Turns rough career notes and highlights into a complete, structured ATS-safe resume draft.",
    inputSchema: buildFromPromptInputSchema,
    outputSchema: parseResumeOutputSchema,
    buildPrompt: (input) => buildFromPromptPrompt(input),
    temperature: 0.25,
    maxOutputTokens: 4000,
  },
};
