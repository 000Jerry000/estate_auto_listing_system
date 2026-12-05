import type { JobType } from "@/generated/prisma/enums";
import { prisma } from "@/lib/db";
import { errorMessage } from "@/lib/errors";
import { runChangeDetection } from "@/server/changes/service";
import { collectFromSource } from "@/server/collection/service";
import { generateListingContent } from "@/server/content/service";
import { runDuplicateDetection } from "@/server/duplicates/service";
import { runAvailabilityMonitoring } from "@/server/monitoring/service";
import { executeDeactivation, publishListing, updatePublishedListing } from "@/server/publishing/service";
import { getSetting } from "@/server/settings/system-settings";
import { retryRecoverableErrors } from "./retry";

export interface JobContext {
  jobId: string;
  payload: Record<string, unknown>;
  batchSize: number;
  userId: string | null;
  progress(pct: number, message: string): Promise<void>;
  /** 連携ジョブ（収集後の変更検知など）を同一プロセスで実行 */
  chain(type: JobType, payload?: Record<string, unknown>): Promise<Record<string, unknown> | null>;
}

export interface JobOutcome {
  message: string;
  result: Record<string, unknown>;
}

type Handler = (ctx: JobContext) => Promise<JobOutcome>;

async function collect(code: "ATBB" | "ITANDI", ctx: JobContext): Promise<JobOutcome> {
  const res = await collectFromSource(code, { jobId: ctx.jobId, onProgress: (p, m) => ctx.progress(Math.round(p * 0.8), m) });
  const changeSetting = await prisma.automationSetting.findUnique({ where: { jobType: "DETECT_CHANGES" } });
  let changes: Record<string, unknown> | null = null;
  if (changeSetting?.enabled && changeSetting.triggerMode === "AFTER_COLLECTION" && res.modified > 0) {
    await ctx.progress(85, "変更検知を実行しています");
    changes = await ctx.chain("DETECT_CHANGES", { source: code });
  }
  const changed = Number(changes?.changed ?? 0);
  const updateTasks = Number(changes?.updateTasks ?? 0);
  const parts = [`新規${res.created}件`, `重複候補${res.duplicateCandidates}件`, `変更検知${changed}件`];
  if (updateTasks) parts.push(`更新タスク${updateTasks}件`);
  if (res.missing) parts.push(`要確認${res.missing}件`);
  return { message: `取得${res.fetched}件（${parts.join("・")}）`, result: { ...res, newPropertyIds: res.newPropertyIds.slice(0, 50), changes } };
}

async function listingBatch(
  ctx: JobContext,
  where: { status: "PREPARING" | "UPDATE_PENDING" | "DEACTIVATE_PENDING" | "DRAFT" },
  fn: (id: string) => Promise<{ ok: boolean }>,
  label: string,
) {
  const ids = Array.isArray(ctx.payload.listingIds) ? (ctx.payload.listingIds as string[]) : null;
  const listings = await prisma.listing.findMany({
    where: ids ? { id: { in: ids } } : { status: where.status },
    select: { id: true },
    orderBy: { updatedAt: "asc" },
    take: ids ? undefined : ctx.batchSize,
  });
  let ok = 0;
  let failed = 0;
  let skipped = 0;
  const errors: string[] = [];
  for (const [i, l] of listings.entries()) {
    try {
      const res = await fn(l.id);
      if (res.ok) ok++;
      else failed++;
    } catch (err) {
      skipped++;
      errors.push(errorMessage(err));
    }
    await ctx.progress(Math.round(((i + 1) / listings.length) * 100), `${label} ${i + 1}/${listings.length}件`);
  }
  return { message: `${label}：成功${ok}件・失敗${failed}件${skipped ? `・スキップ${skipped}件` : ""}`, result: { total: listings.length, ok, failed, skipped, errors: errors.slice(0, 10) } };
}

