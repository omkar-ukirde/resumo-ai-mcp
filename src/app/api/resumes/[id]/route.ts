import { handle, json, assertBodySize, parseBody } from "@/lib/api/http";
import { requireUser } from "@/lib/auth-server";
import { deleteResume, getResume, updateResume } from "@/lib/resumes/service";
import { resumePatchSchema } from "@/lib/resume/schema";
import { FREE_LIMITS } from "@/lib/limits";

export const GET = handle(async (_request, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  return json({ resume: await getResume(user.id, id) });
});

export const PATCH = handle(async (request, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  assertBodySize(request, FREE_LIMITS.resumeBodyBytes);
  const patch = await parseBody(request, resumePatchSchema);
  return json({ resume: await updateResume(user.id, id, patch) });
});

export const DELETE = handle(async (_request, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  await deleteResume(user.id, id);
  return json({ ok: true });
});
