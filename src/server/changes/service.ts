import type { Prisma } from "@/generated/prisma/client";
import type { SourceCode } from "@/generated/prisma/enums";
import { prisma } from "@/lib/db";
import { errorMessage } from "@/lib/errors";
import { recordError } from "@/server/logging/errors";
import { logExecution } from "@/server/logging/logger";
import { applyIncomingData } from "@/server/properties/ingest";
import { getSourceAdapter } from "@/server/sources/registry";

/**
 * 変更検知: 取得元で更新された物件（sourceCheckPending）の詳細を再取得し、既存データと比較します。
 * full=true の場合は募集中の全物件を対象にします。
 */
export async function runChangeDetection(opts: { source?: SourceCode; full?: boolean; limit?: number; jobId?: string | null; onProgress?: (pct: number, msg: string) => Promise<void> } = {}) {
  const started = Date.now();
  const where: Prisma.PropertyWhereInput = {
    ...(opts.source ? { sourceCode: opts.source } : {}),
    duplicateOfId: null,
    ...(opts.full ? { recruitmentStatus: { in: ["AVAILABLE", "UNDER_REVIEW"] } } : { sourceCheckPending: true }),
  };
  const targets = await prisma.property.findMany({ where, orderBy: { lastCheckedAt: { sort: "asc", nulls: "first" } }, take: opts.limit ?? 500 });
  let changed = 0;
  let fieldChanges = 0;
  let updateTasks = 0;
  let notFound = 0;
  let i = 0;
  for (const p of targets) {
    try {
      const adapter = getSourceAdapter(p.sourceCode);
      const detail = await adapter.fetchPropertyDetails(p.sourcePropertyId);
      if (!detail) {
        notFound++;
        await prisma.property.update({ where: { id: p.id }, data: { sourceCheckPending: false } });
      } else {
        const images = await adapter.fetchPropertyImages(p.sourcePropertyId);
        const normalized = adapter.normalizePropertyData(detail, images);
        const res = await applyIncomingData(p, normalized, { jobId: opts.jobId });
        if (res.changes.length) changed++;
        fieldChanges += res.changes.length;
        if (res.updateTaskCreated) updateTasks++;
      }
    } catch (err) {
      await recordError({ error: err, operation: "PROPERTY_UPDATE", propertyId: p.id, source: p.sourceCode, jobId: opts.jobId, retryPayload: { action: "detect_changes", propertyId: p.id } });
      await logExecution({ operation: "PROPERTY_UPDATE", status: "FAILURE", message: `物件ID #${p.displayId} の変更検知に失敗しました。`, propertyId: p.id, jobId: opts.jobId, errorMessage: errorMessage(err) });
    }
    i++;
    await opts.onProgress?.(Math.round((i / Math.max(targets.length, 1)) * 100), `${i}/${targets.length}件を比較`);
  }
  await logExecution({
    operation: "PROPERTY_UPDATE",
    status: "SUCCESS",
    message: changed ? `変更検知を実行し、${changed}件の物件で変更を検知しました（更新タスク${updateTasks}件）。` : `変更検知を実行しました（対象${targets.length}件・変更なし）。`,
    source: opts.source ?? null,
    jobId: opts.jobId,
    durationMs: Date.now() - started,
    metadata: { checked: targets.length, changed, fieldChanges, updateTasks, notFound },
  });
  return { checked: targets.length, changed, fieldChanges, updateTasks, notFound };
}
