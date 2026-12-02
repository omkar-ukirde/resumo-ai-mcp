"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Check, Copy, KeyRound, Plug, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api/client";
import type { McpTokenView } from "@/lib/mcp/tokens";

type ClientSnippet = "claude" | "cursor" | "http";

export function McpConnectCard({
  initialTokens,
  compact = false,
}: {
  initialTokens?: McpTokenView[];
  compact?: boolean;
}) {
  const [tokens, setTokens] = useState<McpTokenView[]>(initialTokens ?? []);
  const [loaded, setLoaded] = useState(initialTokens !== undefined);
  const [label, setLabel] = useState("Claude / Cursor");
  const [creating, setCreating] = useState(false);
  const [freshToken, setFreshToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<ClientSnippet>("claude");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const origin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "http://localhost:3000",
  );

  useEffect(() => {
    if (loaded) return;
    let active = true;
    void apiFetch<{ tokens: McpTokenView[] }>("/api/mcp/tokens")
      .then((res) => {
        if (active) {
          setTokens(res.tokens);
          setLoaded(true);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load MCP tokens.");
      });
    return () => {
      active = false;
    };
  }, [loaded]);

  async function createToken(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      const res = await apiFetch<{ token: McpTokenView; rawToken: string }>("/api/mcp/tokens", {
        method: "POST",
        json: { name: label.trim() || "MCP client" },
      });
      setTokens((prev) => [res.token, ...prev]);
      setFreshToken(res.rawToken);
      setLabel("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create MCP token.");
    } finally {
      setCreating(false);
    }
  }

  async function revoke(id: string) {
    setError(null);
    try {
      await apiFetch(`/api/mcp/tokens/${id}`, { method: "DELETE" });
      setTokens((prev) => prev.filter((t) => t.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not revoke token.");
    }
  }

  async function copy(key: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  }

  const endpoint = `${origin}/api/mcp`;
  const tokenPlaceholder = freshToken ?? "rsm_YOUR_TOKEN_HERE";

  const snippets: Record<ClientSnippet, string> = {
    claude: JSON.stringify(
      {
        mcpServers: {
          resumo: {
            type: "http",
            url: endpoint,
            headers: { Authorization: `Bearer ${tokenPlaceholder}` },
          },
        },
      },
      null,
      2,
    ),
    cursor: JSON.stringify(
      {
        mcpServers: {
          resumo: {
            url: endpoint,
            headers: { Authorization: `Bearer ${tokenPlaceholder}` },
          },
        },
      },
      null,
      2,
    ),
    http: `Endpoint: ${endpoint}\nTransport: Streamable HTTP (POST)\nHeader:   Authorization: Bearer ${tokenPlaceholder}`,
  };

  return (
    <div className={compact ? "space-y-4" : "rounded-card border border-line bg-surface p-5 space-y-4"}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Plug size={16} className="text-accent" />
            <h2 className="text-base font-semibold text-ink">Connect your own AI (MCP)</h2>
            <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent">
              Free Read + Write
            </span>
          </div>
          <p className="mt-1 text-xs text-ink-muted">
            Bring your own AI (Claude, Cursor, ZCode, ChatGPT, Windsurf, or any MCP client) to read, edit, tailor, and
            ATS-check your resumes directly — no paid AI tier required.
          </p>
        </div>
      </div>

      <form onSubmit={createToken} className="flex flex-wrap items-center gap-2">
        <input
          aria-label="MCP token label"
          placeholder="Token name (e.g. Claude Desktop, Cursor)"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          className="field-input h-9 flex-1 min-w-[180px] text-xs"
        />
        <button type="submit" disabled={creating} className="btn btn-primary h-9 px-3.5 text-xs">
          <KeyRound size={13} />
          {creating ? "Generating…" : "Generate MCP token"}
        </button>
      </form>

      {error && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">
          {error}
        </p>
      )}

      {freshToken && (
        <div className="rounded-lg border border-accent/30 bg-accent-soft/50 p-3 text-xs">
          <p className="font-semibold text-accent">Copy your new token now — it will not be shown again:</p>
          <div className="mt-1.5 flex items-center gap-2">
            <code data-testid="mcp-raw-token" className="flex-1 overflow-x-auto rounded bg-surface px-2.5 py-1.5 font-mono text-[11px] text-ink">
              {freshToken}
            </code>
            <button
              type="button"
              className="btn btn-secondary h-8 px-2.5 text-xs"
              onClick={() => void copy("token", freshToken)}
            >
              {copiedKey === "token" ? <Check size={12} className="text-accent" /> : <Copy size={12} />}
              {copiedKey === "token" ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
      )}

      {/* Client config snippets */}
      <div className="rounded-lg border border-line bg-paper/60 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1" role="tablist" aria-label="MCP client config">
            {(
              [
                ["claude", "Claude / ZCode"],
                ["cursor", "Cursor / Windsurf"],
                ["http", "Streamable HTTP"],
              ] as const
            ).map(([id, text]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  tab === id ? "bg-surface text-accent shadow-xs" : "text-ink-muted hover:text-ink"
                }`}
              >
                {text}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="btn btn-secondary h-7 px-2.5 text-[11px]"
            onClick={() => void copy(`snippet:${tab}`, snippets[tab])}
          >
            {copiedKey === `snippet:${tab}` ? <Check size={12} className="text-accent" /> : <Copy size={12} />}
            {copiedKey === `snippet:${tab}` ? "Copied" : "Copy config"}
          </button>
        </div>
        <pre className="mt-2 overflow-x-auto rounded bg-surface p-2.5 font-mono text-[11px] leading-relaxed text-ink">
          {snippets[tab]}
        </pre>
      </div>

      {/* Active tokens */}
      {tokens.length > 0 && (
        <div className="border-t border-line pt-3">
          <p className="text-xs font-semibold text-ink">Active MCP tokens ({tokens.length})</p>
          <ul className="mt-2 divide-y divide-line">
            {tokens.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                <div>
                  <span className="font-medium text-ink">{t.name}</span>
                  <code className="ml-2 rounded bg-surface-sunk px-1.5 py-0.5 font-mono text-[11px] text-ink-muted">
                    {t.prefix}…
                  </code>
                  <span className="ml-2 text-[11px] text-ink-faint">
                    {t.lastUsedAt ? `Used ${new Date(t.lastUsedAt).toLocaleDateString()}` : "Never used"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void revoke(t.id)}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-danger hover:bg-danger-soft"
                >
                  <Trash2 size={12} />
                  Revoke
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
