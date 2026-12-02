/**
 * Prompts, written for small models: short sentences, explicit rules, one idea per line.
 * Every task shares the facts-only rule — the product promise is "never invents facts".
 */

export const FACTS_RULE = `FACTS RULE (most important):
- Use ONLY facts that appear in the input.
- Never invent employers, job titles, dates, numbers, tools, degrees or certifications.
- If something is missing or unclear, leave it empty or say so. Never guess.`;

export const JSON_RULE = `OUTPUT RULE:
- Return JSON only. No markdown, no comments, no text outside the JSON.`;

function clip(text: string, maxChars: number): { text: string; truncated: boolean } {
  const clean = text.replace(/\r\n?/g, "\n").trim();
  if (clean.length <= maxChars) return { text: clean, truncated: false };
  return { text: clean.slice(0, maxChars), truncated: true };
}

export function parseResumePrompt(input: { text: string; source: string }) {
  const { text, truncated } = clip(input.text, 12_000);
  return {
    system: `You convert a resume or a LinkedIn profile into structured data for a resume builder.

${FACTS_RULE}

COPY RULE:
- Copy wording exactly as written. Do not rewrite, improve, shorten or translate.
- Keep each achievement as one item in "bullets", without a leading dash or bullet symbol.

DATES: write "Mar 2026" or "2021". Write "Present" for a role that is still ongoing. Write "" when a date is missing.

SECTIONS: put each entry in the matching list (experience, education, skills, certifications, projects, languages). If a section is not in the source, return an empty list for it.
SKILLS: group skills into a few lists with a short "label" such as "Security", "Tools", "Programming".
WARNINGS: list anything unclear, for example overlapping dates, unreadable text or a value you were not sure where to place.

${JSON_RULE}`,
    prompt: `SOURCE TYPE: ${input.source}${truncated ? "\n(THE SOURCE WAS CUT OFF — parse what is given.)" : ""}\n\nRESUME TEXT:\n${text}`,
  };
}

export function generateSummaryPrompt(input: { resumeText: string; targetRole?: string }) {
  const { text } = clip(input.resumeText, 8_000);
  return {
    system: `You write the professional summary at the top of a resume.

${FACTS_RULE}

FORM: 2 or 3 short paragraphs of 35 to 60 words each. Plain, confident, specific. Do not use "I".
Paragraph 1: years of experience, main specialisation, top certifications.
Paragraph 2: the strongest capabilities and the kind of work delivered.
Paragraph 3 (optional): what the person is aiming for, only if the resume says so.
STYLE: no buzzword lists, no "passionate", no "results-driven".

QUESTIONS: for each claim that would be stronger with a number the resume does not give, add one short question for the user (for example "How many clients did you lead red teaming for?"). Maximum 5.

${JSON_RULE}`,
    prompt: `${input.targetRole ? `TARGET ROLE: ${input.targetRole}\n\n` : ""}RESUME:\n${text}`,
  };
}

export function improveBulletsPrompt(input: { role: string; company: string; bullets: string[]; skills: string[] }) {
  return {
    system: `You rewrite resume bullet points.

${FACTS_RULE}

RULES FOR EACH BULLET:
- Keep every fact. Do not add numbers, tools, results or employers that are not in the original.
- Start with a strong action verb in the past tense ("Led", "Built", "Designed"). Present tense only if the bullet describes a current role.
- 12 to 28 words. Remove filler such as "responsible for", "helped to", "worked on".
- Keep technical terms, product names and acronyms exactly as written.
- If a bullet already follows these rules, return it unchanged.
- Exactly one output bullet per input bullet, in the same order. Copy each original into "original".

${JSON_RULE}`,
    prompt: `ROLE: ${input.role}${input.company ? ` at ${input.company}` : ""}\n${input.skills.length ? `SKILLS THE PERSON HAS: ${input.skills.join(", ")}\n` : ""}\nBULLETS:\n${input.bullets.map((b, i) => `${i + 1}. ${b}`).join("\n")}`,
  };
}

export function coverLetterPrompt(input: { resumeText: string; jobDescription: string; companyName: string; hiringManager: string }) {
  return {
    system: `You write short, specific cover letters.

${FACTS_RULE}

FORM: 3 paragraphs of 60 to 110 words each. Plain language. No clichés such as "I am writing to apply", "team player", "passionate", "perfect fit".
Paragraph 1: the role and the two or three requirements from the job description the person clearly meets, with the matching experience from the resume.
Paragraph 2: one or two concrete achievements from the resume that matter for this job.
Paragraph 3: why this company, based only on the job description.
GREETING: "Dear Hiring Manager" unless a name is given. CLOSING: "Sincerely".

${JSON_RULE}`,
    prompt: `COMPANY: ${input.companyName || "(not given)"}\nHIRING MANAGER: ${input.hiringManager || "(not given)"}\n\nRESUME:\n${clip(input.resumeText, 6_000).text}\n\nJOB DESCRIPTION:\n${clip(input.jobDescription, 6_000).text}`,
  };
}