export const JOB_HANDLERS: Record<JobType, Handler> = {
  COLLECT_ATBB: (ctx) => collect("ATBB", ctx),
  COLLECT_ITANDI: (ctx) => collect("ITANDI", ctx),

  DETECT_CHANGES: async (ctx) => {
    const res = await runChangeDetection({
      source: (ctx.payload.source as "ATBB" | "ITANDI" | undefined) ?? undefined,
      full: ctx.payload.full === true,
      limit: ctx.batchSize,
      jobId: ctx.jobId,
      onProgress: ctx.progress,
    });
    const publishing = await getSetting("publishing");
    if (publishing.autoUpdate && res.updateTasks > 0) await ctx.chain("UPDATE_LISTINGS");
    return { message: `比較${res.checked}件・変更検知${res.changed}件・更新タスク${res.updateTasks}件`, result: res };
  },

  DETECT_DUPLICATES: async (ctx) => {
    const setting = await prisma.automationSetting.findUnique({ where: { jobType: "DETECT_DUPLICATES" } });
    const since = ctx.payload.full === true ? null : setting?.lastRunAt ?? null;
    const res = await runDuplicateDetection({ since, jobId: ctx.jobId, onProgress: ctx.progress });
    return { message: `確認${res.processed}件・新規重複候補${res.found}件`, result: res };
  },

  MONITOR_AVAILABILITY: async (ctx) => {
    const res = await runAvailabilityMonitoring({ limit: ctx.batchSize, jobId: ctx.jobId, onProgress: ctx.progress, propertyIds: Array.isArray(ctx.payload.propertyIds) ? (ctx.payload.propertyIds as string[]) : undefined });
    const monitoring = await getSetting("monitoring");
    if (monitoring.autoDeactivate && res.deactivationTasks > 0) await ctx.chain("DEACTIVATE_LISTINGS");
    return { message: `確認${res.checked}件・募集終了等${res.unavailable}件・要確認${res.underReview}件・停止タスク${res.deactivationTasks}件`, result: res };
  },

  GENERATE_CONTENT: async (ctx) => {
    const targets = await prisma.property.findMany({
      where: { recruitmentStatus: "AVAILABLE", duplicateOfId: null, listing: { is: null } },
      select: { id: true },
      orderBy: { createdAt: "asc" },
      take: ctx.batchSize,
    });
    let ok = 0;
    for (const [i, t] of targets.entries()) {
      try {
        await generateListingContent(t.id, { jobId: ctx.jobId, userId: ctx.userId });
        ok++;
      } catch {
        // 個別の失敗はログに記録済み
      }
      await ctx.progress(Math.round(((i + 1) / targets.length) * 100), `掲載文生成 ${i + 1}/${targets.length}件`);
    }
    return { message: `掲載文を${ok}件生成しました`, result: { total: targets.length, ok } };
  },

  PUBLISH_LISTINGS: async (ctx) => {
    const publishing = await getSetting("publishing");
    const first = await listingBatch(ctx, { status: "PREPARING" }, (id) => publishListing(id, { jobId: ctx.jobId, userId: ctx.userId }), "投稿");
    if (!publishing.autoPublishDrafts || Array.isArray(ctx.payload.listingIds)) return first;
    const drafts = await listingBatch(ctx, { status: "DRAFT" }, (id) => publishListing(id, { jobId: ctx.jobId, userId: ctx.userId }), "下書き投稿");
    return { message: `${first.message}／${drafts.message}`, result: { queued: first.result, drafts: drafts.result } };
  },

  UPDATE_LISTINGS: (ctx) => listingBatch(ctx, { status: "UPDATE_PENDING" }, (id) => updatePublishedListing(id, { jobId: ctx.jobId, userId: ctx.userId }), "掲載更新"),

  DEACTIVATE_LISTINGS: (ctx) => listingBatch(ctx, { status: "DEACTIVATE_PENDING" }, (id) => executeDeactivation(id, { jobId: ctx.jobId, userId: ctx.userId }), "掲載停止"),

  RETRY_ERRORS: async (ctx) => {
    const res = await retryRecoverableErrors({ limit: ctx.batchSize, userId: ctx.userId });
    return { message: `再試行${res.attempted}件・解決${res.resolved}件・失敗${res.failed}件`, result: res };
  },
};
