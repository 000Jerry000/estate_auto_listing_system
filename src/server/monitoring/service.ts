import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { errorMessage } from "@/lib/errors";
import { RECRUITMENT_STATUS } from "@/lib/labels";
import { sleep } from "@/lib/utils";
import { now } from "@/server/clock";
import { recordError } from "@/server/logging/errors";
import { logExecution } from "@/server/logging/logger";
import { requestDeactivation } from "@/server/publishing/service";
import { getSetting } from "@/server/settings/system-settings";
import { getSourceAdapter } from "@/server/sources/registry";
import type { AvailabilityResult } from "@/server/sources/types";
import { decideAvailability } from "./rules";

/**
 * 募集状況の監視。募集中・要確認の物件（および募集再開の監視期間内の終了物件）について
 * 取得元の掲載状態を確認し、確認ルールに従って状態を更新します。
 */
export async function runAvailabilityMonitoring(opts: { limit?: number; propertyIds?: string[]; jobId?: string | null; onProgress?: (pct: number, msg: string) => Promise<void> } = {}) {
  const started = Date.now();
  const rules = await getSetting("monitoring");
  const reopenSince = new Date(now().getTime() - rules.reopenWatchDays * 86_400_000);
  const where: Prisma.PropertyWhereInput = opts.propertyIds
    ? { id: { in: opts.propertyIds } }
    : {
        duplicateOfId: null,
        OR: [
          { recruitmentStatus: { in: ["AVAILABLE", "UNDER_REVIEW"] } },
          { recruitmentStatus: { in: ["ENDED", "CONTRACTED", "DELISTED"] }, statusChangedAt: { gte: reopenSince } },
        ],
      };
  const targets = await prisma.property.findMany({
    where,
    orderBy: [{ lastCheckedAt: { sort: "asc", nulls: "first" } }],
    take: opts.limit ?? 1000,
    include: { listing: { select: { id: true, status: true } } },
  });

  const summary = { checked: 0, available: 0, unavailable: 0, underReview: 0, reopened: 0, deactivationTasks: 0, unknown: 0 };
  for (const p of targets) {
    const adapter = getSourceAdapter(p.sourceCode);
    let result: AvailabilityResult = { state: "UNKNOWN", evidence: "" };
    let lastErr: unknown = null;
    for (let attempt = 0; attempt <= rules.retryAttempts; attempt++) {
      try {
        result = await adapter.checkAvailability(p.sourcePropertyId);
        if (result.state !== "UNKNOWN") break;
      } catch (err) {
        lastErr = err;
        result = { state: "UNKNOWN", evidence: errorMessage(err) };
      }
      if (attempt < rules.retryAttempts) await sleep(process.env.NODE_ENV === "test" ? 0 : 200 * (attempt + 1));
    }

    const decision = decideAvailability({ status: p.recruitmentStatus, missingCount: p.missingCount, explicitCount: p.explicitEndCount }, result.state, rules);
    const ts = now();
    summary.checked++;
    if (result.state === "UNKNOWN") {
      summary.unknown++;
      await recordError({ error: lastErr ?? new Error(result.evidence || "募集状況を判定できませんでした"), operation: "MONITORING", propertyId: p.id, source: p.sourceCode, jobId: opts.jobId, retryPayload: { action: "monitor", propertyId: p.id } });
      await prisma.property.update({ where: { id: p.id }, data: { lastCheckedAt: ts } });
      continue;
    }

    const statusChanged = decision.nextStatus !== p.recruitmentStatus;
    await prisma.$transaction(async (tx) => {
      await tx.property.update({
        where: { id: p.id },
        data: {
          recruitmentStatus: decision.nextStatus,
          missingCount: decision.nextMissingCount,
          explicitEndCount: decision.nextExplicitCount,
          lastCheckedAt: ts,
          ...(result.state === "AVAILABLE" ? { lastSeenAt: ts } : {}),
          ...(statusChanged ? { statusChangedAt: ts, updatedAt: ts } : {}),
        },
      });
      if (statusChanged) {
        await tx.propertyHistory.create({
          data: { propertyId: p.id, event: "STATUS_CHANGED", fromStatus: p.recruitmentStatus, toStatus: decision.nextStatus, message: `${decision.reason}（根拠: ${result.evidence}）`, createdAt: ts },
        });
        await tx.propertyChange.create({
          data: {
            propertyId: p.id,
            field: "recruitmentStatus",
            fieldLabel: "募集状況",
            oldValue: RECRUITMENT_STATUS[p.recruitmentStatus].label,
            newValue: RECRUITMENT_STATUS[decision.nextStatus].label,
            detectedAt: ts,
            updateStatus: decision.deactivate && p.listing?.status && ["PUBLISHED", "UPDATE_PENDING", "ERROR"].includes(p.listing.status) ? "PENDING" : "NOT_PUBLISHED",
          },
        });
      }
    });

    if (decision.nextStatus === "AVAILABLE") summary.available++;
    else if (decision.nextStatus === "UNDER_REVIEW") summary.underReview++;
    else summary.unavailable++;

    if (statusChanged && decision.nextStatus !== "UNDER_REVIEW" && decision.nextStatus !== "AVAILABLE") {
      await logExecution({
        operation: "MONITORING",
        status: "WARNING",
        message: `物件ID #${p.displayId} の${RECRUITMENT_STATUS[decision.nextStatus].label}を検知しました。`,
        propertyId: p.id,
        source: p.sourceCode,
        jobId: opts.jobId,
        metadata: { evidence: result.evidence, reason: decision.reason },
      });
    }
    if (decision.reopened) {
      summary.reopened++;
      await logExecution({ operation: "MONITORING", status: "INFO", message: `物件ID #${p.displayId} の募集再開を検知しました。`, propertyId: p.id, source: p.sourceCode, jobId: opts.jobId });
    }
    if (decision.deactivate && p.listing && !["DEACTIVATED", "DEACTIVATE_PENDING"].includes(p.listing.status)) {
      try {
        const next = await requestDeactivation(p.listing.id, `取得元で${RECRUITMENT_STATUS[decision.nextStatus].label}を検知`, {});
        if (next === "DEACTIVATE_PENDING") {
          summary.deactivationTasks++;
          await logExecution({ operation: "DEACTIVATION", status: "INFO", message: `物件ID #${p.displayId} の掲載停止タスクを作成しました。`, propertyId: p.id, jobId: opts.jobId });
        }
      } catch (err) {
        await recordError({ error: err, operation: "DEACTIVATION", propertyId: p.id, listingId: p.listing.id, jobId: opts.jobId, retryPayload: { action: "request_deactivation", listingId: p.listing.id } });
      }
    }
    await opts.onProgress?.(Math.round((summary.checked / Math.max(targets.length, 1)) * 100), `${summary.checked}/${targets.length}件を確認`);
  }

  await logExecution({
    operation: "MONITORING",
    status: "SUCCESS",
    message: `募集状況の監視を実行しました（確認${summary.checked}件・募集終了等${summary.unavailable}件・要確認${summary.underReview}件・停止タスク${summary.deactivationTasks}件）。`,
    jobId: opts.jobId,
    durationMs: Date.now() - started,
    metadata: summary,
  });
  return summary;
}