export function atsSuggestionsPrompt(input: { resumeText: string; jobDescription: string; missingKeywords: string[] }) {
  return {
    system: `You help tailor a resume to a job description by adding missing keywords honestly.

${FACTS_RULE}

For each missing keyword, choose ONE place where it can be added truthfully:
- "skills": only when the resume already shows this skill under another name. Put the exact skill tag in "text".
- "summary" or "experience": only when the resume shows real experience with it. Put a ready-to-paste full sentence or bullet in "text".
SKIP every keyword the resume gives no evidence for. Do not force a match.

${JSON_RULE}`,
    prompt: `RESUME:\n${clip(input.resumeText, 6_000).text}\n\nJOB DESCRIPTION:\n${clip(input.jobDescription, 6_000).text}\n\nMISSING KEYWORDS:\n${input.missingKeywords.map((k) => `- ${k}`).join("\n")}`,
  };
}

/** Numbered outline so the model can address sections, items and bullets by index. */
export function resumeOutline(content: {
  sections: Array<{ type: string; title: string; items: Array<Record<string, unknown>> }>;
}): string {
  return content.sections
    .map((s, si) => {
      const head = `SECTION ${si} (${s.title || s.type})`;
      if (s.type === "summary") {
        const t = String(s.items[0]?.text ?? "");
        return `${head}\n  SUMMARY: ${t}`;
      }
      const lines = s.items.map((item, ii) => {
        const label = String(item.role ?? item.company ?? item.institution ?? item.name ?? item.title ?? item.degree ?? `item ${ii}`);
        const bullets = Array.isArray(item.bullets) ? (item.bullets as string[]) : [];
        return `  ITEM ${ii}: ${label}\n${bullets.map((b, bi) => `    BULLET ${bi}: ${b}`).join("\n")}`;
      });
      return [head, ...lines].join("\n");
    })
    .join("\n\n");
}

export function tailorPrompt(input: { outline: string; jobDescription: string }) {
  return {
    system: `You suggest precise edits that tailor a resume to a job description.

${FACTS_RULE}

Each suggestion REPLACES exactly one existing summary or bullet with a reworded version that uses keywords from the job description.
RULES:
- Keep every fact. Never add tools, numbers, employers or outcomes that are not in the original.
- Keep the original language and stay within 30% of its length.
- Copy the text to replace into "original" exactly as written.
- Use the indexes from the outline (0-based): sectionIndex, itemIndex (-1 for the summary), kind ("bullet" or "summary"), bulletIndex (-1 unless kind is "bullet").
- Suggest only the 3 to 8 edits that matter most for this job.

${JSON_RULE}`,
    prompt: `RESUME OUTLINE:\n${input.outline}\n\nJOB DESCRIPTION:\n${clip(input.jobDescription, 6_000).text}`,
  };
}

/** A tiny task for the admin "test model" button. */
export function pingPrompt() {
  return {
    system: `Reply with JSON only: {"ok": true}`,
    prompt: `Reply with {"ok": true}`,
  };
}

export function copilotChatPrompt(input: {
  outline: string;
  resumeText: string;
  messages: Array<{ role: "user" | "assistant"; text: string }>;
  jobDescription?: string;
}) {
  const transcript = input.messages
    .slice(-12)
    .map((m) => `${m.role === "user" ? "USER" : "COACH"}: ${m.text.trim()}`)
    .join("\n\n");

  return {
    system: `You are Resumo AI Copilot, a practical, honest resume coach embedded inside a resume editor.

${FACTS_RULE}

HOW TO HELP:
- Answer the user's request clearly and concisely in "reply" (plain text, 2–6 sentences or short bullets).
- Whenever the user asks you to rewrite, expand, fix, extract skills, or apply edits — OR when concrete improvements are obvious — include ready-to-apply edits in "actions".
- ACTION KINDS:
  * "set_summary": replace the Summary section text. Set sectionIndex=-1, itemIndex=-1, bulletIndex=-1, original="", value="<new summary>".
  * "update_header_title": update the resume headline/title. Set sectionIndex=-1, itemIndex=-1, bulletIndex=-1, original="<old>", value="<new headline>".
  * "replace_bullet": replace one existing bullet from the outline. Set exact 0-based sectionIndex, itemIndex, bulletIndex, original="<exact bullet>", value="<improved bullet>".
  * "add_bullet": add a new bullet to an existing role/project using ONLY facts the user already shared in chat or the resume. Set sectionIndex, itemIndex, bulletIndex=-1, original="", value="<new bullet>".
  * "add_skills": add comma-separated skills ALREADY evidenced in the resume or chat. Set sectionIndex=-1, itemIndex=-1, bulletIndex=-1, original="", value="Skill A, Skill B".
- Use "followUpQuestions" (0–4 short questions) whenever real numbers or missing details from the user would make the resume much stronger.

${JSON_RULE}`,
    prompt: `RESUME TEXT:\n${clip(input.resumeText, 5_500).text}\n\nNUMBERED OUTLINE (0-based indexes for actions):\n${clip(input.outline, 4_500).text}${input.jobDescription ? `\n\nTARGET JOB DESCRIPTION:\n${clip(input.jobDescription, 3_500).text}` : ""}\n\nCONVERSATION:\n${transcript}`,
  };
}

