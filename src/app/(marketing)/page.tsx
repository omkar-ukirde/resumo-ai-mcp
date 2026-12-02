import Link from "next/link";
import { CheckCircle2, FileArchive, FileCheck2, Layers, Plug, Sparkles, Target } from "lucide-react";

const FEATURES = [
  {
    icon: Plug,
    title: "Bring your own AI via MCP (free)",
    body: "Connect Claude, Cursor, ZCode, ChatGPT, or any MCP-compatible AI directly to your resumes with full read & write access — never paywall AI editing.",
  },
  {
    icon: FileArchive,
    title: "LinkedIn & file import",
    body: "Drop your LinkedIn data-export ZIP (parsed locally with zero AI cost), a LinkedIn Save-to-PDF export, or any existing PDF/DOCX resume.",
  },
  {
    icon: FileCheck2,
    title: "5 ATS-verified templates",
    body: "Classic, Modern, Band, Compact, and Editorial share one semantic reading order with self-hosted fonts — tested end-to-end against real PDF text extraction.",
  },
  {
    icon: Target,
    title: "Instant ATS score & job tailoring",
    body: "Paste a job description for an instant, free deterministic keyword and structure score, then apply facts-only bullet rewrites one click at a time.",
  },
  {
    icon: Sparkles,
    title: "Facts-only AI writing assistant",
    body: "Draft summaries, tighten passive bullets, and write grounded cover letters. Resumo never invents employers, dates, or fake metrics.",
  },
  {
    icon: Layers,
    title: "Multi-model fallback gateway",
    body: "Powered by fast, low-cost small models with automatic provider failover, JSON repair, and circuit breaking — keeping built-in AI nearly free to run.",
  },
];

export default function MarketingHome() {
  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-6 sm:px-8">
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

      <main className="mx-auto w-full max-w-6xl px-6 pb-24 sm:px-8">
        <section className="grid gap-10 py-14 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-center lg:py-20">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-xs font-medium text-accent">
              Free tier · 5 ATS-safe templates · LinkedIn import
            </span>
            <h1 className="mt-5 max-w-2xl text-4xl font-semibold leading-[1.06] tracking-tight text-ink sm:text-6xl">
              Your LinkedIn profile, turned into a resume that gets interviews.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-muted">
              Import your LinkedIn export or an old resume, edit with live print-exact preview, score against any job
              description, and export clean PDFs — powered by fast, low-cost AI models that never invent facts.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/signup" className="btn btn-primary h-12 px-6 text-base">
                Build my resume free
              </Link>
              <Link href="/login" className="btn btn-secondary h-12 px-6 text-base">
                I have an account
              </Link>
            </div>
          </div>

          <aside className="rounded-card border border-line bg-surface p-6 shadow-[0_12px_36px_-14px_rgba(21,24,26,0.16)]">
            <p className="text-xs font-semibold uppercase tracking-wide text-accent">Free plan included</p>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-ink">
              $0 <span className="text-sm font-normal text-ink-muted">/ forever</span>
            </p>
            <ul className="mt-5 space-y-2.5 text-sm text-ink-muted">
              {[
                "Up to 3 active resumes with version history",
                "All 5 ATS-verified templates & 4 self-hosted fonts",
                "Unlimited watermark-free PDF & .txt exports",
                "Unlimited LinkedIn ZIP imports & ATS keyword scores",
                "Free read + write MCP server for Claude, Cursor & any AI",
                "100 built-in AI Copilot, review & tailoring calls per day",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-accent" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <Link href="/signup" className="btn btn-primary mt-6 w-full">
              Create free account
            </Link>
          </aside>
        </section>

        <section className="border-t border-line pt-14">
          <h2 className="text-2xl font-semibold tracking-tight text-ink">Everything you need, none of the paywall traps</h2>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <div key={title} className="rounded-card border border-line bg-surface p-5">
                <span className="inline-grid h-9 w-9 place-items-center rounded-lg bg-accent-soft text-accent">
                  <Icon size={18} />
                </span>
                <h3 className="mt-4 text-base font-semibold text-ink">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{body}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
