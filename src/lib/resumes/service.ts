import "server-only";
import { prisma } from "@/lib/db";
import { ApiError, badRequest, notFound } from "@/lib/api/http";
import { createBlankResume } from "@/lib/resume/defaults";
import { coercePage, coerceTheme } from "@/lib/resume/compat";
import {
  TEMPLATE_IDS,
  resumeContentSchema,
  resumePatchSchema,
  type ResumeContent,
  type ResumeDocument,
  type ResumePatch,
  type TemplateId,
} from "@/lib/resume/schema";
import { FREE_LIMITS } from "@/lib/limits";
import { Prisma } from "@/generated/prisma/client";

type ResumeRow = Prisma.ResumeGetPayload<Record<string, never>>;

/** How many snapshots to keep per resume (history / undo depth). */
const KEPT_VERSIONS = 40;

/**
 * Stored JSON is validated on the way out. Settings (theme, page, template) written by an
 * older version fall back to defaults per field; content is the user's data and must parse.
 */
export function toDocument(row: ResumeRow): ResumeDocument {
  const templateId = (TEMPLATE_IDS as readonly string[]).includes(row.templateId) ? (row.templateId as TemplateId) : "classic";
  return {
    id: row.id,
    title: row.title,
    templateId,
    theme: coerceTheme(row.theme),
    page: coercePage(row.page),
    content: resumeContentSchema.parse(row.content),
    version: row.version,
  };
}

export type ResumeSummary = { id: string; title: string; templateId: TemplateId; updatedAt: string; version: number };

export async function listResumes(userId: string): Promise<ResumeSummary[]> {
  const rows = await prisma.resume.findMany({
    where: { userId, deletedAt: null },
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    select: { id: true, title: true, templateId: true, updatedAt: true, version: true },
  });
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    templateId: (TEMPLATE_IDS as readonly string[]).includes(r.templateId) ? (r.templateId as TemplateId) : "classic",
    updatedAt: r.updatedAt.toISOString(),
    version: r.version,
  }));
}

/** Scoped to the owner: another user's id is indistinguishable from a missing one. */
export async function getResume(userId: string, id: string): Promise<ResumeDocument> {
  const row = await prisma.resume.findFirst({ where: { id, userId, deletedAt: null } });
  if (!row) throw notFound("Resume not found.");
  return toDocument(row);
}

export type CreateResumeInput = { title?: string; templateId?: TemplateId; content?: ResumeContent };

export async function createResume(userId: string, input: CreateResumeInput = {}): Promise<ResumeDocument> {
  const count = await prisma.resume.count({ where: { userId, deletedAt: null } });
  if (count >= FREE_LIMITS.resumes) {
    throw new ApiError(402, `Free accounts can keep ${FREE_LIMITS.resumes} resumes. Delete one to add another.`, "limit_reached", {
      limit: FREE_LIMITS.resumes,
    });
  }
  const blank = createBlankResume("", input.title?.trim() || "Untitled resume");
  const row = await prisma.resume.create({
    data: {
      userId,
      title: blank.title,
      templateId: input.templateId ?? blank.templateId,
      theme: blank.theme as unknown as Prisma.InputJsonValue,
      page: blank.page as unknown as Prisma.InputJsonValue,
      content: (input.content ?? blank.content) as unknown as Prisma.InputJsonValue,
    },
  });
  return toDocument(row);
}

/**
 * Optimistic concurrency: the patch carries the `version` the client read. If the row moved
 * on since (another tab, another device) nothing is written and a 409 comes back with the
 * current version. The pre-change state is snapshotted first for history.
 */
export async function updateResume(userId: string, id: string, rawPatch: ResumePatch): Promise<ResumeDocument> {
  const patch = resumePatchSchema.parse(rawPatch);
  const { version, ...changes } = patch;

  const data: Prisma.ResumeUpdateManyMutationInput = {};
  if (changes.title !== undefined) data.title = changes.title.trim() || "Untitled resume";
  if (changes.templateId !== undefined) data.templateId = changes.templateId;
  if (changes.theme !== undefined) data.theme = changes.theme as unknown as Prisma.InputJsonValue;
  if (changes.page !== undefined) data.page = changes.page as unknown as Prisma.InputJsonValue;
  if (changes.content !== undefined) data.content = changes.content as unknown as Prisma.InputJsonValue;
  if (Object.keys(data).length === 0) {
    return getResume(userId, id);
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const current = await tx.resume.findFirst({ where: { id, userId, deletedAt: null } });
      if (!current) throw notFound("Resume not found.");
      if (current.version !== version) {
        throw new ApiError(409, "This resume was changed somewhere else.", "version_conflict", { currentVersion: current.version });
      }

      await tx.resumeVersion.create({
        data: {
          resumeId: id,
          version: current.version,
          templateId: current.templateId,
          theme: current.theme as Prisma.InputJsonValue,
          page: current.page as Prisma.InputJsonValue,
          content: current.content as Prisma.InputJsonValue,
          label: "autosave",
        },
      });

      const result = await tx.resume.updateMany({
        where: { id, userId, deletedAt: null, version },
        data: { ...data, version: { increment: 1 } },
      });
      if (result.count !== 1) {
        const latest = await tx.resume.findFirst({ where: { id, userId, deletedAt: null }, select: { version: true } });
        throw new ApiError(409, "This resume was changed somewhere else.", "version_conflict", { currentVersion: latest?.version });
      }

      const updated = await tx.resume.findUniqueOrThrow({ where: { id } });

      const stale = await tx.resumeVersion.findMany({
        where: { resumeId: id },
        orderBy: { version: "desc" },
        skip: KEPT_VERSIONS,
        select: { id: true },
      });
      if (stale.length) await tx.resumeVersion.deleteMany({ where: { id: { in: stale.map((s) => s.id) } } });

      return toDocument(updated);
    });
  } catch (error) {
    // Two writers raced past the version check: the (resumeId, version) unique index decides.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const latest = await prisma.resume.findFirst({ where: { id, userId, deletedAt: null }, select: { version: true } });
      throw new ApiError(409, "This resume was changed somewhere else.", "version_conflict", { currentVersion: latest?.version ?? null });
    }
    throw error;
  }
}

export async function duplicateResume(userId: string, id: string): Promise<ResumeDocument> {
  const source = await prisma.resume.findFirst({ where: { id, userId, deletedAt: null } });
  if (!source) throw notFound("Resume not found.");
  const count = await prisma.resume.count({ where: { userId, deletedAt: null } });
  if (count >= FREE_LIMITS.resumes) {
    throw new ApiError(402, `Free accounts can keep ${FREE_LIMITS.resumes} resumes. Delete one to add another.`, "limit_reached", {
      limit: FREE_LIMITS.resumes,
    });
  }
  const copy = await prisma.resume.create({
    data: {
      userId,
      title: `${source.title} (copy)`,
      templateId: source.templateId,
      theme: source.theme as Prisma.InputJsonValue,
      page: source.page as Prisma.InputJsonValue,
      content: source.content as Prisma.InputJsonValue,
    },
  });
  return toDocument(copy);
}

export async function deleteResume(userId: string, id: string): Promise<void> {
  const result = await prisma.resume.updateMany({ where: { id, userId, deletedAt: null }, data: { deletedAt: new Date() } });
  if (result.count !== 1) throw notFound("Resume not found.");
}

export async function renameResume(userId: string, id: string, title: string): Promise<ResumeDocument> {
  if (!title.trim()) throw badRequest("Give the resume a title.");
  return updateResume(userId, id, { version: (await getResume(userId, id)).version, title });
}
