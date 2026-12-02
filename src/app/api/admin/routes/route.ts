import { assertBodySize, handle, json, parseBody } from "@/lib/api/http";
import { requireAdmin } from "@/lib/auth-server";
import { listRoutesAdmin, updateRouteAdmin, updateRouteSchema } from "@/lib/ai/admin-service";

export const GET = handle(async () => {
  await requireAdmin();
  return json({ routes: await listRoutesAdmin() });
});

export const PUT = handle(async (request) => {
  await requireAdmin();
  assertBodySize(request, 16_000);
  const input = await parseBody(request, updateRouteSchema);
  return json({ routes: await updateRouteAdmin(input) });
});
