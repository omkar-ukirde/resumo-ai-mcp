import { handle, json } from "@/lib/api/http";
import { requireUser } from "@/lib/auth-server";
import { revokeUserMcpToken } from "@/lib/mcp/tokens";

export const DELETE = handle(async (_request, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  await revokeUserMcpToken(user.id, id);
  return json({ ok: true });
});
