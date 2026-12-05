/**
 * ジョブの登録・実行（冪等性・多重実行防止・リトライ）
 */
import type { Prisma } from "@/generated/prisma/client";
import type { JobTrigger, JobType } from "@/generated/prisma/enums";
import { prisma } from "@/lib/db";
import { ConflictError, errorMessage, isRecoverable } from "@/lib/errors";
import { JOB_TYPE } from "@/lib/labels";
import { now } from "@/server/clock";
import { recordError } from "@/server/logging/errors";
import { logExecution } from "@/server/logging/logger";
import { getJobDriver, registerJobRunner } from "./driver";
import { EXCLUSIVE_JOB_TYPES } from "./definitions";
import { JOB_HANDLERS, type JobContext } from "./handlers";

const LOCK_TTL_MS = 30 * 60_000;
const WORKER_ID = `${process.pid}-${Math.random().toString(36).slice(2, 8)}`;

export interface EnqueueOptions {
  payload?: Record<string, unknown>;
  trigger?: JobTrigger;
  userId?: string | null;
  /** 同一キーのジョブは1回のみ登録（スケジュール実行の重複防止） */
  idempotencyKey?: string;
  /** 同種のジョブが待機中・実行中なら新規登録せず既存を返す */
  dedupeActive?: boolean;
  delayMs?: number;
}

export async function enqueueJob(type: JobType, opts: EnqueueOptions = {}) {
  if (opts.dedupeActive) {
    const active = await prisma.automationJob.findFirst({ where: { type, status: { in: ["QUEUED", "RUNNING"] }, payload: opts.payload ? { equals: opts.payload as Prisma.InputJsonValue } : undefined }, orderBy: { queuedAt: "desc" } });
    if (active) return active;
  }
  const setting = await prisma.automationSetting.findUnique({ where: { jobType: type } });
  let job;
  try {
    job = await prisma.automationJob.create({
      data: {
        type,
        trigger: opts.trigger ?? "MANUAL",
        payload: (opts.payload ?? {}) as Prisma.InputJsonValue,
        idempotencyKey: opts.idempotencyKey ?? null,
        maxAttempts: (setting?.maxRetries ?? 2) + 1,
        triggeredById: opts.userId ?? null,
        queuedAt: now(),
      },
    });
  } catch (err) {
    if (opts.idempotencyKey && String(err).includes("Unique constraint")) {
      const existing = await prisma.automationJob.findUnique({ where: { idempotencyKey: opts.idempotencyKey } });
      if (existing) return existing;
    }
    throw err;
  }
  await getJobDriver().dispatch(job.id, { delayMs: opts.delayMs });
  return job;
}

async function acquireLock(type: JobType, jobId: string): Promise<boolean> {
  if (!EXCLUSIVE_JOB_TYPES.includes(type)) return true;
  const ts = now();
  const res = await prisma.automationSetting.updateMany({
    where: { jobType: type, OR: [{ lockedUntil: null }, { lockedUntil: { lt: ts } }, { lockedBy: jobId }] },
    data: { lockedUntil: new Date(ts.getTime() + LOCK_TTL_MS), lockedBy: jobId },
  });
  if (res.count === 1) return true;
  // 設定行がまだ無い場合はロック不要
  const exists = await prisma.automationSetting.count({ where: { jobType: type } });
  return exists === 0;
}

async function releaseLock(type: JobType, jobId: string) {
  await prisma.automationSetting.updateMany({ where: { jobType: type, lockedBy: jobId }, data: { lockedUntil: null, lockedBy: null } });
}

/**
 * ジョブを実行します。失敗時に再試行が必要な場合は retryDelayMs を返します。
 */
