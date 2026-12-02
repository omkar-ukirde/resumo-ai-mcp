import "server-only";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { badRequest, notFound } from "@/lib/api/http";
import { aiCircuitBreaker } from "./circuit-breaker";
import { encryptSecret } from "./crypto";
import { hasProviderKey, PROVIDER_TYPES } from "./providers";
import { AI_TASK_NAMES, AI_TASKS, type AiTaskName } from "./tasks";

const BLOCKED_METADATA_HOSTS = new Set(["169.254.169.254", "metadata.google.internal", "100.100.100.200", "[fd00:ec2::254]"]);

function isSafeProviderUrl(raw: string): boolean {
  if (raw === "") return true;
  try {
    const u = new URL(raw);
    if (u.protocol !== "http:" && u.protocol !== "https:") return false;
    if (BLOCKED_METADATA_HOSTS.has(u.hostname.toLowerCase())) return false;
    return true;
  } catch {
    return false;
  }
}

const optionalUrl = z
  .string()
  .trim()
  .max(300)
  .refine(isSafeProviderUrl, "Base URL must be a valid http(s) URL and not a cloud metadata endpoint.")
  .transform((v) => (v === "" ? null : v));

const optionalEnvVar = z
  .string()
  .trim()
  .max(80)
  .refine((v) => v === "" || /^[A-Z][A-Z0-9_]*$/.test(v), "Env var name must be uppercase letters, numbers and underscores.")
  .transform((v) => (v === "" ? null : v));

export const createProviderSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2)
      .max(40)
      .regex(/^[a-z0-9][a-z0-9-_]*$/, "Use lowercase letters, numbers, hyphens or underscores."),
    type: z.enum(PROVIDER_TYPES),
    baseUrl: optionalUrl.optional(),
    apiKey: z.string().trim().max(500).optional(),
    apiKeyEnvVar: optionalEnvVar.optional(),
    enabled: z.boolean().optional(),
  })
  .strict();

export const updateProviderSchema = z
  .object({
    type: z.enum(PROVIDER_TYPES).optional(),
    baseUrl: optionalUrl.optional(),
    apiKey: z.string().trim().max(500).optional(),
    clearApiKey: z.boolean().optional(),
    apiKeyEnvVar: optionalEnvVar.optional(),
    enabled: z.boolean().optional(),
  })
  .strict();

export const createModelSchema = z
  .object({
    providerId: z.string().min(1).max(64),
    model: z.string().trim().min(1).max(160),
    label: z.string().trim().max(120).optional(),
    inputPricePerMtok: z.number().min(0).max(10_000).default(0),
    outputPricePerMtok: z.number().min(0).max(10_000).default(0),
    supportsStructuredOutput: z.boolean().default(true),
    maxInputTokens: z.number().int().min(1024).max(10_000_000).nullable().optional(),
    enabled: z.boolean().default(true),
  })
  .strict();

export const updateModelSchema = z
  .object({
    model: z.string().trim().min(1).max(160).optional(),
    label: z.string().trim().max(120).nullable().optional(),
    inputPricePerMtok: z.number().min(0).max(10_000).optional(),
    outputPricePerMtok: z.number().min(0).max(10_000).optional(),
    supportsStructuredOutput: z.boolean().optional(),
    maxInputTokens: z.number().int().min(1024).max(10_000_000).nullable().optional(),
    enabled: z.boolean().optional(),
    resetBreaker: z.boolean().optional(),
  })
  .strict();

export const updateRouteSchema = z
  .object({
    task: z.enum(AI_TASK_NAMES),
    modelIds: z.array(z.string().min(1).max(64)).max(10),
  })
  .strict();

export type AdminModelView = {
  id: string;
  providerId: string;
  providerName: string;
  model: string;
  label: string | null;
  inputPricePerMtok: number;
  outputPricePerMtok: number;
  supportsStructuredOutput: boolean;
  maxInputTokens: number | null;
  enabled: boolean;
  breaker: { status: "closed" | "open" | "half-open"; failures: number; lastErrorCode?: string };
};

export type AdminProviderView = {
  id: string;
  name: string;
  type: string;
  baseUrl: string | null;
  apiKeyEnvVar: string | null;
  keyConfigured: boolean;
  keySource: "database" | "env" | "none";
  hasStoredKey: boolean;
  enabled: boolean;
  models: AdminModelView[];
};

export type AdminRouteView = {
  task: AiTaskName;
  label: string;
  description: string;
  steps: Array<{
    position: number;
    modelId: string;
    model: string;
    label: string | null;
    providerName: string;
    enabled: boolean;
    providerEnabled: boolean;
    keyConfigured: boolean;
  }>;
};

