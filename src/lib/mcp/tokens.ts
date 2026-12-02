import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/db";
import { ApiError, notFound, unauthorized } from "@/lib/api/http";

export const MCP_TOKEN_PREFIX = "rsm_";
const MAX_ACTIVE_TOKENS = 10;

export function hashMcpToken(raw: string): string {
  return createHash("sha256").update(raw.trim()).digest("hex");
}

export function generateRawMcpToken(): { raw: string; prefix: string; tokenHash: string } {
  const raw = `${MCP_TOKEN_PREFIX}${randomBytes(24).toString("base64url")}`;
  return {
    raw,
    prefix: raw.slice(0, 12),
    tokenHash: hashMcpToken(raw),
  };
}

export type McpTokenView = {
  id: string;
  name: string;
  prefix: string;
  lastUsedAt: string | null;
  createdAt: string;
};

export async function listUserMcpTokens(userId: string): Promise<McpTokenView[]> {
  const rows = await prisma.mcpToken.findMany({
    where: { userId, revokedAt: null },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, prefix: true, lastUsedAt: true, createdAt: true },
  });
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    prefix: r.prefix,
    lastUsedAt: r.lastUsedAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function createUserMcpToken(
  userId: string,
  name: string,
): Promise<{ token: McpTokenView; rawToken: string }> {
  const activeCount = await prisma.mcpToken.count({ where: { userId, revokedAt: null } });
  if (activeCount >= MAX_ACTIVE_TOKENS) {
    throw new ApiError(400, `You can keep up to ${MAX_ACTIVE_TOKENS} active MCP tokens. Revoke one to create another.`, "token_limit");
  }

  const { raw, prefix, tokenHash } = generateRawMcpToken();
  const row = await prisma.mcpToken.create({
    data: {
      userId,
      name: name.trim().slice(0, 80) || "MCP client",
      prefix,
      tokenHash,
    },
    select: { id: true, name: true, prefix: true, lastUsedAt: true, createdAt: true },
  });

  return {
    token: {
      id: row.id,
      name: row.name,
      prefix: row.prefix,
      lastUsedAt: null,
      createdAt: row.createdAt.toISOString(),
    },
    rawToken: raw,
  };
}

export async function revokeUserMcpToken(userId: string, tokenId: string): Promise<void> {
  const updated = await prisma.mcpToken.updateMany({
    where: { id: tokenId, userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (updated.count !== 1) throw notFound("MCP token not found.");
}

export function extractBearerToken(request: Request): string | null {
  const auth = request.headers.get("authorization");
  if (auth) {
    const m = /^Bearer\s+(.+)$/i.exec(auth.trim());
    if (m?.[1]) return m[1].trim();
  }
  const apiKey = request.headers.get("x-api-key");
  if (apiKey?.trim()) return apiKey.trim();
  return null;
}

/** Authenticates an incoming MCP HTTP request via Personal Access Token and returns the owning userId. */
export async function authenticateMcpRequest(request: Request): Promise<{ userId: string; tokenId: string }> {
  const raw = extractBearerToken(request);
  if (!raw || !raw.startsWith(MCP_TOKEN_PREFIX)) {
    throw unauthorized("Missing or invalid MCP token. Generate one at /settings and pass Authorization: Bearer rsm_...");
  }

  const tokenHash = hashMcpToken(raw);
  const row = await prisma.mcpToken.findUnique({
    where: { tokenHash },
    select: { id: true, userId: true, revokedAt: true, user: { select: { deletedAt: true } } },
  });

  if (!row || row.revokedAt || row.user.deletedAt) {
    throw unauthorized("Invalid or revoked MCP token.");
  }

  // Update lastUsedAt without blocking the MCP tool response.
  void prisma.mcpToken
    .update({ where: { id: row.id }, data: { lastUsedAt: new Date() } })
    .catch(() => {});

  return { userId: row.userId, tokenId: row.id };
}
