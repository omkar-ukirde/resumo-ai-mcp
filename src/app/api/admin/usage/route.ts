import { handle, json } from "@/lib/api/http";
import { requireAdmin } from "@/lib/auth-server";
import { getAdminUsageSummary } from "@/lib/ai/usage";

export const GET = handle(async (request) => {
  await requireAdmin();
  const url = new URL(request.url);
  const rawDays = Number(url.searchParams.get("days") ?? "30");
  const days = Number.isFinite(rawDays) && rawDays >= 1 && rawDays <= 365 ? Math.floor(rawDays) : 30;
  return json({ usage: await getAdminUsageSummary(days) });
});
