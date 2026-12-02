# Resumo

An AI resume builder: upload a LinkedIn export or an existing resume, get an ATS-friendly,
cleanly designed resume you can edit, tailor to a job description, and export as PDF.
The AI layer is model-agnostic — admins chain a cheap primary model with fallbacks, so the
product can run almost free without giving up quality.

Built with Next.js 16 (App Router, Cache Components), TypeScript, Tailwind v4, Prisma 7,
Auth.js v5, the Vercel AI SDK and Vitest.

## Quick start

Requirements: Node 20+ (developed on Node 26) and npm. No Docker needed — the database is a
project-local Postgres 17 that ships as an npm package.

```bash
npm install
cp .env.example .env          # then set AUTH_SECRET, ENCRYPTION_KEY (see comments in the file)
npm run db:start              # starts Postgres in ./.pgdata (idempotent)
npm run db:migrate            # applies migrations
npm run db:seed               # creates the admin account + default model catalogue
npm run dev                   # http://localhost:3000
```

Prefer Docker or a hosted Postgres? Set `DATABASE_URL` and skip `db:start`
(`docker compose up -d` gives you the same URL).

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js dev server, production build, production server |
| `npm run lint` / `typecheck` / `test` | ESLint, `tsc --noEmit`, Vitest |
| `npm run e2e` | Playwright end-to-end tests (reuses a running dev server; starts one in CI) |
| `npm run eval` | AI eval harness (default mock dry-run; pass `-- --live --k=3` to benchmark configured routes) |
| `npm run mcp` | Local stdio-to-HTTP MCP bridge (`RESUMO_URL` + `RESUMO_MCP_TOKEN`) for stdio-only MCP clients |
| `npm run check` | typecheck + lint + unit tests in one go |
| `npm run db:start` / `db:stop` | Start / stop the project-local Postgres |
| `npm run db:migrate` | Apply migrations (`migrate deploy` — safe everywhere) |
| `npm run db:migrate:dev` | Create a migration from schema changes (local only; can reset the DB) |
| `npm run db:seed` | Upsert the admin account and the default model catalogue |
| `npm run db:studio` | Prisma Studio |

## Templates and ATS readability

All five templates (Classic, Modern, Band, Compact, Editorial) render the **same semantic
markup** — a template is only a stylesheet, so reading order never changes. Fonts are
self-hosted (Fontsource), so every machine prints the same PDF.

`e2e/ats.spec.ts` prints every template to PDF with headless Chromium, extracts the text and
asserts it is complete and in reading order. Run it after any change to `resume.css`:

```bash
npm run e2e -- e2e/ats.spec.ts
```

Positioned elements (`position: relative/absolute`) are painted after in-flow content and
reorder the text stream for ATS parsers — keep the document free of them.

## Project layout

```
prisma/                 schema, migrations, seed
src/app/(marketing)     public landing page
src/app/(auth)          sign in / sign up
src/app/(app)           signed-in app (dashboard, editor, …)
src/app/api/            route handlers
src/lib/auth-server.ts  Data Access Layer — the only place that resolves the current user
src/lib/db.ts           Prisma client singleton
src/proxy.ts            optimistic route protection (real authz lives in the DAL)
src/generated/prisma    generated client (git-ignored; postinstall regenerates it)
src/lib/resume/         resume schema (single source of truth), text export, field specs
src/lib/resumes/        resume service (optimistic concurrency, snapshots, limits)
src/lib/ai/             multi-model gateway (router, circuit breaker, AES-GCM crypto, prompts, eval graders)
src/lib/parsers/        LinkedIn ZIP CSV, PDF (unpdf), DOCX (mammoth), local fallback parser
src/lib/ats/            deterministic keyword/synonym matcher and ATS structure scorer
src/components/resume/  the document renderer, its print-first stylesheet, template registry
src/components/editor/  editor UI, per-instance store, autosave, design/ATS/cover-letter panels
e2e/                    Playwright tests (auth, editor, ATS PDF order, admin gateway, import, AI assistant, ATS tailor)
scripts/eval/           eval harness runner (`npm run eval`)
scripts/pdf/            print-to-PDF helpers (headless Chromium + text extraction)
samples/fixtures/       anonymized golden fixtures for unit tests and evals
```

## Features

- **Import (`/import`)**: LinkedIn Data Export `.zip` (parsed deterministically at zero AI cost), LinkedIn "Save to PDF", standard PDF/DOCX/TXT, or pasted text with a live review screen before creating the resume.
- **Editor (`/resumes/[id]`)**: Live scaled preview, drag-and-drop reordering, optimistic-concurrency autosave, 5 ATS-verified templates, 4 self-hosted fonts, PDF & `.txt` export.
- **AI Copilot, Fix Mistakes & writing suite**: Always-on **AI Copilot** drawer (live diagnosis, recruiter critique, metric-interview questions, and one-click executable resume edits), whole-resume **AI Fix Mistakes** audit, starter bullet generator for blank roles, inline summary & bullet improvers, cover letter generator, and **Build with AI** from rough notes in `/import`.
- **ATS check & tailoring**: Instant zero-cost keyword/structure scoring against a pasted job description, plus one-click AI bullet tailoring and honest skill placement suggestions.
- **AI Gateway (`/admin`)**: Admin-only console to manage providers (OpenAI, Google Gemini, Groq, Anthropic, or OpenAI-compatible such as Ollama / LiteLLM proxy), AES-256-GCM encrypted API keys, per-task fallback chains across 10 AI tasks, live model ping tests, circuit breakers, and cost/latency logs.
- **Built-in MCP server (`/api/mcp` & `npm run mcp`)**: Full free read + write Model Context Protocol server (Streamable HTTP + optional stdio bridge). Users generate a personal token in `/settings` or the editor's **MCP** button and connect Claude Desktop, Claude Code, Cursor, ZCode, ChatGPT, or any MCP client to list, read, create, edit, design, ATS-score, and export their resumes without waiting for paid AI keys.
- **SaaS guardrails (`/settings`)**: Free-tier quotas (3 resumes, 100 AI calls/day), sliding-window rate limits, optional Cloudflare Turnstile on signup, email verification, and security headers.

## Environment

See `.env.example`. Secrets never leave the server: API keys for model providers come from env
vars or from `/admin` (stored AES-256-GCM encrypted with `ENCRYPTION_KEY`).
