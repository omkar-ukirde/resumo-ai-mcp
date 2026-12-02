import {
  newId,
  type AnyItem,
  type ItemOf,
  type ResumeContent,
  type ResumeDocument,
  type Section,
  type SectionType,
  type Theme,
} from "./schema";

export const DEFAULT_THEME: Theme = {
  accent: "#0e6b52",
  font: "inter",
  fontSize: "md",
  lineHeight: "normal",
  margin: "normal",
};

/** Default display titles; the user can rename any section. */
export const SECTION_LABELS: Record<SectionType, string> = {
  summary: "Summary",
  experience: "Experience",
  education: "Education",
  skills: "Skills",
  certifications: "Certifications",
  projects: "Projects",
  languages: "Languages",
  custom: "Custom section",
};

/** Section types that make sense to have more than once. */
export const REPEATABLE_SECTIONS = new Set<SectionType>(["custom"]);

const BLANK_ITEMS = {
  summary: (): ItemOf<"summary"> => ({ id: newId(), text: "" }),
  experience: (): ItemOf<"experience"> => ({ id: newId(), role: "", company: "", location: "", link: "", bullets: [] }),
  education: (): ItemOf<"education"> => ({ id: newId(), institution: "", degree: "", field: "", location: "", gpa: "", notes: "" }),
  skills: (): ItemOf<"skills"> => ({ id: newId(), label: "", skills: [] }),
  certifications: (): ItemOf<"certifications"> => ({ id: newId(), name: "", issuer: "", credentialId: "", link: "" }),
  projects: (): ItemOf<"projects"> => ({ id: newId(), name: "", link: "", description: "", bullets: [] }),
  languages: (): ItemOf<"languages"> => ({ id: newId(), name: "", proficiency: "" }),
  custom: (): ItemOf<"custom"> => ({ id: newId(), title: "", subtitle: "", location: "", link: "", description: "", bullets: [] }),
} satisfies Record<SectionType, () => AnyItem>;

export function createItem<T extends SectionType>(type: T): ItemOf<T> {
  return BLANK_ITEMS[type]() as ItemOf<T>;
}

export function createSection(type: SectionType, title = SECTION_LABELS[type]): Section {
  // Summary starts with its single (empty) text block; list sections start empty.
  const items = type === "summary" ? [createItem("summary")] : [];
  return { id: newId(), type, title, visible: true, items } as Section;
}

export function createBlankContent(): ResumeContent {
  return {
    header: { name: "", title: "", email: "", phone: "", location: "", website: "", linkedin: "" },
    sections: [createSection("summary"), createSection("experience"), createSection("education"), createSection("skills")],
  };
}

export function createBlankResume(id: string, title = "Untitled resume", version = 1): ResumeDocument {
  return {
    id,
    title,
    templateId: "classic",
    theme: { ...DEFAULT_THEME },
    page: { size: "a4" },
    content: createBlankContent(),
    version,
  };
}
