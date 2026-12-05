/**
 * バックグラウンドワーカー（BullMQ）。
 *   npm run worker
 * REDIS_URL が必要です。ジョブの実行とスケジューラー（自動化の定期実行）を担当します。
 */
import "dotenv/config";
import { Worker } from "bullmq";
import { QUEUE_NAME, getJobDriver } from "@/server/jobs/driver";
import { runJob } from "@/server/jobs/queue";
import { ensureAutomationSettings, startScheduler, stopScheduler } from "@/server/jobs/scheduler";
import { disconnectPrisma } from "@/lib/db";

async function main() {
  if (!process.env.REDIS_URL) {
    console.error("[worker] REDIS_URL が設定されていません。Redis 未使用時は Web プロセス内でジョブが実行されます（INLINE_SCHEDULER=true）。");
    process.exit(1);
  }
  await ensureAutomationSettings();
  const concurrency = Number(process.env.WORKER_CONCURRENCY ?? 2);
  const worker = new Worker(
    QUEUE_NAME,
    async (job) => {
      const res = await runJob(job.data.jobId as string);
      if (res && res.retryDelayMs !== undefined) await getJobDriver().dispatch(job.data.jobId, { delayMs: res.retryDelayMs });
    },
    { connection: { url: process.env.REDIS_URL } as never, concurrency },
  );
  worker.on("failed", (job, err) => console.error(`[worker] job ${job?.id} failed:`, err.message));
  startScheduler();
  console.log(`[worker] 起動しました（キュー: ${QUEUE_NAME}、同時実行数: ${concurrency}）`);

  const shutdown = async () => {
    console.log("[worker] 停止しています...");
    stopScheduler();
    await worker.close();
    await disconnectPrisma();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("[worker] 起動に失敗しました:", err);
  process.exit(1);
});
