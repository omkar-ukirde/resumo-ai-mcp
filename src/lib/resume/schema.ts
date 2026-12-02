import { z } from "zod";

/**
 * The resume document — single source of truth for the editor, the database, the
 * templates, the text export and every AI task. Anything that reads or writes resume
 * data goes through these schemas.
 *
 * Shape: content = header + ordered sections; every section has a type and typed items.
 */

const str = (max: number) => z.string().max(max);
const id = z.string().min(1).max(64);

export const partialDateSchema = z
  .object({ year: z.number().int().min(1900).max(2200), month: z.number().int().min(1).max(12).optional() })
  .strict();
export type PartialDate = z.infer<typeof partialDateSchema>;

/** `current: true` renders "Present" and ignores `end`. */
export const dateRangeSchema = z
  .object({ start: partialDateSchema.optional(), end: partialDateSchema.optional(), current: z.boolean().optional() })
  .strict();
export type DateRange = z.infer<typeof dateRangeSchema>;

export const headerSchema = z
  .object({
    name: str(120),
    /** professional headline */
    title: str(160),
    email: str(200),
    phone: str(40),
    location: str(120),
    website: str(200),
    linkedin: str(200),
  })
  .strict();
export type Header = z.infer<typeof headerSchema>;

export const SECTION_TYPES = [
  "summary",
  "experience",
  "education",
  "skills",
  "certifications",
  "projects",
  "languages",
  "custom",
] as const;
export type SectionType = (typeof SECTION_TYPES)[number];

const bullets = z.array(str(1000)).max(60);

const sectionCommon = { id, title: str(80), visible: z.boolean() };

export const sectionSchema = z.discriminatedUnion("type", [
  z.object({ ...sectionCommon, type: z.literal("summary"), items: z.array(z.object({ id, text: str(6000) }).strict()).max(1) }),
  z.object({
    ...sectionCommon,
    type: z.literal("experience"),
    items: z
      .array(
        z
          .object({ id, role: str(160), company: str(160), location: str(120), link: str(300), dateRange: dateRangeSchema.optional(), bullets })
          .strict(),
      )
      .max(50),
  }),
  z.object({
    ...sectionCommon,
    type: z.literal("education"),
    items: z
      .array(
        z
          .object({
            id,
            institution: str(160),
            degree: str(160),
            field: str(160),
            location: str(120),
            gpa: str(40),
            notes: str(1000),
            dateRange: dateRangeSchema.optional(),
          })
          .strict(),
      )
      .max(20),
  }),
  z.object({
    ...sectionCommon,
    type: z.literal("skills"),
    items: z.array(z.object({ id, label: str(80), skills: z.array(str(80)).max(100) }).strict()).max(30),
  }),
  z.object({
    ...sectionCommon,
    type: z.literal("certifications"),
    items: z
      .array(
        z
          .object({ id, name: str(200), issuer: str(160), credentialId: str(120), link: str(300), dateRange: dateRangeSchema.optional() })
          .strict(),
      )
      .max(50),
  }),
  z.object({
    ...sectionCommon,
    type: z.literal("projects"),
    items: z
      .array(
        z
          .object({ id, name: str(200), link: str(300), description: str(2000), dateRange: dateRangeSchema.optional(), bullets })
          .strict(),
      )
      .max(50),
  }),
  z.object({
    ...sectionCommon,
    type: z.literal("languages"),
    items: z.array(z.object({ id, name: str(80), proficiency: str(40) }).strict()).max(30),
  }),
  z.object({
    ...sectionCommon,
    type: z.literal("custom"),
    items: z
      .array(
        z
          .object({
            id,
            title: str(200),
            subtitle: str(200),
            location: str(120),
            link: str(300),
            description: str(2000),
            dateRange: dateRangeSchema.optional(),
            bullets,
          })
          .strict(),
      )
      .max(50),
  }),
]);
export type Section = z.infer<typeof sectionSchema>;
export type SectionOfType<T extends SectionType> = Extract<Section, { type: T }>;
export type ItemOf<T extends SectionType> = SectionOfType<T>["items"][number];
export type AnyItem = Section["items"][number];

export const resumeContentSchema = z
  .object({ header: headerSchema, sections: z.array(sectionSchema).max(30) })
  .strict();
export type ResumeContent = z.infer<typeof resumeContentSchema>;

/** Template ids are fixed here (stored data must stay valid); the registry lists which exist. */
export const TEMPLATE_IDS = ["classic", "modern", "band", "compact", "editorial"] as const;
export type TemplateId = (typeof TEMPLATE_IDS)[number];

export const themeSchema = z
  .object({
    accent: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    font: z.enum(["inter", "lato", "plex", "serif"]),
    fontSize: z.enum(["sm", "md", "lg"]),
    lineHeight: z.enum(["compact", "normal", "spacious"]),
    margin: z.enum(["narrow", "normal", "wide"]),
  })
  .strict();
export type Theme = z.infer<typeof themeSchema>;

export const PAGE_SIZES = ["a4", "letter"] as const;
export const pageSchema = z.object({ size: z.enum(PAGE_SIZES) }).strict();
export type PageSettings = z.infer<typeof pageSchema>;
export type PageSize = PageSettings["size"];

/** The whole document as the client and API exchange it. */
export const resumeDocumentSchema = z
  .object({
    id,
    title: str(200),
    templateId: z.enum(TEMPLATE_IDS),
    theme: themeSchema,
    page: pageSchema,
    content: resumeContentSchema,
    version: z.number().int().nonnegative(),
  })
  .strict();
export type ResumeDocument = z.infer<typeof resumeDocumentSchema>;

/** PATCH body: the version the client read plus any of the editable fields. */
export const resumePatchSchema = z
  .object({
    version: z.number().int().nonnegative(),
    title: str(200).optional(),
    templateId: z.enum(TEMPLATE_IDS).optional(),
    theme: themeSchema.optional(),
    page: pageSchema.optional(),
    content: resumeContentSchema.optional(),
  })
  .strict();
export type ResumePatch = z.infer<typeof resumePatchSchema>;

// ---------------------------------------------------------------------------
// Date helpers (shared by every renderer and the text export)
// ---------------------------------------------------------------------------

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatPartialDate(date?: PartialDate): string {
  if (!date) return "";
  return date.month ? `${MONTHS_SHORT[date.month - 1]} ${date.year}` : String(date.year);
}

/** "Mar 2026 – Present", "2021 – 2023", "Jul 2019" … empty string when nothing is set. */
export function formatDateRange(range?: DateRange): string {
  if (!range) return "";
  const start = formatPartialDate(range.start);
  const end = range.current ? "Present" : formatPartialDate(range.end);
  if (start && end) return `${start} – ${end}`;
  return start || (range.current && !range.end ? "Present" : end);
}

export function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
}
