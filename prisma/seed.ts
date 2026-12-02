/**
 * Creates (or promotes) the admin account from ADMIN_* env vars and seeds the AI model
 * catalogue with a sensible default chain per task. Safe to re-run: everything is an upsert.
 *
 *   npm run db:seed
 */
import "dotenv/config";
import { hash } from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

async function seedAdmin() {
  const email = process.env.ADMIN_EMAIL?.toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) {
    console.log("ADMIN_EMAIL / ADMIN_PASSWORD not set — skipping admin seed.");
    return;
  }
  const name = process.env.ADMIN_NAME ?? "Admin";
  await prisma.user.upsert({
    where: { email },
    create: { name, email, passwordHash: await hash(password, 10), role: "ADMIN" },
    update: { role: "ADMIN" },
  });
  console.log(`Admin ready: ${email}`);
}

/**
 * Default model chains. Every entry is `provider:model`; providers resolve their key from the
 * env var listed here unless an admin adds one at /admin (stored encrypted). Costs are
 * list prices in USD per million tokens at the time of writing — edit at /admin when they change.
 */
const PROVIDERS = [
  { name: "google", type: "google", apiKeyEnvVar: "GEMINI_API_KEY", baseUrl: null },
  { name: "groq", type: "groq", apiKeyEnvVar: "GROQ_API_KEY", baseUrl: null },
  { name: "openai", type: "openai", apiKeyEnvVar: "OPENAI_API_KEY", baseUrl: null },
  { name: "ollama", type: "openai-compatible", apiKeyEnvVar: null, baseUrl: "http://127.0.0.1:11434/v1" },
] as const;

type ModelSeed = { provider: string; model: string; label: string; input: number; output: number; structured: boolean; maxInput?: number };

const MODELS: ModelSeed[] = [
  { provider: "google", model: "gemini-2.0-flash", label: "Gemini 2.0 Flash", input: 0.1, output: 0.4, structured: true, maxInput: 1_000_000 },
  { provider: "google", model: "gemini-2.5-flash-lite", label: "Gemini 2.5 Flash-Lite", input: 0.1, output: 0.4, structured: true, maxInput: 1_000_000 },
  { provider: "groq", model: "llama-3.1-8b-instant", label: "Llama 3.1 8B (Groq)", input: 0.05, output: 0.08, structured: false, maxInput: 128_000 },
  { provider: "openai", model: "gpt-4o-mini", label: "GPT-4o mini", input: 0.15, output: 0.6, structured: true, maxInput: 128_000 },
  { provider: "ollama", model: "qwen2.5:7b", label: "Qwen 2.5 7B (local Ollama)", input: 0, output: 0, structured: false, maxInput: 32_000 },
];

/** task → ordered chain. Position 0 is the primary; the rest are tried in order. */
const ROUTES: Record<string, string[]> = {
  parse_resume: ["google:gemini-2.0-flash", "openai:gpt-4o-mini", "groq:llama-3.1-8b-instant"],
  generate_summary: ["groq:llama-3.1-8b-instant", "google:gemini-2.0-flash", "openai:gpt-4o-mini"],
  improve_bullets: ["groq:llama-3.1-8b-instant", "google:gemini-2.0-flash", "openai:gpt-4o-mini"],
  cover_letter: ["google:gemini-2.0-flash", "openai:gpt-4o-mini", "groq:llama-3.1-8b-instant"],
  ats_suggestions: ["groq:llama-3.1-8b-instant", "google:gemini-2.0-flash", "openai:gpt-4o-mini"],
  tailor: ["google:gemini-2.0-flash", "openai:gpt-4o-mini", "groq:llama-3.1-8b-instant"],
  copilot_chat: ["google:gemini-2.0-flash", "groq:llama-3.1-8b-instant", "openai:gpt-4o-mini"],
  review_resume: ["google:gemini-2.0-flash", "groq:llama-3.1-8b-instant", "openai:gpt-4o-mini"],
  generate_bullets: ["groq:llama-3.1-8b-instant", "google:gemini-2.0-flash", "openai:gpt-4o-mini"],
  build_from_prompt: ["google:gemini-2.0-flash", "openai:gpt-4o-mini", "groq:llama-3.1-8b-instant"],
};

async function seedModels() {
  for (const provider of PROVIDERS) {
    await prisma.modelProvider.upsert({
      where: { name: provider.name },
      create: { ...provider, apiKeyEnvVar: provider.apiKeyEnvVar ?? null },
      update: {},
    });
  }

  const idByKey = new Map<string, string>();
  for (const m of MODELS) {
    const provider = await prisma.modelProvider.findUniqueOrThrow({ where: { name: m.provider } });
    const row = await prisma.modelDefinition.upsert({
      where: { providerId_model: { providerId: provider.id, model: m.model } },
      create: {
        providerId: provider.id,
        model: m.model,
        label: m.label,
        inputPricePerMtok: m.input,
        outputPricePerMtok: m.output,
        supportsStructuredOutput: m.structured,
        maxInputTokens: m.maxInput ?? null,
      },
      update: {
        label: m.label,
        inputPricePerMtok: m.input,
        outputPricePerMtok: m.output,
        supportsStructuredOutput: m.structured,
        maxInputTokens: m.maxInput ?? null,
      },
    });
    idByKey.set(`${m.provider}:${m.model}`, row.id);
  }

  for (const [task, chain] of Object.entries(ROUTES)) {
    await prisma.aiTaskRoute.upsert({ where: { task }, create: { task }, update: {} });
    await prisma.modelRouteStep.deleteMany({ where: { routeTask: task } });
    await prisma.modelRouteStep.createMany({
      data: chain.flatMap((key, position) => {
        const modelId = idByKey.get(key);
        return modelId ? [{ routeTask: task, position, modelId }] : [];
      }),
    });
  }
  console.log(`Model catalogue seeded: ${MODELS.length} models, ${Object.keys(ROUTES).length} task routes.`);
}

async function main() {
  await seedAdmin();
  await seedModels();
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
