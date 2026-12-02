import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth-server";
import { ResumeSheet } from "@/components/resume/resume-document";
import { PrintControls } from "@/components/resume/print-controls";
import { loadResume } from "@/lib/resumes/load";

export const metadata = { title: "Print resume" };

/** Bare route: only the document, paginated by the browser. Opened from the editor's Download menu. */
export default function PrintPage(props: PageProps<"/r/[id]/print">) {
  return (
    <Suspense fallback={null}>
      <PrintLoader params={props.params} />
    </Suspense>
  );
}

async function PrintLoader({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  const { id } = await params;
  const resume = await loadResume(user.id, id);
  return (
    <main>
      <ResumeSheet resume={resume} mode="print" />
      <PrintControls />
    </main>
  );
}
