import type { SectionType } from "./schema";

/**
 * Declarative description of every editable field. The editor renders a form from these
 * specs, so adding a field here is all it takes for it to become editable.
 */
export type FieldKind = "text" | "textarea" | "dateRange" | "bullets" | "skills";

export type FieldSpec = {
  key: string;
  label: string;
  kind: FieldKind;
  placeholder?: string;
  /** render at half width so two fields share a row */
  half?: boolean;
};

export const HEADER_FIELDS: FieldSpec[] = [
  { key: "name", label: "Full name", kind: "text", placeholder: "Omkar Ukirde" },
  { key: "title", label: "Headline", kind: "text", placeholder: "Senior Security Consultant · AI Red Teaming" },
  { key: "email", label: "Email", kind: "text", placeholder: "you@example.com", half: true },
  { key: "phone", label: "Phone", kind: "text", placeholder: "+91 00000 00000", half: true },
  { key: "location", label: "Location", kind: "text", placeholder: "Pune, India", half: true },
  { key: "linkedin", label: "LinkedIn", kind: "text", placeholder: "linkedin.com/in/you", half: true },
  { key: "website", label: "Website / portfolio", kind: "text", placeholder: "you.dev" },
];

type ListSectionType = Exclude<SectionType, "summary">;

export const ITEM_FIELDS: Record<ListSectionType, FieldSpec[]> = {
  experience: [
    { key: "role", label: "Role", kind: "text", placeholder: "Senior Security Consultant", half: true },
    { key: "company", label: "Company", kind: "text", placeholder: "Payatu", half: true },
    { key: "location", label: "Location", kind: "text", placeholder: "Pune, India", half: true },
    { key: "link", label: "Link", kind: "text", placeholder: "https://", half: true },
    { key: "dateRange", label: "Dates", kind: "dateRange" },
    { key: "bullets", label: "Achievements — one per line", kind: "bullets", placeholder: "Led AI red teaming for 6 enterprise clients…" },
  ],
  education: [
    { key: "institution", label: "Institution", kind: "text", placeholder: "International Institute of Information Technology, Pune" },
    { key: "degree", label: "Degree", kind: "text", placeholder: "B.E. Information Technology", half: true },
    { key: "field", label: "Field of study", kind: "text", placeholder: "Information Technology", half: true },
    { key: "location", label: "Location", kind: "text", placeholder: "Pune, India", half: true },
    { key: "gpa", label: "Grade / GPA", kind: "text", placeholder: "65.92%", half: true },
    { key: "dateRange", label: "Dates", kind: "dateRange" },
    { key: "notes", label: "Notes", kind: "textarea", placeholder: "Relevant coursework, honours…" },
  ],
  skills: [
    { key: "label", label: "Group name", kind: "text", placeholder: "AI & LLM Security" },
    { key: "skills", label: "Skills — press Enter or comma after each", kind: "skills", placeholder: "AI Red Teaming" },
  ],
  certifications: [
    { key: "name", label: "Certification", kind: "text", placeholder: "Offensive Security Certified Professional (OSCP)" },
    { key: "issuer", label: "Issuer", kind: "text", placeholder: "Offensive Security", half: true },
    { key: "credentialId", label: "Credential ID", kind: "text", placeholder: "OS-101-018401", half: true },
    { key: "link", label: "Link", kind: "text", placeholder: "https://" },
    { key: "dateRange", label: "Dates", kind: "dateRange" },
  ],
  projects: [
    { key: "name", label: "Project", kind: "text", placeholder: "AI pentest copilot" },
    { key: "link", label: "Link", kind: "text", placeholder: "https://" },
    { key: "dateRange", label: "Dates", kind: "dateRange" },
    { key: "description", label: "Description", kind: "textarea" },
    { key: "bullets", label: "Highlights — one per line", kind: "bullets" },
  ],
  languages: [
    { key: "name", label: "Language", kind: "text", placeholder: "English", half: true },
    { key: "proficiency", label: "Proficiency", kind: "text", placeholder: "Native / Fluent (C2)", half: true },
  ],
  custom: [
    { key: "title", label: "Title", kind: "text", half: true },
    { key: "subtitle", label: "Subtitle", kind: "text", half: true },
    { key: "location", label: "Location", kind: "text", half: true },
    { key: "link", label: "Link", kind: "text", placeholder: "https://", half: true },
    { key: "dateRange", label: "Dates", kind: "dateRange" },
    { key: "description", label: "Description", kind: "textarea" },
    { key: "bullets", label: "Highlights — one per line", kind: "bullets" },
  ],
};
