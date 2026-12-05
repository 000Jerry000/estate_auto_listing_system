/**
 * DB ベースのスケジューラー。AutomationSetting の nextRunAt を参照し、
 * 実行時刻を迎えた有効な自動化をジョブとして登録します。
 * 冪等キー（種別 + 予定時刻）により、複数のスケジューラーが動いていても二重登録されません。
 */
import { prisma } from "@/lib/db";
import { now } from "@/server/clock";
import { consoleLog } from "@/server/logging/logger";
import { AUTOMATION_DEFAULTS } from "./definitions";
import { getJobDriver } from "./driver";
import { enqueueJob } from "./queue";

export async function ensureAutomationSettings() {
  for (const d of AUTOMATION_DEFAULTS) {
    await prisma.automationSetting.upsert({
      where: { jobType: d.jobType },
      create: { ...d, nextRunAt: d.enabled && d.triggerMode === "INTERVAL" ? new Date(now().getTime() + d.intervalMinutes * 60_000) : null },
      update: {},
    });
  }
}

export async function schedulerTick() {
  const ts = now();
  const due = await prisma.automationSetting.findMany({ where: { enabled: true, triggerMode: "INTERVAL", nextRunAt: { lte: ts } } });
  for (const s of due) {
    const key = `schedule:${s.jobType}:${s.nextRunAt!.toISOString()}`;
    const job = await enqueueJob(s.jobType, { trigger: "SCHEDULE", idempotencyKey: key });
    await prisma.automationSetting.updateMany({
      where: { id: s.id, nextRunAt: s.nextRunAt },
      data: { nextRunAt: new Date(ts.getTime() + s.intervalMinutes * 60_000) },
    });
    consoleLog("info", "scheduled job enqueued", { type: s.jobType, jobId: job.id });
  }
  // プロセス再起動などで実行されずに残った待機中ジョブを再投入（runJob は状態を条件に原子的に開始するため二重実行されない）
  const orphaned = await prisma.automationJob.findMany({
    where: {
      status: "QUEUED",
      OR: [
        { attempts: 0, queuedAt: { lt: new Date(ts.getTime() - 2 * 60_000) } },
        { attempts: { gt: 0 }, queuedAt: { lt: new Date(ts.getTime() - 60 * 60_000) } },
      ],
    },
    select: { id: true },
    take: 20,
  });
  for (const j of orphaned) await getJobDriver().dispatch(j.id);
  if (orphaned.length) consoleLog("warn", "re-dispatched orphaned jobs", { count: orphaned.length });

  // 異常終了で RUNNING のまま残ったジョブを失敗扱いにする
  const stale = new Date(ts.getTime() - 60 * 60_000);
  await prisma.automationJob.updateMany({ where: { status: "RUNNING", startedAt: { lt: stale } }, data: { status: "FAILED", error: "タイムアウト（ワーカー停止の可能性）", finishedAt: ts } });
  return due.length;
}

const globalForScheduler = globalThis as unknown as { __schedulerTimer?: NodeJS.Timeout };

export function startScheduler(intervalMs = 30_000) {
  if (globalForScheduler.__schedulerTimer) return;
  const tick = () => schedulerTick().catch((err) => consoleLog("error", "scheduler tick failed", { err: String(err) }));
  globalForScheduler.__schedulerTimer = setInterval(tick, intervalMs);
  setTimeout(tick, 5_000);
  consoleLog("info", "scheduler started", { intervalMs });
}

export function stopScheduler() {
  if (globalForScheduler.__schedulerTimer) clearInterval(globalForScheduler.__schedulerTimer);
  globalForScheduler.__schedulerTimer = undefined;
}
