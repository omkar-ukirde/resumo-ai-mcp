import { handle } from "@/lib/api/http";
import { requireUser } from "@/lib/auth-server";
import { getResume } from "@/lib/resumes/service";
import { resumeToText } from "@/lib/resume/text";

/** ATS-friendly plain text, for pasting into application portals. */
export const GET = handle(async (_request, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  const resume = await getResume(user.id, id);
  const filename = `${resume.title.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") || "resume"}.txt`;
  return new Response(resumeToText(resume), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
});
