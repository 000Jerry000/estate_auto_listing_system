import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { setClock } from "@/server/clock";
import { setJobDriver } from "@/server/jobs/driver";
import { enqueueJob, runJobNow } from "@/server/jobs/queue";
import { schedulerTick } from "@/server/jobs/scheduler";
import { retryError } from "@/server/jobs/retry";
import { publishListing } from "@/server/publishing/service";
import { generateListingContent } from "@/server/content/service";
import { updateSetting } from "@/server/settings/system-settings";
import { resetWorld } from "../helpers/fixtures";

describe("ジョブ・スケジューラー", () => {
  const dispatched: string[] = [];
  beforeEach(async () => {
    await resetWorld();
    dispatched.length = 0;
    setJobDriver({ name: "inline", dispatch: async (id) => void dispatched.push(id) });
  });
  afterEach(() => setClock(null));

  it("同じ予定時刻のスケジュールは複数のスケジューラーが動いても1回だけ登録される", async () => {
    const t = new Date("2026-12-05T03:00:00Z");
    setClock(t);
    await prisma.automationSetting.updateMany({ data: { enabled: false } });
    await prisma.automationSetting.update({ where: { jobType: "COLLECT_ATBB" }, data: { enabled: true, triggerMode: "INTERVAL", intervalMinutes: 60, nextRunAt: new Date(t.getTime() - 60_000) } });

    await Promise.all([schedulerTick(), schedulerTick(), schedulerTick()]);
    const jobs = await prisma.automationJob.findMany({ where: { type: "COLLECT_ATBB", trigger: "SCHEDULE" } });
    expect(jobs).toHaveLength(1);
    const setting = await prisma.automationSetting.findUniqueOrThrow({ where: { jobType: "COLLECT_ATBB" } });
    expect(setting.nextRunAt!.getTime()).toBe(t.getTime() + 60 * 60_000);

    // 次回予定時刻までは再登録されない
    await schedulerTick();
    expect(await prisma.automationJob.count({ where: { type: "COLLECT_ATBB" } })).toBe(1);
  });

  it("手動実行の重複（実行中に再度押下）は既存のジョブを返す", async () => {
    const a = await enqueueJob("COLLECT_ATBB", { dedupeActive: true });
    const b = await enqueueJob("COLLECT_ATBB", { dedupeActive: true });
    expect(b.id).toBe(a.id);
    expect(await prisma.automationJob.count()).toBe(1);
  });

  it("実行されずに残った待機中ジョブを再投入する", async () => {
    const t = new Date("2026-12-05T03:00:00Z");
    setClock(t);
    const old = await prisma.automationJob.create({ data: { type: "MONITOR_AVAILABILITY", trigger: "MANUAL", payload: {}, queuedAt: new Date(t.getTime() - 5 * 60_000), maxAttempts: 3 } });
    const fresh = await prisma.automationJob.create({ data: { type: "MONITOR_AVAILABILITY", trigger: "MANUAL", payload: {}, queuedAt: new Date(t.getTime() - 10_000), maxAttempts: 3 } });
    await schedulerTick();
    expect(dispatched).toContain(old.id);
    expect(dispatched).not.toContain(fresh.id);
  });

  it("収集ジョブを実行すると結果と実行ログが保存される", async () => {
    const job = await runJobNow("COLLECT_ATBB");
    expect(job.status).toBe("SUCCEEDED");
    expect(await prisma.property.count()).toBe(8);
    expect(await prisma.executionLog.count({ where: { jobId: job.id } })).toBeGreaterThan(0);
  });
});

describe("エラー管理と再試行", () => {
  beforeEach(async () => {
    await resetWorld();
  });

  it("投稿の一時的な失敗はエラーとして記録され、再試行で解決する", async () => {
    await runJobNow("COLLECT_ATBB");
    const property = await prisma.property.findFirstOrThrow({ where: { images: { some: {} } }, orderBy: { displayId: "asc" } });
    const listing = await generateListingContent(property.id, {});
    await updateSetting("demo", { failNextPublishCount: 1 });

    const failed = await publishListing(listing.id);
    expect(failed.ok).toBe(false);
    expect((await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } })).status).toBe("ERROR");
    expect(await prisma.demoJimotyListing.count()).toBe(0);
    const err = await prisma.errorLog.findFirstOrThrow({ where: { listingId: listing.id } });
    expect(err.recoverable).toBe(true);
    expect(err.retryStatus).toBe("PENDING");

    const out = await retryError(err.id);
    expect(out.ok).toBe(true);
    expect((await prisma.errorLog.findUniqueOrThrow({ where: { id: err.id } })).retryStatus).toBe("RESOLVED");
    expect((await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } })).status).toBe("PUBLISHED");
    expect(await prisma.demoJimotyListing.count()).toBe(1);

    // 解決済みのエラーは再度再試行できない
    await expect(retryError(err.id)).rejects.toThrow();
  });

  it("エラーログに秘密情報を保存しない", async () => {
    const { recordError } = await import("@/server/logging/errors");
    await recordError({ error: new Error("connect failed password=hunter2 Bearer abc.def"), operation: "COLLECTION", retryPayload: { action: "collect", apiKey: "sk-ant-api03-xxxxxxxxxxxx" } });
    const row = await prisma.errorLog.findFirstOrThrow({ orderBy: { createdAt: "desc" } });
    const dump = JSON.stringify(row);
    expect(dump).not.toContain("hunter2");
    expect(dump).not.toContain("abc.def");
    expect(dump).not.toContain("sk-ant-api03-xxxxxxxxxxxx");
  });
});
