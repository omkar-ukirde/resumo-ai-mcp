import { assertBodySize, handle, json, parseBody } from "@/lib/api/http";
import { requireAdmin } from "@/lib/auth-server";
import { deleteProviderAdmin, updateProviderAdmin, updateProviderSchema } from "@/lib/ai/admin-service";

export const PATCH = handle(async (request, { params }) => {
  await requireAdmin();
  const { id } = await params;
  assertBodySize(request, 16_000);
  const input = await parseBody(request, updateProviderSchema);
  return json({ provider: await updateProviderAdmin(id, input) });
});

export const DELETE = handle(async (_request, { params }) => {
  await requireAdmin();
  const { id } = await params;
  await deleteProviderAdmin(id);
  return json({ ok: true });
});
