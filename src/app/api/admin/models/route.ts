import { assertBodySize, handle, json, parseBody } from "@/lib/api/http";
import { requireAdmin } from "@/lib/auth-server";
import { createModelAdmin, createModelSchema } from "@/lib/ai/admin-service";

export const POST = handle(async (request) => {
  await requireAdmin();
  assertBodySize(request, 16_000);
  const input = await parseBody(request, createModelSchema);
  return json({ model: await createModelAdmin(input) }, { status: 201 });
});
