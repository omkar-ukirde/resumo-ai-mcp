import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { analyzeResumeAts } from "@/lib/ats/score";
import { FREE_LIMITS } from "@/lib/limits";
import { createItem, createSection, SECTION_LABELS } from "@/lib/resume/defaults";
import {
  dateRangeSchema,
  headerSchema,
  newId,
  pageSchema,
  resumeContentSchema,
  SECTION_TYPES,
  TEMPLATE_IDS,
  themeSchema,
  type ResumeContent,
  type ResumeDocument,
  type ResumePatch,
  type Section,
  type TemplateId,
} from "@/lib/resume/schema";
import { resumeToText } from "@/lib/resume/text";

/**
 * Transport-agnostic Resumo MCP server.
 * Gives ANY MCP-compatible AI (Claude, Cursor, ZCode, ChatGPT, Windsurf, local agents) full
 * read + write access to the authenticated user's resumes for free — no paid AI tier required.
 */

export type McpResumeServices = {
  listResumes: (userId: string) => Promise<Array<{ id: string; title: string; templateId: TemplateId; updatedAt: string; version: number }>>;
  getResume: (userId: string, id: string) => Promise<ResumeDocument>;
  createResume: (userId: string, input: { title?: string; templateId?: TemplateId; content?: ResumeContent }) => Promise<ResumeDocument>;
  updateResume: (userId: string, id: string, patch: ResumePatch) => Promise<ResumeDocument>;
  deleteResume: (userId: string, id: string) => Promise<void>;
};

export type CreateResumoMcpOptions = {
  userId: string;
  origin: string;
  services: McpResumeServices;
};

function okJson(data: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
  };
}

function errText(message: string) {
  return {
    isError: true,
    content: [{ type: "text" as const, text: message }],
  };
}

async function safeTool<T>(fn: () => Promise<T>) {
  try {
    return okJson(await fn());
  } catch (error) {
    return errText(error instanceof Error ? error.message : "Operation failed.");
  }
}

