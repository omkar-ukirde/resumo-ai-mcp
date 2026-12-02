import { z } from "zod";
import { assertBodySize, handle, json, parseBody } from "@/lib/api/http";
import { requireUser } from "@/lib/auth-server";
import { createUserMcpToken, listUserMcpTokens } from "@/lib/mcp/tokens";

const createTokenSchema = z
  .object({
    name: z.string().trim().min(1, "Give this token a label.").max(80).default("MCP client"),
  })
  .strict();

export const GET = handle(async () => {
  const user = await requireUser();
  return json({ tokens: await listUserMcpTokens(user.id) });
});

export const POST = handle(async (request) => {
  const user = await requireUser();
  assertBodySize(request, 4_000);
  const input = await parseBody(request, createTokenSchema);
  const created = await createUserMcpToken(user.id, input.name);
  return json(created, { status: 201 });
});
