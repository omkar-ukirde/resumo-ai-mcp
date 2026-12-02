import type { CoverLetterOutput } from "@/lib/ai/schemas";
import type { ResumeContent } from "@/lib/resume/schema";

export function collectResumeSkills(content: ResumeContent): string[] {
  const out: string[] = [];
  for (const s of content.sections) {
    if (s.type !== "skills") continue;
    for (const item of s.items) {
      out.push(...item.skills);
    }
  }
  return Array.from(new Set(out.map((x) => x.trim()).filter(Boolean))).slice(0, 40);
}

export function formatCoverLetterText(letter: CoverLetterOutput, senderName?: string): string {
  const parts = [
    `${letter.greeting.replace(/,\s*$/, "")},`,
    "",
    ...letter.paragraphs.flatMap((p) => [p.trim(), ""]),
    `${letter.closing.replace(/,\s*$/, "")},`,
    ...(senderName?.trim() ? [senderName.trim()] : []),
  ];
  return parts.join("\n").trim() + "\n";
}
