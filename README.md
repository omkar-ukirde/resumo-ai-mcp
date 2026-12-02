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
src/components/resume/  the document renderer, its print-first stylesheet, template registry
src/components/editor/  editor UI, per-instance store, autosave, design panel
e2e/                    Playwright tests, including the ATS readability check
scripts/pdf/            print-to-PDF helpers (headless Chromium + text extraction)
src/app/api/            route handlers
```

## Environment

See `.env.example`. Secrets never leave the server: API keys for model providers come from env
vars or from `/admin` (stored AES-encrypted with `ENCRYPTION_KEY`).

## Status

Being built in slices; see the commit history (`feat:` commits, one per slice).
