import { assertBodySize, badRequest, handle, json, parseBody } from "@/lib/api/http";
import { requireUser } from "@/lib/auth-server";
import { normalizeParsedResume } from "@/lib/ai/normalize";
import { runAiTask } from "@/lib/ai/router";
import { AI_TASKS, isAiTaskName, type AiTaskName } from "@/lib/ai/tasks";
import { getUserDailyAiUsage } from "@/lib/ai/usage";
import { assertRateLimit } from "@/lib/rate-limit";

const MAX_AI_BODY_BYTES = 200_000;

async function executeTask<K extends AiTaskName>(task: K, request: Request, userId: string) {
  const spec = AI_TASKS[task];
  const input = await parseBody(request, spec.inputSchema);
  const result = await runAiTask(task, input, { userId });
  const usage = await getUserDailyAiUsage(userId);

  if (task === "parse_resume") {
    const normalized = normalizeParsedResume(result.output as Parameters<typeof normalizeParsedResume>[0]);
    return json({ output: result.output, normalized, meta: result.meta, usage });
  }
  return json({ output: result.output, meta: result.meta, usage });
}

export const POST = handle(async (request, { params }) => {
  const user = await requireUser();
  assertRateLimit(`ai:${user.id}`, 10, 60_000, "Slow down — you can run up to 10 AI actions per minute.");
  const { task } = await params;
  if (!isAiTaskName(task)) {
    throw badRequest(`Unknown AI task "${task}".`);
  }

  assertBodySize(request, MAX_AI_BODY_BYTES);
  return executeTask(task, request, user.id);
});
