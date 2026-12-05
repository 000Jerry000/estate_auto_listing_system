import { apiRoute } from "@/lib/api";
import { enqueueJob } from "@/server/jobs";

export const POST = apiRoute({ role: "OPERATOR", rateLimit: { limit: 10, windowMs: 60_000 } }, async ({ user }) => {
  const job = await enqueueJob("RETRY_ERRORS", { userId: user.id, dedupeActive: true });
  return { jobId: job.id, message: "再試行可能なエラーの一括再試行を開始しました。" };
});