export async function listProvidersAdmin(): Promise<AdminProviderView[]> {
  const rows = await prisma.modelProvider.findMany({
    orderBy: [{ name: "asc" }],
    include: {
      models: { orderBy: [{ model: "asc" }] },
    },
  });

  return rows.map((p) => {
    const keyStatus = hasProviderKey(p);
    return {
      id: p.id,
      name: p.name,
      type: p.type,
      baseUrl: p.baseUrl,
      apiKeyEnvVar: p.apiKeyEnvVar,
      keyConfigured: keyStatus.configured,
      keySource: keyStatus.source,
      hasStoredKey: Boolean(p.apiKeyEncrypted),
      enabled: p.enabled,
      models: p.models.map((m) => ({
        id: m.id,
        providerId: m.providerId,
        providerName: p.name,
        model: m.model,
        label: m.label,
        inputPricePerMtok: m.inputPricePerMtok,
        outputPricePerMtok: m.outputPricePerMtok,
        supportsStructuredOutput: m.supportsStructuredOutput,
        maxInputTokens: m.maxInputTokens,
        enabled: m.enabled,
        breaker: aiCircuitBreaker.getState(m.id),
      })),
    };
  });
}

export async function createProviderAdmin(input: z.infer<typeof createProviderSchema>): Promise<AdminProviderView> {
  if (input.type === "openai-compatible" && !input.baseUrl) {
    throw badRequest("OpenAI-compatible providers require a Base URL (for example http://127.0.0.1:11434/v1).");
  }
  const apiKeyEncrypted = input.apiKey ? encryptSecret(input.apiKey) : null;
  const created = await prisma.modelProvider.create({
    data: {
      name: input.name,
      type: input.type,
      baseUrl: input.baseUrl ?? null,
      apiKeyEncrypted,
      apiKeyEnvVar: input.apiKeyEnvVar ?? null,
      enabled: input.enabled ?? true,
    },
    include: { models: true },
  });
  const keyStatus = hasProviderKey(created);
  return {
    id: created.id,
    name: created.name,
    type: created.type,
    baseUrl: created.baseUrl,
    apiKeyEnvVar: created.apiKeyEnvVar,
    keyConfigured: keyStatus.configured,
    keySource: keyStatus.source,
    hasStoredKey: Boolean(created.apiKeyEncrypted),
    enabled: created.enabled,
    models: [],
  };
}

export async function updateProviderAdmin(id: string, input: z.infer<typeof updateProviderSchema>): Promise<AdminProviderView> {
  const existing = await prisma.modelProvider.findUnique({ where: { id }, include: { models: true } });
  if (!existing) throw notFound("Provider not found.");

  const nextType = input.type ?? existing.type;
  const nextBaseUrl = input.baseUrl !== undefined ? input.baseUrl : existing.baseUrl;
  if (nextType === "openai-compatible" && !nextBaseUrl) {
    throw badRequest("OpenAI-compatible providers require a Base URL.");
  }

  let apiKeyEncrypted = existing.apiKeyEncrypted;
  if (input.clearApiKey) apiKeyEncrypted = null;
  else if (input.apiKey) apiKeyEncrypted = encryptSecret(input.apiKey);

  const updated = await prisma.modelProvider.update({
    where: { id },
    data: {
      type: nextType,
      baseUrl: nextBaseUrl,
      apiKeyEncrypted,
      apiKeyEnvVar: input.apiKeyEnvVar !== undefined ? input.apiKeyEnvVar : existing.apiKeyEnvVar,
      enabled: input.enabled ?? existing.enabled,
    },
    include: { models: { orderBy: { model: "asc" } } },
  });

  for (const m of updated.models) aiCircuitBreaker.reset(m.id);

  const keyStatus = hasProviderKey(updated);
  return {
    id: updated.id,
    name: updated.name,
    type: updated.type,
    baseUrl: updated.baseUrl,
    apiKeyEnvVar: updated.apiKeyEnvVar,
    keyConfigured: keyStatus.configured,
    keySource: keyStatus.source,
    hasStoredKey: Boolean(updated.apiKeyEncrypted),
    enabled: updated.enabled,
    models: updated.models.map((m) => ({
      id: m.id,
      providerId: m.providerId,
      providerName: updated.name,
      model: m.model,
      label: m.label,
      inputPricePerMtok: m.inputPricePerMtok,
      outputPricePerMtok: m.outputPricePerMtok,
      supportsStructuredOutput: m.supportsStructuredOutput,
      maxInputTokens: m.maxInputTokens,
      enabled: m.enabled,
      breaker: aiCircuitBreaker.getState(m.id),
    })),
  };
}

export async function deleteProviderAdmin(id: string): Promise<void> {
  const existing = await prisma.modelProvider.findUnique({ where: { id }, select: { id: true } });
  if (!existing) throw notFound("Provider not found.");
  await prisma.modelProvider.delete({ where: { id } });
}

