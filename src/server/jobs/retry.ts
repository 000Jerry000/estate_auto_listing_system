import type { ErrorLog } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { ConflictError, errorMessage } from "@/lib/errors";
import { now } from "@/server/clock";
import { logExecution } from "@/server/logging/logger";

const MAX_RETRY_COUNT = 5;

/**
 * エラーの再試行。retryPayload.action に応じて元の処理を再実行します。
 */
export async function retryError(errorId: string, opts: { userId?: string | null } = {}): Promise<{ ok: boolean; message: string }> {
  const claimed = await prisma.errorLog.updateMany({
    where: { id: errorId, recoverable: true, retryStatus: { in: ["PENDING", "FAILED"] } },
    data: { retryStatus: "RETRYING", lastRetryAt: now(), retryCount: { increment: 1 } },
  });
  if (claimed.count === 0) throw new ConflictError("このエラーは再試行できない状態です。");
  const error = (await prisma.errorLog.findUnique({ where: { id: errorId } })) as ErrorLog;
  try {
    const outcome = await executeRetry(error, opts.userId ?? null);
    await prisma.errorLog.update({
      where: { id: errorId },
      data: outcome.ok ? { retryStatus: "RESOLVED", resolvedAt: now() } : { retryStatus: error.retryCount >= MAX_RETRY_COUNT ? "NOT_RETRYABLE" : "FAILED" },
    });
    await logExecution({ operation: error.operation, status: outcome.ok ? "SUCCESS" : "FAILURE", message: `エラーの再試行：${outcome.message}`, propertyId: error.propertyId });
    return outcome;
  } catch (err) {
    await prisma.errorLog.update({ where: { id: errorId }, data: { retryStatus: error.retryCount >= MAX_RETRY_COUNT ? "NOT_RETRYABLE" : "FAILED" } });
    return { ok: false, message: errorMessage(err) };
  }
}

async function executeRetry(error: ErrorLog, userId: string | null): Promise<{ ok: boolean; message: string }> {
  const payload = (error.retryPayload ?? {}) as Record<string, string>;
  // 循環参照を避けるため遅延 import
  switch (payload.action) {
    case "publish": {
      const { publishListing } = await import("@/server/publishing/service");
      const res = await publishListing(payload.listingId, { userId });
      return { ok: res.ok, message: res.message };
    }
    case "update": {
      const { updatePublishedListing } = await import("@/server/publishing/service");
      return updatePublishedListing(payload.listingId, { userId });
    }
    case "deactivate": {
      const { executeDeactivation } = await import("@/server/publishing/service");
      return executeDeactivation(payload.listingId, { userId });
    }
    case "request_deactivation": {
      const { requestDeactivation } = await import("@/server/publishing/service");
      const s = await requestDeactivation(payload.listingId, "エラー再試行による停止タスク作成", { userId });
      return { ok: true, message: `停止タスクを作成しました（${s}）` };
    }
    case "collect": {
      const { enqueueJob } = await import("./queue");
      const job = await enqueueJob(payload.source === "ITANDI" ? "COLLECT_ITANDI" : "COLLECT_ATBB", { trigger: "RETRY", userId });
      return { ok: true, message: `物件収集ジョブを再実行しました（ジョブ ${job.id.slice(0, 8)}）` };
    }
    case "monitor": {
      const { runAvailabilityMonitoring } = await import("@/server/monitoring/service");
      const res = await runAvailabilityMonitoring({ propertyIds: [payload.propertyId] });
      return { ok: res.unknown === 0, message: res.unknown === 0 ? "募集状況を確認しました" : "募集状況を判定できませんでした" };
    }
    case "detect_changes": {
      const { runChangeDetection } = await import("@/server/changes/service");
      await prisma.property.update({ where: { id: payload.propertyId }, data: { sourceCheckPending: true } });
      await runChangeDetection({});
      return { ok: true, message: "変更検知を再実行しました" };
    }
    case "job": {
      const { enqueueJob } = await import("./queue");
      const job = await enqueueJob(payload.jobType as never, { trigger: "RETRY", userId });
      return { ok: true, message: `ジョブを再実行しました（ジョブ ${job.id.slice(0, 8)}）` };
    }
    default:
      throw new ConflictError("このエラーには再試行方法が登録されていません。");
  }
}

export async function retryRecoverableErrors(opts: { limit: number; userId?: string | null }) {
  const errors = await prisma.errorLog.findMany({
    where: { recoverable: true, retryStatus: { in: ["PENDING", "FAILED"] }, retryCount: { lt: MAX_RETRY_COUNT } },
    orderBy: { createdAt: "asc" },
    take: opts.limit,
    select: { id: true },
  });
  let resolved = 0;
  let failed = 0;
  for (const e of errors) {
    const res = await retryError(e.id, { userId: opts.userId }).catch(() => ({ ok: false }));
    if (res.ok) resolved++;
    else failed++;
  }
  return { attempted: errors.length, resolved, failed };
}
