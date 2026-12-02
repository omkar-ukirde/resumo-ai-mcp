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
