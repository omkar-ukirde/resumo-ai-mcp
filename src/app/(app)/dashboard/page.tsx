import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth-server";
import { listResumes } from "@/lib/resumes/service";
import { FREE_LIMITS } from "@/lib/limits";
import { ResumeList } from "./resume-list";

export const metadata = { title: "Your resumes" };

export default function DashboardPage() {
  return (
    <Suspense fallback={<div className="p-8" aria-busy />}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  const user = await getCurrentUser();
  const resumes = await listResumes(user.id);
  return <ResumeList resumes={resumes} limit={FREE_LIMITS.resumes} />;
}
