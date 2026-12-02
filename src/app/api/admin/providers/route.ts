import { assertBodySize, handle, json, parseBody } from "@/lib/api/http";
import { requireAdmin } from "@/lib/auth-server";
import { createProviderAdmin, createProviderSchema, listProvidersAdmin } from "@/lib/ai/admin-service";

export const GET = handle(async () => {
  await requireAdmin();
  return json({ providers: await listProvidersAdmin() });
});

export const POST = handle(async (request) => {
  await requireAdmin();
  assertBodySize(request, 16_000);
  const input = await parseBody(request, createProviderSchema);
  return json({ provider: await createProviderAdmin(input) }, { status: 201 });
});
