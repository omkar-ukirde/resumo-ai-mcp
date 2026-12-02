import { createInterface } from "node:readline";

/**
 * Lightweight stdio-to-Streamable-HTTP bridge for MCP clients that only speak stdio.
 *
 * Usage:
 *   RESUMO_URL="http://localhost:3000" RESUMO_MCP_TOKEN="rsm_..." npm run mcp
 */

const baseUrl = (process.env.RESUMO_URL ?? "http://localhost:3000").replace(/\/$/, "");
const token = (process.env.RESUMO_MCP_TOKEN ?? "").trim();

if (!token) {
  process.stderr.write("Missing RESUMO_MCP_TOKEN. Create one in Resumo -> Usage & account -> Connect your AI (MCP).\n");
  process.exitCode = 1;
} else {
  const endpoint = `${baseUrl}/api/mcp`;
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });

  rl.on("line", (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    void forward(endpoint, token, trimmed);
  });
}

async function forward(endpoint: string, bearer: string, payload: string) {
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        Authorization: `Bearer ${bearer}`,
      },
      body: payload,
    });
    const text = await res.text();
    if (text.trim()) {
      process.stdout.write(`${text.trim()}\n`);
    }
  } catch (error) {
    let id: unknown = null;
    try {
      id = (JSON.parse(payload) as { id?: unknown }).id ?? null;
    } catch {
      // ignore
    }
    if (id !== null) {
      process.stdout.write(
        `${JSON.stringify({
          jsonrpc: "2.0",
          id,
          error: { code: -32000, message: error instanceof Error ? error.message : "MCP bridge request failed" },
        })}\n`,
      );
    }
  }
}