export async function createModelAdmin(input: z.infer<typeof createModelSchema>): Promise<AdminModelView> {
  const provider = await prisma.modelProvider.findUnique({ where: { id: input.providerId } });
  if (!provider) throw notFound("Provider not found.");

  const created = await prisma.modelDefinition.create({
    data: {
      providerId: input.providerId,
      model: input.model,
      label: input.label?.trim() || null,
      inputPricePerMtok: input.inputPricePerMtok,
      outputPricePerMtok: input.outputPricePerMtok,
      supportsStructuredOutput: input.supportsStructuredOutput,
      maxInputTokens: input.maxInputTokens ?? null,
      enabled: input.enabled,
    },
  });

  return {
    id: created.id,
    providerId: created.providerId,
    providerName: provider.name,
    model: created.model,
    label: created.label,
    inputPricePerMtok: created.inputPricePerMtok,
    outputPricePerMtok: created.outputPricePerMtok,
    supportsStructuredOutput: created.supportsStructuredOutput,
    maxInputTokens: created.maxInputTokens,
    enabled: created.enabled,
    breaker: aiCircuitBreaker.getState(created.id),
  };
}

export async function updateModelAdmin(id: string, input: z.infer<typeof updateModelSchema>): Promise<AdminModelView> {
  const existing = await prisma.modelDefinition.findUnique({ where: { id }, include: { provider: true } });
  if (!existing) throw notFound("Model not found.");

  const updated = await prisma.modelDefinition.update({
    where: { id },
    data: {
      model: input.model ?? existing.model,
      label: input.label !== undefined ? (input.label?.trim() || null) : existing.label,
      inputPricePerMtok: input.inputPricePerMtok ?? existing.inputPricePerMtok,
      outputPricePerMtok: input.outputPricePerMtok ?? existing.outputPricePerMtok,
      supportsStructuredOutput: input.supportsStructuredOutput ?? existing.supportsStructuredOutput,
      maxInputTokens: input.maxInputTokens !== undefined ? input.maxInputTokens : existing.maxInputTokens,
      enabled: input.enabled ?? existing.enabled,
    },
  });

  if (input.resetBreaker || input.enabled) {
    aiCircuitBreaker.reset(updated.id);
  }

  return {
    id: updated.id,
    providerId: updated.providerId,
    providerName: existing.provider.name,
    model: updated.model,
    label: updated.label,
    inputPricePerMtok: updated.inputPricePerMtok,
    outputPricePerMtok: updated.outputPricePerMtok,
    supportsStructuredOutput: updated.supportsStructuredOutput,
    maxInputTokens: updated.maxInputTokens,
    enabled: updated.enabled,
    breaker: aiCircuitBreaker.getState(updated.id),
  };
}

export async function deleteModelAdmin(id: string): Promise<void> {
  const existing = await prisma.modelDefinition.findUnique({ where: { id }, select: { id: true } });
  if (!existing) throw notFound("Model not found.");
  await prisma.modelDefinition.delete({ where: { id } });
  aiCircuitBreaker.reset(id);
}

export async function listRoutesAdmin(): Promise<AdminRouteView[]> {
  const routes = await prisma.aiTaskRoute.findMany({
    include: {
      steps: {
        orderBy: { position: "asc" },
        include: {
          model: { include: { provider: true } },
        },
      },
    },
  });
  const byTask = new Map(routes.map((r) => [r.task, r]));

  return AI_TASK_NAMES.map((task) => {
    const spec = AI_TASKS[task];
    const row = byTask.get(task);
    return {
      task,
      label: spec.label,
      description: spec.description,
      steps: (row?.steps ?? []).map((s) => ({
        position: s.position,
        modelId: s.modelId,
        model: s.model.model,
        label: s.model.label,
        providerName: s.model.provider.name,
        enabled: s.model.enabled,
        providerEnabled: s.model.provider.enabled,
        keyConfigured: hasProviderKey(s.model.provider).configured,
      })),
    };
  });
}

export async function updateRouteAdmin(input: z.infer<typeof updateRouteSchema>): Promise<AdminRouteView[]> {
  const uniqueIds = Array.from(new Set(input.modelIds));
  if (uniqueIds.length !== input.modelIds.length) {
    throw badRequest("A route cannot contain the same model twice.");
  }

  if (uniqueIds.length) {
    const found = await prisma.modelDefinition.count({ where: { id: { in: uniqueIds } } });
    if (found !== uniqueIds.length) {
      throw badRequest("One or more selected models do not exist.");
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.aiTaskRoute.upsert({
      where: { task: input.task },
      update: {},
      create: { task: input.task },
    });
    await tx.modelRouteStep.deleteMany({ where: { routeTask: input.task } });
    if (uniqueIds.length) {
      await tx.modelRouteStep.createMany({
        data: uniqueIds.map((modelId, position) => ({
          routeTask: input.task,
          position,
          modelId,
        })),
      });
    }
  });

  return listRoutesAdmin();
}