export function createResumoMcpServer({ userId, origin, services }: CreateResumoMcpOptions): McpServer {
  const server = new McpServer(
    {
      name: "resumo",
      version: "1.0.0",
    },
    {
      capabilities: {
        tools: {},
        resources: {},
        prompts: {},
      },
    },
  );

  const baseUrl = origin.replace(/\/$/, "");

  // -------------------------------------------------------------------------
  // Resources
  // -------------------------------------------------------------------------

  server.registerResource(
    "resume-schema",
    "resumo://schema",
    {
      title: "Resumo Resume Schema & Allowed Values",
      description: "Allowed template IDs, font options, section types, and field shapes for editing resumes.",
      mimeType: "application/json",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "application/json",
          text: JSON.stringify(
            {
              templates: TEMPLATE_IDS,
              fonts: ["inter", "lato", "plex", "serif"],
              fontSizes: ["sm", "md", "lg"],
              lineHeights: ["compact", "normal", "spacious"],
              margins: ["narrow", "normal", "wide"],
              pageSizes: ["a4", "letter"],
              sectionTypes: SECTION_TYPES,
              sectionLabels: SECTION_LABELS,
              freeLimits: FREE_LIMITS,
            },
            null,
            2,
          ),
        },
      ],
    }),
  );

  server.registerResource(
    "user-resumes",
    "resumo://resumes",
    {
      title: "User Resumes",
      description: "Live list of resumes owned by the authenticated Resumo account.",
      mimeType: "application/json",
    },
    async (uri) => {
      const resumes = await services.listResumes(userId);
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify({ resumes, limit: FREE_LIMITS.resumes }, null, 2),
          },
        ],
      };
    },
  );

  // -------------------------------------------------------------------------
  // Read & Create Tools
  // -------------------------------------------------------------------------

  server.registerTool(
    "list_resumes",
    {
      title: "List Resumes",
      description: "List all resumes in the user's Resumo account with their id, title, templateId, version and editor URL.",
      inputSchema: {},
    },
    async () =>
      safeTool(async () => {
        const resumes = await services.listResumes(userId);
        return {
          resumes: resumes.map((r) => ({
            ...r,
            editorUrl: `${baseUrl}/resumes/${r.id}`,
            printUrl: `${baseUrl}/r/${r.id}/print`,
          })),
          limit: FREE_LIMITS.resumes,
        };
      }),
  );

  server.registerTool(
    "get_resume",
    {
      title: "Get Resume",
      description: "Fetch a resume's full structured JSON (header, sections, items, theme, templateId, version) plus its ATS plain-text view.",
      inputSchema: {
        resumeId: z.string().min(1).describe("The resume id from list_resumes"),
      },
    },
    async ({ resumeId }) =>
      safeTool(async () => {
        const resume = await services.getResume(userId, resumeId);
        return {
          resume,
          plainText: resumeToText(resume),
          editorUrl: `${baseUrl}/resumes/${resume.id}`,
          printUrl: `${baseUrl}/r/${resume.id}/print`,
        };
      }),
  );

  server.registerTool(
    "create_resume",
    {
      title: "Create Resume",
      description: "Create a new resume in the user's account. Optionally supply title, templateId, and full structured content.",
      inputSchema: {
        title: z.string().max(200).optional().describe("Resume title, e.g. 'Staff Security Engineer — Acme'"),
        templateId: z.enum(TEMPLATE_IDS).optional().describe("Template id: classic | modern | band | compact | editorial"),
        content: resumeContentSchema.optional().describe("Optional full ResumeContent JSON"),
      },
    },
    async ({ title, templateId, content }) =>
      safeTool(async () => {
        const resume = await services.createResume(userId, { title, templateId, content });
        return {
          resume,
          editorUrl: `${baseUrl}/resumes/${resume.id}`,
          printUrl: `${baseUrl}/r/${resume.id}/print`,
        };
      }),
  );

  server.registerTool(
    "delete_resume",
    {
      title: "Delete Resume",
      description: "Soft-delete a resume owned by the user.",
      inputSchema: {
        resumeId: z.string().min(1),
      },
    },
    async ({ resumeId }) =>
      safeTool(async () => {
        await services.deleteResume(userId, resumeId);
        return { deleted: true, resumeId };
      }),
  );

  // -------------------------------------------------------------------------
  // Write / Editing Tools (full free read + write!)
  // -------------------------------------------------------------------------

  server.registerTool(
    "update_header",
    {
      title: "Update Resume Header",
      description: "Update the resume title and/or header fields (name, title/headline, email, phone, location, website, linkedin).",
      inputSchema: {
        resumeId: z.string().min(1),
        resumeTitle: z.string().max(200).optional().describe("Optional document title shown in the dashboard"),
        header: headerSchema.partial().describe("Header fields to update (unspecified fields are preserved)"),
      },
    },
    async ({ resumeId, resumeTitle, header }) =>
      safeTool(async () => {
        const current = await services.getResume(userId, resumeId);
        const nextContent: ResumeContent = {
          ...current.content,
          header: { ...current.content.header, ...header },
        };
        const updated = await services.updateResume(userId, resumeId, {
          version: current.version,
          ...(resumeTitle !== undefined ? { title: resumeTitle } : {}),
          content: nextContent,
        });
        return { resumeId: updated.id, version: updated.version, title: updated.title, header: updated.content.header };
      }),
  );

  server.registerTool(
    "set_summary",
    {
      title: "Set Professional Summary",
      description: "Create or update the resume's Summary section text. Never invent facts not provided by the user.",
      inputSchema: {
        resumeId: z.string().min(1),
        text: z.string().max(6000).describe("Summary text (2–3 short paragraphs separated by blank lines)"),
        title: z.string().max(80).optional().describe("Optional custom heading (defaults to 'Summary')"),
      },
    },
    async ({ resumeId, text, title }) =>
      safeTool(async () => {
        const current = await services.getResume(userId, resumeId);
        const sections = structuredClone(current.content.sections);
        const existing = sections.find((s): s is Extract<Section, { type: "summary" }> => s.type === "summary");
        if (existing) {
          if (title !== undefined) existing.title = title;
          if (existing.items[0]) existing.items[0].text = text;
          else existing.items.push({ id: newId(), text });
        } else {
          sections.unshift({
            id: newId(),
            type: "summary",
            title: title ?? SECTION_LABELS.summary,
            visible: true,
            items: [{ id: newId(), text }],
          });
        }
        const updated = await services.updateResume(userId, resumeId, {
          version: current.version,
          content: { ...current.content, sections },
        });
        return { resumeId: updated.id, version: updated.version, summary: text };
      }),
  );

  server.registerTool(
    "add_section",
    {
      title: "Add Section",
      description: "Append a new section (experience, education, skills, certifications, projects, languages, custom, summary) to a resume.",
      inputSchema: {
        resumeId: z.string().min(1),
        type: z.enum(SECTION_TYPES),
        title: z.string().max(80).optional(),
        visible: z.boolean().optional(),
      },
    },
    async ({ resumeId, type, title, visible }) =>
      safeTool(async () => {
        const current = await services.getResume(userId, resumeId);
        const section = createSection(type);
        if (title) section.title = title;
        if (visible !== undefined) section.visible = visible;
        const sections = [...current.content.sections, section];
        const updated = await services.updateResume(userId, resumeId, {
          version: current.version,
          content: { ...current.content, sections },
        });
        return { resumeId: updated.id, version: updated.version, section };
      }),
  );

  server.registerTool(
    "remove_section",
    {
      title: "Remove Section",
      description: "Delete a section from a resume by its sectionId.",
      inputSchema: {
        resumeId: z.string().min(1),
        sectionId: z.string().min(1),
      },
    },
    async ({ resumeId, sectionId }) =>
      safeTool(async () => {
        const current = await services.getResume(userId, resumeId);
        const sections = current.content.sections.filter((s) => s.id !== sectionId);
        if (sections.length === current.content.sections.length) {
          throw new Error(`Section "${sectionId}" not found.`);
        }
        const updated = await services.updateResume(userId, resumeId, {
          version: current.version,
          content: { ...current.content, sections },
        });
        return { resumeId: updated.id, version: updated.version, removedSectionId: sectionId };
      }),
  );

  server.registerTool(
    "upsert_section_item",
    {
      title: "Add or Update Section Entry",
      description:
        "Add a new item or update an existing item (pass itemId to update) inside a section (experience, education, skills, certifications, projects, languages, custom). Call get_resume first to inspect sectionIds and itemIds.",
      inputSchema: {
        resumeId: z.string().min(1),
        sectionId: z.string().min(1),
        itemId: z.string().min(1).optional().describe("Omit to append a new entry; supply to update an existing entry"),
        fields: z
          .object({
            role: z.string().max(160).optional(),
            company: z.string().max(160).optional(),
            institution: z.string().max(160).optional(),
            degree: z.string().max(160).optional(),
            field: z.string().max(160).optional(),
            gpa: z.string().max(40).optional(),
            notes: z.string().max(1000).optional(),
            name: z.string().max(200).optional(),
            issuer: z.string().max(160).optional(),
            credentialId: z.string().max(120).optional(),
            title: z.string().max(200).optional(),
            subtitle: z.string().max(200).optional(),
            label: z.string().max(80).optional(),
            proficiency: z.string().max(40).optional(),
            location: z.string().max(120).optional(),
            link: z.string().max(300).optional(),
            description: z.string().max(2000).optional(),
            text: z.string().max(6000).optional(),
            dateRange: dateRangeSchema.optional(),
            bullets: z.array(z.string().max(1000)).max(60).optional(),
            skills: z.array(z.string().max(80)).max(100).optional(),
          })
          .describe("Fields to set on the entry matching the section type"),
      },
    },
    async ({ resumeId, sectionId, itemId, fields }) =>
      safeTool(async () => {
        const current = await services.getResume(userId, resumeId);
        const sections = structuredClone(current.content.sections);
        const section = sections.find((s) => s.id === sectionId);
        if (!section) throw new Error(`Section "${sectionId}" not found.`);

        let targetId = itemId;
        if (itemId) {
          const idx = section.items.findIndex((i) => i.id === itemId);
          if (idx === -1) throw new Error(`Item "${itemId}" not found in section "${sectionId}".`);
          const merged = { ...(section.items[idx] as Record<string, unknown>) };
          for (const [k, v] of Object.entries(fields)) {
            if (v !== undefined && (k in merged || k === "dateRange")) {
              merged[k] = v;
            }
          }
          section.items[idx] = merged as never;
        } else {
          const base =
            section.type === "summary"
              ? { id: newId(), text: "" }
              : (createItem(section.type) as Record<string, unknown>);
          for (const [k, v] of Object.entries(fields)) {
            if (v !== undefined && (k in base || k === "dateRange")) {
              base[k] = v;
            }
          }
          targetId = String(base.id);
          (section.items as unknown[]).push(base);
        }

        const validated = resumeContentSchema.parse({ ...current.content, sections });
        const updated = await services.updateResume(userId, resumeId, {
          version: current.version,
          content: validated,
        });
        const updatedSection = updated.content.sections.find((s) => s.id === sectionId);
        const savedItem = updatedSection?.items.find((i) => i.id === targetId);
        return { resumeId: updated.id, version: updated.version, sectionId, item: savedItem };
      }),
  );

  server.registerTool(
    "remove_section_item",
    {
      title: "Remove Section Entry",
      description: "Delete one entry from a section by sectionId and itemId.",
      inputSchema: {
        resumeId: z.string().min(1),
        sectionId: z.string().min(1),
        itemId: z.string().min(1),
      },
    },
    async ({ resumeId, sectionId, itemId }) =>
      safeTool(async () => {
        const current = await services.getResume(userId, resumeId);
        const sections = structuredClone(current.content.sections);
        const section = sections.find((s) => s.id === sectionId);
        if (!section) throw new Error(`Section "${sectionId}" not found.`);
        const before = section.items.length;
        const filtered = section.items.filter((i) => i.id !== itemId);
        if (filtered.length === before) throw new Error(`Item "${itemId}" not found.`);
        section.items = filtered as never;
        const updated = await services.updateResume(userId, resumeId, {
          version: current.version,
          content: { ...current.content, sections },
        });
        return { resumeId: updated.id, version: updated.version, removedItemId: itemId };
      }),
  );

  server.registerTool(
    "replace_resume_content",
    {
      title: "Replace Full Resume Content",
      description:
        "Replace the entire resume content JSON in one atomic update (snapshots previous version automatically). Great for importing a LinkedIn profile or full rewrite.",
      inputSchema: {
        resumeId: z.string().min(1),
        title: z.string().max(200).optional(),
        content: resumeContentSchema,
      },
    },
    async ({ resumeId, title, content }) =>
      safeTool(async () => {
        const current = await services.getResume(userId, resumeId);
        const updated = await services.updateResume(userId, resumeId, {
          version: current.version,
          ...(title !== undefined ? { title } : {}),
          content,
        });
        return {
          resumeId: updated.id,
          version: updated.version,
          title: updated.title,
          sectionCount: updated.content.sections.length,
          editorUrl: `${baseUrl}/resumes/${updated.id}`,
        };
      }),
  );

  server.registerTool(
    "update_design",
    {
      title: "Update Resume Template & Design",
      description: "Switch template (classic, modern, band, compact, editorial), accent color, font, spacing, margins, or page size (a4/letter).",
      inputSchema: {
        resumeId: z.string().min(1),
        templateId: z.enum(TEMPLATE_IDS).optional(),
        theme: themeSchema.partial().optional(),
        page: pageSchema.optional(),
      },
    },
    async ({ resumeId, templateId, theme, page }) =>
      safeTool(async () => {
        const current = await services.getResume(userId, resumeId);
        const updated = await services.updateResume(userId, resumeId, {
          version: current.version,
          ...(templateId ? { templateId } : {}),
          ...(theme ? { theme: { ...current.theme, ...theme } } : {}),
          ...(page ? { page } : {}),
        });
        return {
          resumeId: updated.id,
          version: updated.version,
          templateId: updated.templateId,
          theme: updated.theme,
          page: updated.page,
        };
      }),
  );

  // -------------------------------------------------------------------------
  // ATS Scoring & Export Tools (100% deterministic, zero AI cost)
  // -------------------------------------------------------------------------

  server.registerTool(
    "analyze_ats",
    {
      title: "Analyze ATS Score",
      description:
        "Run Resumo's deterministic ATS structure & keyword scorer on a resume (optionally against a pasted job description). Returns 0–100 score, matched/missing keywords, and formatting checks.",
      inputSchema: {
        resumeId: z.string().min(1),
        jobDescription: z.string().max(15_000).optional().describe("Optional target job posting to score keywords against"),
      },
    },
    async ({ resumeId, jobDescription }) =>
      safeTool(async () => {
        const resume = await services.getResume(userId, resumeId);
        const report = analyzeResumeAts(resume.content, jobDescription ?? "");
        return { resumeId: resume.id, title: resume.title, report };
      }),
  );

  server.registerTool(
    "export_resume_text",
    {
      title: "Export ATS Plain Text & Print URL",
      description: "Returns the resume rendered as ATS-safe plain text plus the direct browser Print-to-PDF URL.",
      inputSchema: {
        resumeId: z.string().min(1),
      },
    },
    async ({ resumeId }) =>
      safeTool(async () => {
        const resume = await services.getResume(userId, resumeId);
        return {
          resumeId: resume.id,
          title: resume.title,
          plainText: resumeToText(resume),
          printUrl: `${baseUrl}/r/${resume.id}/print?auto=1`,
          editorUrl: `${baseUrl}/resumes/${resume.id}`,
        };
      }),
  );

  // -------------------------------------------------------------------------
  // Prompts
  // -------------------------------------------------------------------------

  server.registerPrompt(
    "tailor_resume_to_job",
    {
      title: "Tailor Resume to Job Description",
      description: "Step-by-step facts-only workflow to score and tailor a Resumo resume to a target job posting.",
      argsSchema: {
        resumeId: z.string().describe("The resumeId to tailor"),
        jobDescription: z.string().describe("The target job posting text"),
      },
    },
    async ({ resumeId, jobDescription }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `Tailor my Resumo resume (${resumeId}) to the job description below.

STRICT RULES:
1. First call get_resume and analyze_ats with resumeId="${resumeId}" and the job description.
2. NEVER invent employers, dates, tools, certifications, or metrics that are not already in my resume.
3. Propose honest, action-verb improvements to my summary and experience bullets that surface matching terminology from the job description.
4. Apply the improvements using set_summary and upsert_section_item, then re-run analyze_ats to report the before/after score.

JOB DESCRIPTION:
${jobDescription}`,
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    "build_resume_from_notes",
    {
      title: "Build Resume from LinkedIn or Notes",
      description: "Create a structured, ATS-safe resume in Resumo from pasted LinkedIn text, career notes, or an old resume.",
      argsSchema: {
        notes: z.string().describe("LinkedIn profile text, career notes, or old resume"),
        targetRole: z.string().optional().describe("Optional target job title"),
      },
    },
    async ({ notes, targetRole }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `Build a clean, ATS-safe resume in my Resumo account from the notes below${targetRole ? ` targeting "${targetRole}"` : ""}.

RULES:
1. Use ONLY facts present in the notes — never invent metrics, dates, or employers.
2. Call create_resume (or replace_resume_content on an existing draft) with structured header, summary, experience, skills, education, and certifications sections.
3. Run analyze_ats on the new resume and return the editor URL + any questions where adding a real metric would strengthen a bullet.

SOURCE NOTES:
${notes}`,
          },
        },
      ],
    }),
  );

  return server;
}
