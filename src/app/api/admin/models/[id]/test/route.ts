import { handle, json } from "@/lib/api/http";
import { requireAdmin } from "@/lib/auth-server";
import { testModelById } from "@/lib/ai/router";

export const POST = handle(async (_request, { params }) => {
  const admin = await requireAdmin();
  const { id } = await params;
  const result = await testModelById(id, admin.id);
  return json({ result });
});
