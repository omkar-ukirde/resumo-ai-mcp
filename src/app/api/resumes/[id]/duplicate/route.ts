import { handle, json } from "@/lib/api/http";
import { requireUser } from "@/lib/auth-server";
import { duplicateResume } from "@/lib/resumes/service";

export const POST = handle(async (_request, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  return json({ resume: await duplicateResume(user.id, id) }, { status: 201 });
});
