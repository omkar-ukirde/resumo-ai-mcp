import Link from "next/link";

export default function MarketingHome() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col px-6 py-8 sm:px-8">
      <header className="flex items-center justify-between">
        <Link href="/" className="text-[22px] font-semibold tracking-tight text-ink">
          Resumo
        </Link>
        <div className="flex items-center gap-2">
          <Link href="/login" className="btn btn-ghost">
            Sign in
          </Link>
          <Link href="/signup" className="btn btn-primary">
            Start free
          </Link>
        </div>
      </header>

      <section className="my-auto py-20">
        <h1 className="max-w-2xl text-5xl font-semibold leading-[1.05] tracking-tight text-ink sm:text-6xl">
          Your LinkedIn profile, turned into a resume that gets interviews.
        </h1>
        <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-muted">
          Upload your LinkedIn export or an old resume. Resumo builds an ATS-friendly, cleanly
          designed resume you can edit, tailor to any job description, and export as PDF.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link href="/signup" className="btn btn-primary h-12 px-6 text-base">
            Build my resume
          </Link>
          <Link href="/login" className="btn btn-secondary h-12 px-6 text-base">
            I have an account
          </Link>
        </div>
      </section>
    </main>
  );
}