export async function runJob(jobId: string): Promise<{ retryDelayMs?: number } | void> {
  const job = await prisma.automationJob.findUnique({ where: { id: jobId } });
  if (!job || job.status !== "QUEUED") return;
  if (!(await acquireLock(job.type, job.id))) {
    await prisma.automationJob.update({ where: { id: job.id }, data: { status: "CANCELLED", finishedAt: now(), error: "同種のジョブが実行中のためスキップしました。" } });
    return;
  }
  const claimed = await prisma.automationJob.updateMany({
    where: { id: job.id, status: "QUEUED" },
    data: { status: "RUNNING", startedAt: now(), attempts: { increment: 1 }, progress: 0, progressMessage: "開始しています", error: null },
  });
  if (claimed.count === 0) {
    await releaseLock(job.type, job.id);
    return;
  }
  const started = Date.now();
  const setting = await prisma.automationSetting.findUnique({ where: { jobType: job.type } });
  try {
    const outcome = await executeHandler(job.id, job.type, (job.payload ?? {}) as Record<string, unknown>, setting?.batchSize ?? 50, job.triggeredById);
    const finished = now();
    await prisma.automationJob.update({
      where: { id: job.id },
      data: { status: "SUCCEEDED", finishedAt: finished, durationMs: Date.now() - started, progress: 100, progressMessage: "完了", result: { message: outcome.message, ...outcome.result } as Prisma.InputJsonValue },
    });
    await updateSettingAfterRun(job.type, job.trigger, "SUCCEEDED", outcome.message);
    await logExecution({ operation: "JOB", status: "SUCCESS", message: `${JOB_TYPE[job.type]}ジョブが完了しました：${outcome.message}`, jobId: job.id, durationMs: Date.now() - started });
  } catch (err) {
    const msg = errorMessage(err);
    const fresh = await prisma.automationJob.findUnique({ where: { id: job.id } });
    const attempts = fresh?.attempts ?? job.attempts + 1;
    const canRetry = isRecoverable(err) && !(err instanceof ConflictError) && attempts < job.maxAttempts;
    const delayMs = (setting?.retryDelaySeconds ?? 60) * 1000 * Math.pow(2, attempts - 1);
    await prisma.automationJob.update({
      where: { id: job.id },
      data: canRetry
        ? { status: "QUEUED", error: msg, progressMessage: `再試行待ち（${attempts}/${job.maxAttempts - 1}回目の失敗）` }
        : { status: "FAILED", error: msg, finishedAt: now(), durationMs: Date.now() - started },
    });
    if (!canRetry) {
      await updateSettingAfterRun(job.type, job.trigger, "FAILED", msg);
      await recordError({ error: err, operation: "JOB", jobId: job.id, retryPayload: { action: "job", jobType: job.type }, recoverable: isRecoverable(err) });
    }
    await logExecution({ operation: "JOB", status: canRetry ? "WARNING" : "FAILURE", message: `${JOB_TYPE[job.type]}ジョブが失敗しました${canRetry ? "（再試行します）" : ""}。`, jobId: job.id, durationMs: Date.now() - started, errorMessage: msg });
    if (canRetry) {
      await releaseLock(job.type, job.id);
      return { retryDelayMs: process.env.NODE_ENV === "test" ? 0 : delayMs };
    }
  } finally {
    await releaseLock(job.type, job.id);
  }
}

async function executeHandler(jobId: string, type: JobType, payload: Record<string, unknown>, batchSize: number, userId: string | null) {
  const ctx: JobContext = {
    jobId,
    payload,
    batchSize,
    userId,
    progress: async (pct, message) => {
      await prisma.automationJob.update({ where: { id: jobId }, data: { progress: Math.max(0, Math.min(100, pct)), progressMessage: message } });
    },
    chain: async (chainType, chainPayload = {}) => {
      const child = await prisma.automationJob.create({
        data: { type: chainType, trigger: "CHAIN", payload: { ...chainPayload, parentJobId: jobId } as Prisma.InputJsonValue, triggeredById: userId, queuedAt: now(), maxAttempts: 1 },
      });
      await runJob(child.id);
      const done = await prisma.automationJob.findUnique({ where: { id: child.id } });
      return (done?.result as Record<string, unknown> | null) ?? null;
    },
  };
  return JOB_HANDLERS[type](ctx);
}

async function updateSettingAfterRun(type: JobType, trigger: JobTrigger, status: "SUCCEEDED" | "FAILED", message: string) {
  const setting = await prisma.automationSetting.findUnique({ where: { jobType: type } });
  if (!setting) return;
  const ts = now();
  await prisma.automationSetting.update({
    where: { jobType: type },
    data: {
      lastRunAt: ts,
      lastStatus: status,
      lastMessage: message.slice(0, 500),
      // 手動実行・定期実行いずれも次回実行時刻を間隔から再計算
      ...(setting.triggerMode === "INTERVAL" && setting.enabled && trigger !== "CHAIN" ? { nextRunAt: new Date(ts.getTime() + setting.intervalMinutes * 60_000) } : {}),
    },
  });
}

/** 同一プロセスでジョブを登録して完了まで実行（シード・テスト・CLI 用） */
export async function runJobNow(type: JobType, opts: EnqueueOptions = {}) {
  const job = await prisma.automationJob.create({
    data: { type, trigger: opts.trigger ?? "MANUAL", payload: (opts.payload ?? {}) as Prisma.InputJsonValue, triggeredById: opts.userId ?? null, queuedAt: now(), maxAttempts: 1 },
  });
  await runJob(job.id);
  return prisma.automationJob.findUniqueOrThrow({ where: { id: job.id } });
}

registerJobRunner(runJob);
