"use client";

import { useState } from "react";
import { apiFetch } from "@/lib/api/client";
import type { AdminModelView, AdminProviderView, AdminRouteView } from "@/lib/ai/admin-service";
import type { AdminUsageSummary } from "@/lib/ai/usage";

type Tab = "routes" | "providers" | "usage";

type TestResult = {
  ok: boolean;
  latencyMs: number;
  provider: string;
  model: string;
  errorCode?: string;
  errorMessage?: string;
};

const PROVIDER_TYPE_OPTIONS = [
  { value: "google", label: "Google Gemini" },
  { value: "groq", label: "Groq" },
  { value: "openai", label: "OpenAI" },
  { value: "anthropic", label: "Anthropic" },
  { value: "openai-compatible", label: "OpenAI-compatible (Ollama / LiteLLM / vLLM)" },
] as const;

export function AdminConsole({
  initialProviders,
  initialRoutes,
  initialUsage,
}: {
  initialProviders: AdminProviderView[];
  initialRoutes: AdminRouteView[];
  initialUsage: AdminUsageSummary;
}) {
  const [tab, setTab] = useState<Tab>("routes");
  const [providers, setProviders] = useState(initialProviders);
  const [routes, setRoutes] = useState(initialRoutes);
  const [usage, setUsage] = useState(initialUsage);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, TestResult>>({});

  const allModels: AdminModelView[] = providers.flatMap((p) => p.models);

  async function refreshAll() {
    const [pRes, rRes, uRes] = await Promise.all([
      apiFetch<{ providers: AdminProviderView[] }>("/api/admin/providers"),
      apiFetch<{ routes: AdminRouteView[] }>("/api/admin/routes"),
      apiFetch<{ usage: AdminUsageSummary }>("/api/admin/usage?days=30"),
    ]);
    setProviders(pRes.providers);
    setRoutes(rRes.routes);
    setUsage(uRes.usage);
  }

  function showOk(text: string) {
    setNotice({ kind: "ok", text });
  }

  function showErr(error: unknown) {
    setNotice({ kind: "err", text: error instanceof Error ? error.message : "Action failed." });
  }

  async function saveRoute(task: AdminRouteView["task"], modelIds: string[]) {
    setBusyKey(`route:${task}`);
    setNotice(null);
    try {
      const res = await apiFetch<{ routes: AdminRouteView[] }>("/api/admin/routes", {
        method: "PUT",
        json: { task, modelIds },
      });
      setRoutes(res.routes);
      showOk(`Saved route for ${task}.`);
    } catch (error) {
      showErr(error);
    } finally {
      setBusyKey(null);
    }
  }

  async function testModel(modelId: string) {
    setBusyKey(`test:${modelId}`);
    setNotice(null);
    try {
      const res = await apiFetch<{ result: TestResult }>(`/api/admin/models/${modelId}/test`, { method: "POST" });
      setTestResults((prev) => ({ ...prev, [modelId]: res.result }));
      await refreshAll();
    } catch (error) {
      showErr(error);
    } finally {
      setBusyKey(null);
    }
  }

  const readyProviders = providers.filter((p) => p.enabled && p.keyConfigured).length;

  return (
    <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">AI Gateway</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Configure providers, encrypted API keys, and per-task fallback chains. Changes apply immediately with no restart.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span
            className={`rounded-full px-3 py-1 font-medium ${
              readyProviders > 0 ? "bg-accent-soft text-accent" : "bg-attention-soft text-attention"
            }`}
          >
            {readyProviders > 0 ? `${readyProviders} provider${readyProviders === 1 ? "" : "s"} ready` : "No provider key configured yet"}
          </span>
          <button
            type="button"
            className="btn btn-secondary h-8 px-3 text-xs"
            onClick={() => void refreshAll().then(() => showOk("Refreshed.")).catch(showErr)}
          >
            Refresh
          </button>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className={`mt-5 flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-sm ${
            notice.kind === "ok"
              ? "border-accent/25 bg-accent-soft/60 text-accent"
              : "border-danger/25 bg-danger-soft text-danger"
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" className="text-xs underline" onClick={() => setNotice(null)}>
            Dismiss
          </button>
        </div>
      )}

      <div className="mt-6 flex gap-1 border-b border-line" role="tablist" aria-label="AI Gateway sections">
        {(
          [
            ["routes", "Task routes"],
            ["providers", "Providers & models"],
            ["usage", "Usage & logs"],
          ] as const
        ).map(([id, label]) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(id)}
              className={`-mb-px border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                active ? "border-accent text-accent" : "border-transparent text-ink-muted hover:text-ink"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {tab === "routes" && (
        <RoutesSection
          routes={routes}
          allModels={allModels}
          busyKey={busyKey}
          onSaveRoute={saveRoute}
        />
      )}

      {tab === "providers" && (
        <ProvidersSection
          providers={providers}
          busyKey={busyKey}
          testResults={testResults}
          setBusyKey={setBusyKey}
          onChanged={async (msg) => {
            await refreshAll();
            showOk(msg);
          }}
          onError={showErr}
          onTestModel={testModel}
        />
      )}

      {tab === "usage" && <UsageSection usage={usage} />}
    </main>
  );
}

// ---------------------------------------------------------------------------
// Routes tab
// ---------------------------------------------------------------------------

function RoutesSection({
  routes,
  allModels,
  busyKey,
  onSaveRoute,
}: {
  routes: AdminRouteView[];
  allModels: AdminModelView[];
  busyKey: string | null;
  onSaveRoute: (task: AdminRouteView["task"], modelIds: string[]) => Promise<void>;
}) {
  return (
    <section className="mt-6 grid gap-4">
      {routes.map((route) => {
        const busy = busyKey === `route:${route.task}`;
        const usedIds = new Set(route.steps.map((s) => s.modelId));
        const available = allModels.filter((m) => !usedIds.has(m.id));
        const currentIds = route.steps.map((s) => s.modelId);

        const move = (idx: number, delta: -1 | 1) => {
          const next = [...currentIds];
          const target = idx + delta;
          if (target < 0 || target >= next.length) return;
          [next[idx], next[target]] = [next[target], next[idx]];
          void onSaveRoute(route.task, next);
        };

        const remove = (idx: number) => {
          const next = currentIds.filter((_, i) => i !== idx);
          void onSaveRoute(route.task, next);
        };

        const add = (modelId: string) => {
          if (!modelId) return;
          void onSaveRoute(route.task, [...currentIds, modelId]);
        };

        return (
          <div key={route.task} className="rounded-card border border-line bg-surface p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-semibold text-ink">{route.label}</h2>
                  <code className="rounded bg-surface-sunk px-1.5 py-0.5 font-mono text-xs text-ink-muted">{route.task}</code>
                </div>
                <p className="mt-0.5 text-sm text-ink-muted">{route.description}</p>
              </div>
              {available.length > 0 && (
                <select
                  aria-label={`Add fallback model to ${route.task}`}
                  disabled={busy}
                  value=""
                  onChange={(e) => add(e.target.value)}
                  className="field-input h-9 w-auto min-w-[200px] text-sm"
                >
                  <option value="">+ Add model to chain…</option>
                  {available.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.providerName} / {m.model}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {route.steps.length === 0 ? (
              <p className="mt-4 rounded-lg border border-dashed border-line px-4 py-3 text-sm text-ink-faint">
                No models assigned. Add at least one model to enable this task.
              </p>
            ) : (
              <ol className="mt-4 flex flex-col gap-2">
                {route.steps.map((step, i) => {
                  const usable = step.enabled && step.providerEnabled && step.keyConfigured;
                  return (
                    <li
                      key={step.modelId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-paper/60 px-3.5 py-2.5"
                    >
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="rounded bg-surface px-2 py-0.5 text-xs font-medium text-ink-muted">
                          {i === 0 ? "Primary" : `Fallback ${i}`}
                        </span>
                        <span className="font-mono text-sm text-ink">
                          {step.providerName}/{step.model}
                        </span>
                        {step.label && <span className="text-xs text-ink-muted">({step.label})</span>}
                        {!usable && (
                          <span className="rounded-full bg-attention-soft px-2 py-0.5 text-xs font-medium text-attention">
                            {!step.providerEnabled
                              ? "Provider disabled"
                              : !step.enabled
                                ? "Model disabled"
                                : "Key missing"}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={busy || i === 0}
                          onClick={() => move(i, -1)}
                          className="btn btn-secondary h-7 px-2 text-xs"
                          aria-label={`Move ${step.model} up`}
                        >
                          Up
                        </button>
                        <button
                          type="button"
                          disabled={busy || i === route.steps.length - 1}
                          onClick={() => move(i, 1)}
                          className="btn btn-secondary h-7 px-2 text-xs"
                          aria-label={`Move ${step.model} down`}
                        >
                          Down
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => remove(i)}
                          className="btn btn-secondary h-7 px-2 text-xs text-danger"
                          aria-label={`Remove ${step.model} from ${route.task}`}
                        >
                          Remove
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        );
      })}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Providers & Models tab
// ---------------------------------------------------------------------------

function ProvidersSection({
  providers,
  busyKey,
  testResults,
  setBusyKey,
  onChanged,
  onError,
  onTestModel,
}: {
  providers: AdminProviderView[];
  busyKey: string | null;
  testResults: Record<string, TestResult>;
  setBusyKey: (k: string | null) => void;
  onChanged: (msg: string) => Promise<void>;
  onError: (err: unknown) => void;
  onTestModel: (modelId: string) => Promise<void>;
}) {
  const [showAddProvider, setShowAddProvider] = useState(false);
  const [newProv, setNewProv] = useState({ name: "", type: "openai-compatible", baseUrl: "", apiKey: "", apiKeyEnvVar: "" });
  const [editingProviderId, setEditingProviderId] = useState<string | null>(null);
  const [editProv, setEditProv] = useState({ baseUrl: "", apiKey: "", apiKeyEnvVar: "" });
  const [addingModelFor, setAddingModelFor] = useState<string | null>(null);
  const [newModel, setNewModel] = useState({
    model: "",
    label: "",
    inputPricePerMtok: "0",
    outputPricePerMtok: "0",
    supportsStructuredOutput: true,
  });

  async function createProvider(e: React.FormEvent) {
    e.preventDefault();
    setBusyKey("create-provider");
    try {
      await apiFetch("/api/admin/providers", {
        method: "POST",
        json: {
          name: newProv.name.trim(),
          type: newProv.type,
          baseUrl: newProv.baseUrl.trim() || undefined,
          apiKey: newProv.apiKey.trim() || undefined,
          apiKeyEnvVar: newProv.apiKeyEnvVar.trim() || undefined,
        },
      });
      setNewProv({ name: "", type: "openai-compatible", baseUrl: "", apiKey: "", apiKeyEnvVar: "" });
      setShowAddProvider(false);
      await onChanged("Provider added.");
    } catch (error) {
      onError(error);
    } finally {
      setBusyKey(null);
    }
  }

  async function saveProvider(provider: AdminProviderView, e: React.FormEvent) {
    e.preventDefault();
    setBusyKey(`prov:${provider.id}`);
    try {
      await apiFetch(`/api/admin/providers/${provider.id}`, {
        method: "PATCH",
        json: {
          baseUrl: editProv.baseUrl.trim(),
          apiKeyEnvVar: editProv.apiKeyEnvVar.trim(),
          ...(editProv.apiKey.trim() ? { apiKey: editProv.apiKey.trim() } : {}),
        },
      });
      setEditingProviderId(null);
      await onChanged(`Updated provider "${provider.name}".`);
    } catch (error) {
      onError(error);
    } finally {
      setBusyKey(null);
    }
  }

  async function toggleProvider(provider: AdminProviderView) {
    setBusyKey(`prov:${provider.id}`);
    try {
      await apiFetch(`/api/admin/providers/${provider.id}`, {
        method: "PATCH",
        json: { enabled: !provider.enabled },
      });
      await onChanged(`${provider.enabled ? "Disabled" : "Enabled"} provider "${provider.name}".`);
    } catch (error) {
      onError(error);
    } finally {
      setBusyKey(null);
    }
  }

  async function clearProviderKey(provider: AdminProviderView) {
    setBusyKey(`prov:${provider.id}`);
    try {
      await apiFetch(`/api/admin/providers/${provider.id}`, {
        method: "PATCH",
        json: { clearApiKey: true },
      });
      await onChanged(`Cleared stored API key for "${provider.name}".`);
    } catch (error) {
      onError(error);
    } finally {
      setBusyKey(null);
    }
  }

  async function addModel(providerId: string, e: React.FormEvent) {
    e.preventDefault();
    setBusyKey(`add-model:${providerId}`);
    try {
      await apiFetch("/api/admin/models", {
        method: "POST",
        json: {
          providerId,
          model: newModel.model.trim(),
          label: newModel.label.trim() || undefined,
          inputPricePerMtok: Number(newModel.inputPricePerMtok) || 0,
          outputPricePerMtok: Number(newModel.outputPricePerMtok) || 0,
          supportsStructuredOutput: newModel.supportsStructuredOutput,
        },
      });
      setAddingModelFor(null);
      setNewModel({ model: "", label: "", inputPricePerMtok: "0", outputPricePerMtok: "0", supportsStructuredOutput: true });
      await onChanged("Model added.");
    } catch (error) {
      onError(error);
    } finally {
      setBusyKey(null);
    }
  }

  async function toggleModel(model: AdminModelView) {
    setBusyKey(`model:${model.id}`);
    try {
      await apiFetch(`/api/admin/models/${model.id}`, {
        method: "PATCH",
        json: { enabled: !model.enabled },
      });
      await onChanged(`${model.enabled ? "Disabled" : "Enabled"} ${model.model}.`);
    } catch (error) {
      onError(error);
    } finally {
      setBusyKey(null);
    }
  }

  async function resetBreaker(model: AdminModelView) {
    setBusyKey(`model:${model.id}`);
    try {
      await apiFetch(`/api/admin/models/${model.id}`, {
        method: "PATCH",
        json: { resetBreaker: true },
      });
      await onChanged(`Reset circuit breaker for ${model.model}.`);
    } catch (error) {
      onError(error);
    } finally {
      setBusyKey(null);
    }
  }

  async function deleteModel(model: AdminModelView) {
    setBusyKey(`model:${model.id}`);
    try {
      await apiFetch(`/api/admin/models/${model.id}`, { method: "DELETE" });
      await onChanged(`Deleted ${model.model}.`);
    } catch (error) {
      onError(error);
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <section className="mt-6 flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-ink-muted">
          Keys entered here are AES-256-GCM encrypted at rest and never sent back to the browser.
        </p>
        <button
          type="button"
          className="btn btn-primary h-9 px-3.5 text-sm"
          onClick={() => setShowAddProvider((v) => !v)}
        >
          {showAddProvider ? "Cancel" : "Add provider"}
        </button>
      </div>

      {showAddProvider && (
        <form onSubmit={createProvider} className="grid gap-3 rounded-card border border-line bg-surface p-5 sm:grid-cols-2">
          <div>
            <label className="field-label" htmlFor="new-prov-name">Provider name (slug)</label>
            <input
              id="new-prov-name"
              required
              placeholder="e.g. openrouter or litellm"
              value={newProv.name}
              onChange={(e) => setNewProv((p) => ({ ...p, name: e.target.value }))}
              className="field-input h-9 text-sm"
            />
          </div>
          <div>
            <label className="field-label" htmlFor="new-prov-type">Type</label>
            <select
              id="new-prov-type"
              value={newProv.type}
              onChange={(e) => setNewProv((p) => ({ ...p, type: e.target.value }))}
              className="field-input h-9 text-sm"
            >
              {PROVIDER_TYPE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="new-prov-url">Base URL (optional for standard providers)</label>
            <input
              id="new-prov-url"
              placeholder="http://127.0.0.1:4000/v1"
              value={newProv.baseUrl}
              onChange={(e) => setNewProv((p) => ({ ...p, baseUrl: e.target.value }))}
              className="field-input h-9 text-sm"
            />
          </div>
          <div>
            <label className="field-label" htmlFor="new-prov-env">Fallback env var (optional)</label>
            <input
              id="new-prov-env"
              placeholder="OPENROUTER_API_KEY"
              value={newProv.apiKeyEnvVar}
              onChange={(e) => setNewProv((p) => ({ ...p, apiKeyEnvVar: e.target.value }))}
              className="field-input h-9 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="field-label" htmlFor="new-prov-key">API key (stored AES-encrypted, optional)</label>
            <input
              id="new-prov-key"
              type="password"
              autoComplete="off"
              placeholder="sk-..."
              value={newProv.apiKey}
              onChange={(e) => setNewProv((p) => ({ ...p, apiKey: e.target.value }))}
              className="field-input h-9 text-sm"
            />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2">
            <button type="submit" disabled={busyKey === "create-provider"} className="btn btn-primary h-9 px-4 text-sm">
              Save provider
            </button>
          </div>
        </form>
      )}

      {providers.map((provider) => {
        const isEditing = editingProviderId === provider.id;
        const isAddingModel = addingModelFor === provider.id;
        return (
          <div key={provider.id} className="rounded-card border border-line bg-surface p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold text-ink">{provider.name}</h2>
                  <span className="rounded bg-surface-sunk px-2 py-0.5 font-mono text-xs text-ink-muted">{provider.type}</span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      provider.keyConfigured ? "bg-accent-soft text-accent" : "bg-attention-soft text-attention"
                    }`}
                  >
                    {provider.keySource === "database"
                      ? "Encrypted key stored"
                      : provider.keySource === "env"
                        ? `Env: ${provider.apiKeyEnvVar}`
                        : provider.keyConfigured
                          ? "Local URL (no key)"
                          : `No key (${provider.apiKeyEnvVar ?? "not set"})`}
                  </span>
                  {!provider.enabled && (
                    <span className="rounded-full bg-surface-sunk px-2 py-0.5 text-xs text-ink-faint">Disabled</span>
                  )}
                </div>
                {provider.baseUrl && (
                  <p className="mt-1 font-mono text-xs text-ink-muted">{provider.baseUrl}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="btn btn-secondary h-8 px-3 text-xs"
                  onClick={() => {
                    if (isEditing) {
                      setEditingProviderId(null);
                    } else {
                      setEditingProviderId(provider.id);
                      setEditProv({
                        baseUrl: provider.baseUrl ?? "",
                        apiKey: "",
                        apiKeyEnvVar: provider.apiKeyEnvVar ?? "",
                      });
                    }
                  }}
                >
                  {isEditing ? "Close" : "Configure key"}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary h-8 px-3 text-xs"
                  onClick={() => setAddingModelFor(isAddingModel ? null : provider.id)}
                >
                  {isAddingModel ? "Cancel" : "+ Model"}
                </button>
                <button
                  type="button"
                  disabled={busyKey === `prov:${provider.id}`}
                  className="btn btn-secondary h-8 px-3 text-xs"
                  onClick={() => void toggleProvider(provider)}
                >
                  {provider.enabled ? "Disable" : "Enable"}
                </button>
              </div>
            </div>

            {isEditing && (
              <form
                onSubmit={(e) => void saveProvider(provider, e)}
                className="mt-4 grid gap-3 rounded-lg border border-line bg-paper/70 p-4 sm:grid-cols-2"
              >
                <div>
                  <label className="field-label" htmlFor={`key-${provider.id}`}>
                    New API key {provider.hasStoredKey ? "(replaces stored key)" : "(stored encrypted)"}
                  </label>
                  <input
                    id={`key-${provider.id}`}
                    type="password"
                    autoComplete="off"
                    placeholder="Leave blank to keep current"
                    value={editProv.apiKey}
                    onChange={(e) => setEditProv((p) => ({ ...p, apiKey: e.target.value }))}
                    className="field-input h-9 text-sm"
                  />
                </div>
                <div>
                  <label className="field-label" htmlFor={`env-${provider.id}`}>Env var name</label>
                  <input
                    id={`env-${provider.id}`}
                    placeholder="e.g. GROQ_API_KEY"
                    value={editProv.apiKeyEnvVar}
                    onChange={(e) => setEditProv((p) => ({ ...p, apiKeyEnvVar: e.target.value }))}
                    className="field-input h-9 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="field-label" htmlFor={`url-${provider.id}`}>Base URL</label>
                  <input
                    id={`url-${provider.id}`}
                    placeholder="Leave blank for provider default"
                    value={editProv.baseUrl}
                    onChange={(e) => setEditProv((p) => ({ ...p, baseUrl: e.target.value }))}
                    className="field-input h-9 text-sm"
                  />
                </div>
                <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2">
                  {provider.hasStoredKey ? (
                    <button
                      type="button"
                      className="btn btn-secondary h-8 px-3 text-xs text-danger"
                      onClick={() => void clearProviderKey(provider)}
                    >
                      Clear stored key
                    </button>
                  ) : (
                    <span />
                  )}
                  <button type="submit" disabled={busyKey === `prov:${provider.id}`} className="btn btn-primary h-8 px-4 text-xs">
                    Save changes
                  </button>
                </div>
              </form>
            )}

            {isAddingModel && (
              <form
                onSubmit={(e) => void addModel(provider.id, e)}
                className="mt-4 grid gap-3 rounded-lg border border-line bg-paper/70 p-4 sm:grid-cols-2"
              >
                <div>
                  <label className="field-label" htmlFor={`m-id-${provider.id}`}>Model ID</label>
                  <input
                    id={`m-id-${provider.id}`}
                    required
                    placeholder="e.g. llama-3.3-70b-versatile"
                    value={newModel.model}
                    onChange={(e) => setNewModel((m) => ({ ...m, model: e.target.value }))}
                    className="field-input h-9 text-sm"
                  />
                </div>
                <div>
                  <label className="field-label" htmlFor={`m-lbl-${provider.id}`}>Display label</label>
                  <input
                    id={`m-lbl-${provider.id}`}
                    placeholder="Optional friendly name"
                    value={newModel.label}
                    onChange={(e) => setNewModel((m) => ({ ...m, label: e.target.value }))}
                    className="field-input h-9 text-sm"
                  />
                </div>
                <div>
                  <label className="field-label" htmlFor={`m-in-${provider.id}`}>Input $/1M tokens</label>
                  <input
                    id={`m-in-${provider.id}`}
                    type="number"
                    step="0.001"
                    min="0"
                    value={newModel.inputPricePerMtok}
                    onChange={(e) => setNewModel((m) => ({ ...m, inputPricePerMtok: e.target.value }))}
                    className="field-input h-9 text-sm"
                  />
                </div>
                <div>
                  <label className="field-label" htmlFor={`m-out-${provider.id}`}>Output $/1M tokens</label>
                  <input
                    id={`m-out-${provider.id}`}
                    type="number"
                    step="0.001"
                    min="0"
                    value={newModel.outputPricePerMtok}
                    onChange={(e) => setNewModel((m) => ({ ...m, outputPricePerMtok: e.target.value }))}
                    className="field-input h-9 text-sm"
                  />
                </div>
                <label className="flex items-center gap-2 text-sm text-ink sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={newModel.supportsStructuredOutput}
                    onChange={(e) => setNewModel((m) => ({ ...m, supportsStructuredOutput: e.target.checked }))}
                  />
                  Supports native JSON schema / structured output
                </label>
                <div className="sm:col-span-2 flex justify-end">
                  <button type="submit" disabled={busyKey === `add-model:${provider.id}`} className="btn btn-primary h-8 px-4 text-xs">
                    Add model
                  </button>
                </div>
              </form>
            )}

            <div className="mt-4 divide-y divide-line border-t border-line">
              {provider.models.length === 0 ? (
                <p className="py-3 text-xs text-ink-faint">No models registered under this provider yet.</p>
              ) : (
                provider.models.map((m) => {
                  const test = testResults[m.id];
                  return (
                    <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-medium text-ink">{m.model}</span>
                          {m.label && <span className="text-xs text-ink-muted">{m.label}</span>}
                          <span className="text-xs text-ink-faint">
                            ${m.inputPricePerMtok.toFixed(3)} / ${m.outputPricePerMtok.toFixed(3)} per 1M
                          </span>
                          {!m.supportsStructuredOutput && (
                            <span className="rounded bg-surface-sunk px-1.5 py-0.5 text-[11px] text-ink-muted">prompt-JSON</span>
                          )}
                          {m.breaker.status !== "closed" && (
                            <span className="rounded-full bg-danger-soft px-2 py-0.5 text-xs font-medium text-danger">
                              Circuit {m.breaker.status} ({m.breaker.failures} fails)
                            </span>
                          )}
                          {!m.enabled && (
                            <span className="rounded bg-surface-sunk px-1.5 py-0.5 text-xs text-ink-faint">Disabled</span>
                          )}
                        </div>
                        {test && (
                          <p className={`mt-1 text-xs ${test.ok ? "text-accent" : "text-danger"}`}>
                            {test.ok
                              ? `Ping OK in ${test.latencyMs}ms`
                              : `Ping failed (${test.errorCode ?? "error"}): ${test.errorMessage ?? "unknown"}`}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyKey === `test:${m.id}`}
                          onClick={() => void onTestModel(m.id)}
                          className="btn btn-secondary h-7 px-2.5 text-xs"
                        >
                          {busyKey === `test:${m.id}` ? "Testing…" : "Test model"}
                        </button>
                        {m.breaker.status !== "closed" && (
                          <button
                            type="button"
                            disabled={busyKey === `model:${m.id}`}
                            onClick={() => void resetBreaker(m)}
                            className="btn btn-secondary h-7 px-2.5 text-xs"
                          >
                            Reset circuit
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyKey === `model:${m.id}`}
                          onClick={() => void toggleModel(m)}
                          className="btn btn-secondary h-7 px-2.5 text-xs"
                        >
                          {m.enabled ? "Disable" : "Enable"}
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === `model:${m.id}`}
                          onClick={() => void deleteModel(m)}
                          className="btn btn-secondary h-7 px-2.5 text-xs text-danger"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        );
      })}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Usage tab
// ---------------------------------------------------------------------------

function UsageSection({ usage }: { usage: AdminUsageSummary }) {
  const rate = usage.totals.calls ? Math.round((usage.totals.succeeded / usage.totals.calls) * 100) : 100;

  return (
    <section className="mt-6 flex flex-col gap-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label={`Calls (${usage.windowDays}d)`} value={String(usage.totals.calls)} sub={`${usage.totals.succeeded} ok · ${usage.totals.failed} failed`} />
        <StatCard label="Success rate" value={`${rate}%`} sub={`Avg latency ${usage.totals.avgLatencyMs} ms`} />
        <StatCard label="Total spend" value={`$${usage.totals.costUsd.toFixed(4)}`} sub="USD estimated from catalogue prices" />
        <StatCard
          label="Tokens"
          value={`${(usage.totals.inputTokens + usage.totals.outputTokens).toLocaleString()}`}
          sub={`${usage.totals.inputTokens.toLocaleString()} in · ${usage.totals.outputTokens.toLocaleString()} out`}
        />
      </div>

      <div className="rounded-card border border-line bg-surface p-5">
        <h2 className="text-base font-semibold text-ink">By model</h2>
        {usage.byModel.length === 0 ? (
          <p className="mt-3 text-sm text-ink-faint">No AI calls logged in the last {usage.windowDays} days yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-xs text-ink-muted">
                <tr>
                  <th className="py-2 pr-4 font-medium">Model</th>
                  <th className="py-2 pr-4 font-medium">Calls</th>
                  <th className="py-2 pr-4 font-medium">Success</th>
                  <th className="py-2 pr-4 font-medium">Avg latency</th>
                  <th className="py-2 pr-4 font-medium">Tokens</th>
                  <th className="py-2 font-medium">Cost (USD)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {usage.byModel.map((m) => (
                  <tr key={`${m.provider}/${m.model}`}>
                    <td className="py-2 pr-4 font-mono text-xs">{m.provider}/{m.model}</td>
                    <td className="py-2 pr-4">{m.calls}</td>
                    <td className="py-2 pr-4">{Math.round((m.succeeded / m.calls) * 100)}%</td>
                    <td className="py-2 pr-4">{m.avgLatencyMs} ms</td>
                    <td className="py-2 pr-4 text-xs text-ink-muted">
                      {m.inputTokens.toLocaleString()} / {m.outputTokens.toLocaleString()}
                    </td>
                    <td className="py-2 font-mono text-xs">${m.costUsd.toFixed(5)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="rounded-card border border-line bg-surface p-5">
        <h2 className="text-base font-semibold text-ink">Recent calls</h2>
        {usage.recent.length === 0 ? (
          <p className="mt-3 text-sm text-ink-faint">No call logs yet. Use &ldquo;Test model&rdquo; on the Providers tab to generate one.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line text-ink-muted">
                <tr>
                  <th className="py-2 pr-3 font-medium">Time</th>
                  <th className="py-2 pr-3 font-medium">Task</th>
                  <th className="py-2 pr-3 font-medium">Model</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 pr-3 font-medium">Latency</th>
                  <th className="py-2 pr-3 font-medium">Cost</th>
                  <th className="py-2 font-medium">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {usage.recent.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 pr-3 whitespace-nowrap text-ink-muted">{new Date(r.createdAt).toLocaleString()}</td>
                    <td className="py-2 pr-3 font-mono">{r.task}</td>
                    <td className="py-2 pr-3 font-mono">{r.provider ? `${r.provider}/${r.model}` : r.model}</td>
                    <td className="py-2 pr-3">
                      <span className={`rounded-full px-2 py-0.5 font-medium ${r.ok ? "bg-accent-soft text-accent" : "bg-danger-soft text-danger"}`}>
                        {r.ok ? (r.attempt !== null && r.attempt > 0 ? `ok (fallback ${r.attempt})` : "ok") : r.errorCode ?? "fail"}
                      </span>
                    </td>
                    <td className="py-2 pr-3">{r.latencyMs} ms</td>
                    <td className="py-2 pr-3 font-mono">${r.costUsd.toFixed(5)}</td>
                    <td className="py-2 max-w-[260px] truncate text-ink-muted" title={r.errorMessage ?? undefined}>
                      {r.errorMessage ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

function StatCard({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-card border border-line bg-surface p-4">
      <p className="text-xs font-medium text-ink-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight text-ink">{value}</p>
      <p className="mt-1 text-xs text-ink-faint">{sub}</p>
    </div>
  );
}
