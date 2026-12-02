import "server-only";
import { createOpenAI } from "@ai-sdk/openai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createGroq } from "@ai-sdk/groq";
import { createAnthropic } from "@ai-sdk/anthropic";
import type { LanguageModel } from "ai";
import { decryptSecret } from "./crypto";

export const PROVIDER_TYPES = ["openai", "google", "groq", "anthropic", "openai-compatible"] as const;
export type ProviderType = (typeof PROVIDER_TYPES)[number];

export type ProviderRecord = {
  id: string;
  name: string;
  type: string;
  baseUrl: string | null;
  apiKeyEncrypted: string | null;
  apiKeyEnvVar: string | null;
  enabled: boolean;
};

export type ModelStepRecord = {
  modelId: string;
  model: string;
  label: string | null;
  inputPricePerMtok: number;
  outputPricePerMtok: number;
  supportsStructuredOutput: boolean;
  maxInputTokens: number | null;
  provider: ProviderRecord;
};

export function resolveProviderApiKey(provider: ProviderRecord): string | null {
  if (provider.apiKeyEncrypted) {
    return decryptSecret(provider.apiKeyEncrypted);
  }
  if (provider.apiKeyEnvVar) {
    const val = process.env[provider.apiKeyEnvVar]?.trim();
    if (val) return val;
  }
  return null;
}

export function hasProviderKey(provider: ProviderRecord): { configured: boolean; source: "database" | "env" | "none" } {
  if (provider.apiKeyEncrypted) return { configured: true, source: "database" };
  if (provider.apiKeyEnvVar && process.env[provider.apiKeyEnvVar]?.trim()) {
    return { configured: true, source: "env" };
  }
  // Local OpenAI-compatible servers (e.g. Ollama) often require no API key.
  if (provider.type === "openai-compatible" && provider.baseUrl) {
    return { configured: true, source: "none" };
  }
  return { configured: false, source: "none" };
}

/**
 * Instantiates an AI SDK LanguageModel for a configured provider + model definition.
 * Secrets stay strictly on the server and are never returned to clients.
 */
export function buildLanguageModel(step: ModelStepRecord): LanguageModel {
  const { provider, model } = step;
  const apiKey = resolveProviderApiKey(provider);

  switch (provider.type) {
    case "openai": {
      if (!apiKey) throw new Error(`No API key configured for provider "${provider.name}".`);
      const openai = createOpenAI({ apiKey, baseURL: provider.baseUrl ?? undefined });
      return openai(model);
    }
    case "google": {
      if (!apiKey) throw new Error(`No API key configured for provider "${provider.name}".`);
      const google = createGoogleGenerativeAI({ apiKey, baseURL: provider.baseUrl ?? undefined });
      return google(model);
    }
    case "groq": {
      if (!apiKey) throw new Error(`No API key configured for provider "${provider.name}".`);
      const groq = createGroq({ apiKey, baseURL: provider.baseUrl ?? undefined });
      return groq(model);
    }
    case "anthropic": {
      if (!apiKey) throw new Error(`No API key configured for provider "${provider.name}".`);
      const anthropic = createAnthropic({ apiKey, baseURL: provider.baseUrl ?? undefined });
      return anthropic(model);
    }
    case "openai-compatible": {
      if (!provider.baseUrl) {
        throw new Error(`Provider "${provider.name}" (openai-compatible) requires a baseUrl.`);
      }
      // OpenAI-compatible servers (Ollama, vLLM, LiteLLM proxy, OpenRouter) use .chat()
      // because many do not implement the newer OpenAI Responses API.
      const compat = createOpenAI({
        apiKey: apiKey ?? "not-required",
        baseURL: provider.baseUrl,
        name: provider.name,
      });
      return compat.chat(model);
    }
    default:
      throw new Error(`Unsupported provider type "${provider.type}".`);
  }
}