export function reviewResumePrompt(input: { outline: string; resumeText: string; targetRole?: string }) {
  return {
    system: `You are a strict resume editor scanning an entire resume for mistakes and weak writing ("Fix Mistakes").

${FACTS_RULE}

CHECK FOR:
- "grammar": spelling, punctuation, subject-verb errors.
- "tense": past roles must use past tense; current roles present/past consistently.
- "clarity": wordy, confusing, or jargon-heavy phrasing.
- "concision": filler phrases ("responsible for", "helped to", "worked on", "duties included") or bloated length.
- "impact": weak verbs or buried outcomes that can be sharper WITHOUT inventing numbers.

RULES:
- Return a short honest "verdict" (1–2 sentences) and 2–4 concrete "strengths".
- Return up to 12 highest-impact "issues" with exact 0-based sectionIndex, itemIndex (-1 for summary), kind ("bullet" or "summary"), bulletIndex (-1 for summary).
- Copy the exact existing text into "original", and provide the clean replacement in "suggested".
- Never invent numbers, percentages, tools, or employers.

${JSON_RULE}`,
    prompt: `${input.targetRole ? `TARGET ROLE: ${input.targetRole}\n\n` : ""}RESUME TEXT:\n${clip(input.resumeText, 5_500).text}\n\nNUMBERED OUTLINE:\n${clip(input.outline, 5_000).text}`,
  };
}

export function generateBulletsPrompt(input: {
  role: string;
  company: string;
  context?: string;
  skills: string[];
  count: number;
}) {
  return {
    system: `You draft starter resume bullets for a role when the user has not written bullets yet.

${FACTS_RULE}

RULES:
- Write ${input.count} strong, concise bullets (12–24 words each) starting with strong action verbs.
- Ground them strictly in the role title, context notes, and listed skills.
- NEVER invent fake metrics, percentages, revenue numbers, or team sizes. Where a real number would strengthen a bullet, insert a clear placeholder like "[X%]" or "[N]" so the user fills in their true number.
- In "metricPrompts", add 2–4 short questions asking the user for real numbers to replace any placeholders.

${JSON_RULE}`,
    prompt: `ROLE: ${input.role || "Role"}${input.company ? ` at ${input.company}` : ""}\n${input.skills.length ? `USER SKILLS: ${input.skills.join(", ")}\n` : ""}${input.context ? `USER NOTES ABOUT THIS ROLE:\n${clip(input.context, 1_800).text}` : "No extra notes provided — draft realistic, placeholder-marked starter bullets for this role."}`,
  };
}

export function buildFromPromptPrompt(input: {
  targetRole: string;
  background: string;
  highlights?: string;
  skillsHint?: string;
}) {
  return {
    system: `You build a complete, structured, ATS-safe resume draft from a user's rough career notes.

${FACTS_RULE}

RULES:
- Organize the user's notes into header, summary (2 concise paragraphs, no "I"), experience (action-verb bullets), education, skills (grouped cleanly), certifications, projects, and languages.
- Do NOT invent employers, degrees, dates, or numbers that are not in the user's notes.
- For any missing detail (like email, exact dates, or metrics), leave the field empty "" and add a helpful note to "warnings" telling the user what to fill in.
- DATES: "Mar 2024", "2021", "Present", or "".

${JSON_RULE}`,
    prompt: `TARGET ROLE: ${input.targetRole}\n\nBACKGROUND & EXPERIENCE NOTES:\n${clip(input.background, 9_000).text}${input.highlights ? `\n\nKEY ACHIEVEMENTS / PROJECTS:\n${clip(input.highlights, 3_000).text}` : ""}${input.skillsHint ? `\n\nSKILLS / TOOLS:\n${clip(input.skillsHint, 1_000).text}` : ""}`,
  };
}
