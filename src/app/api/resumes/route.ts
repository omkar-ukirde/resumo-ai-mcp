import { z } from "zod";
import { handle, json, parseBody } from "@/lib/api/http";
import { requireUser } from "@/lib/auth-server";
import { createResume, listResumes } from "@/lib/resumes/service";
import { resumeContentSchema, TEMPLATE_IDS } from "@/lib/resume/schema";
import { FREE_LIMITS } from "@/lib/limits";

const createSchema = z
  .object({
    title: z.string().trim().max(200).optional(),
    templateId: z.enum(TEMPLATE_IDS).optional(),
    content: resumeContentSchema.optional(),
  })
  .strict();

export const GET = handle(async () => {
  const user = await requireUser();
  const [resumes, total] = await Promise.all([
    listResumes(user.id),
    // listResumes already scopes by user; the count is cheap and keeps the limit in one place
    Promise.resolve(FREE_LIMITS.resumes),
  ]);
  return json({ resumes, limit: total });
});

export const POST = handle(async (request) => {
  const user = await requireUser();
  const input = await parseBody(request, createSchema);
  const resume = await createResume(user.id, input);
  return json({ resume }, { status: 201 });
});
