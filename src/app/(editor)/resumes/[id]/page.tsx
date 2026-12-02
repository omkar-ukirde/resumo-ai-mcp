import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth-server";
import { loadResume } from "@/lib/resumes/load";
import { ResumeEditor } from "@/components/editor/resume-editor";

export const metadata = { title: "Edit resume" };

/** Focused editor route: no app sidebar, the document gets the whole window. */
export default function ResumeEditorPage(props: PageProps<"/resumes/[id]">) {
  return (
    <Suspense fallback={<EditorSkeleton />}>
      <EditorLoader params={props.params} />
    </Suspense>
  );
}

async function EditorLoader({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  const { id } = await params;
  const resume = await loadResume(user.id, id);
  return <ResumeEditor key={resume.id} initial={resume} />;
}

function EditorSkeleton() {
  return (
    <div className="flex h-dvh flex-col bg-paper" aria-busy>
      <div className="h-[57px] animate-pulse border-b border-line bg-surface" />
      <div className="grid flex-1 gap-4 p-4 lg:grid-cols-[minmax(0,480px)_minmax(0,1fr)]">
        <div className="animate-pulse rounded-card bg-surface" />
        <div className="animate-pulse rounded-card bg-surface" />
      </div>
    </div>
  );
}
