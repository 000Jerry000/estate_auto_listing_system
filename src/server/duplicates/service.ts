import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { now } from "@/server/clock";
import { logExecution } from "@/server/logging/logger";
import { MIN_CANDIDATE_SCORE, scoreDuplicate, type DuplicateComparable } from "./score";

const comparableSelect = {
  id: true,
  displayId: true,
  sourceCode: true,
  sourcePropertyId: true,
  managementCode: true,
  normalizedAddress: true,
  normalizedName: true,
  roomNumber: true,
  floor: true,
  floorPlan: true,
  area: true,
  rent: true,
  nearestStation: true,
  prefecture: true,
  city: true,
} satisfies Prisma.PropertySelect;

type ComparableRow = Prisma.PropertyGetPayload<{ select: typeof comparableSelect }>;

/**
 * 1件の物件について重複候補を検出し、DuplicateCandidate に保存します。
 * 全件比較を避けるため、同一市区町村・同一建物名・同一管理番号でブロッキングしてから採点します。
 */
export async function detectDuplicatesFor(propertyId: string, opts: { jobId?: string | null } = {}): Promise<number> {
  const target = await prisma.property.findUnique({ where: { id: propertyId }, select: comparableSelect });
  if (!target) return 0;
  const blockers: Prisma.PropertyWhereInput[] = [
    { prefecture: target.prefecture, city: target.city, normalizedAddress: target.normalizedAddress },
    { normalizedName: target.normalizedName, prefecture: target.prefecture },
  ];
  if (target.managementCode) blockers.push({ managementCode: target.managementCode });
  const neighbours = await prisma.property.findMany({
    where: { id: { not: target.id }, duplicateOfId: null, OR: blockers },
    select: comparableSelect,
    take: 200,
  });

  let found = 0;
  for (const other of neighbours) {
    const result = scoreDuplicate(toComparable(target), toComparable(other));
    if (!result || result.score < MIN_CANDIDATE_SCORE) continue;
    const [aId, bId] = target.id < other.id ? [target.id, other.id] : [other.id, target.id];
    const existing = await prisma.duplicateCandidate.findUnique({ where: { propertyAId_propertyBId: { propertyAId: aId, propertyBId: bId } } });
    if (existing) {
      // 判定済み（統合・別物件）の候補は再オープンしない。スコアのみ更新
      if (existing.score !== result.score) {
        await prisma.duplicateCandidate.update({ where: { id: existing.id }, data: { score: result.score, confidence: result.confidence, reasons: result.reasons } });
      }
      continue;
    }
    await prisma.duplicateCandidate.create({
      data: { propertyAId: aId, propertyBId: bId, score: result.score, confidence: result.confidence, reasons: result.reasons, createdAt: now() },
    });
    found++;
    await logExecution({
      operation: "DUPLICATE_DETECTION",
      status: "WARNING",
      message: `物件ID #${target.displayId} と #${other.displayId} の重複の可能性を検知しました（スコア ${result.score}）。`,
      propertyId: target.id,
      jobId: opts.jobId,
      metadata: { otherPropertyId: other.id, score: result.score, reasons: result.reasons },
    });
  }
  return found;
}

function toComparable(p: ComparableRow): DuplicateComparable {
  return p;
}

/** 全件（または指定日時以降に更新された物件）の重複検知 */
export async function runDuplicateDetection(opts: { since?: Date | null; jobId?: string | null; onProgress?: (pct: number, msg: string) => Promise<void> } = {}) {
  const started = Date.now();
  const where: Prisma.PropertyWhereInput = { duplicateOfId: null, ...(opts.since ? { updatedAt: { gte: opts.since } } : {}) };
  const total = await prisma.property.count({ where });
  let processed = 0;
  let found = 0;
  let cursor: string | undefined;
  for (;;) {
    const batch = await prisma.property.findMany({
      where,
      select: { id: true },
      orderBy: { id: "asc" },
      take: 200,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
    });
    if (!batch.length) break;
    for (const p of batch) {
      found += await detectDuplicatesFor(p.id, { jobId: opts.jobId });
      processed++;
    }
    cursor = batch[batch.length - 1].id;
    await opts.onProgress?.(Math.round((processed / Math.max(total, 1)) * 100), `${processed}/${total}件を確認`);
  }
  await logExecution({
    operation: "DUPLICATE_DETECTION",
    status: "SUCCESS",
    message: `重複検知を実行しました（対象 ${processed}件、新規候補 ${found}件）。`,
    jobId: opts.jobId,
    durationMs: Date.now() - started,
  });
  return { processed, found };
}

/**
 * 重複候補の判定。
 *  - merge: primaryId を残し、もう一方を統合（duplicateOf）。統合された側の掲載は停止タスクを作成。
 *  - not_duplicate: 別物件として記録。
 */
export async function resolveDuplicate(candidateId: string, decision: "merge" | "not_duplicate", opts: { primaryId?: string; userId?: string | null }) {
  const candidate = await prisma.duplicateCandidate.findUnique({
    where: { id: candidateId },
    include: { propertyA: { include: { listing: true } }, propertyB: { include: { listing: true } } },
  });
  if (!candidate) throw new NotFoundError("重複候補が見つかりません。");
  if (candidate.status !== "PENDING") throw new ConflictError("この重複候補は既に判定済みです。");
  const ts = now();

  if (decision === "not_duplicate") {
    await prisma.duplicateCandidate.update({
      where: { id: candidateId },
      data: { status: "NOT_DUPLICATE", resolvedAt: ts, resolvedById: opts.userId ?? null },
    });
    await logExecution({
      operation: "DUPLICATE_DETECTION",
      status: "INFO",
      message: `物件ID #${candidate.propertyA.displayId} と #${candidate.propertyB.displayId} を別物件と判定しました。`,
      propertyId: candidate.propertyAId,
    });
    return { merged: false };
  }

  const primaryId = opts.primaryId ?? candidate.propertyAId;
  if (primaryId !== candidate.propertyAId && primaryId !== candidate.propertyBId) throw new ConflictError("統合先の物件が候補に含まれていません。");
  const primary = primaryId === candidate.propertyAId ? candidate.propertyA : candidate.propertyB;
  const secondary = primaryId === candidate.propertyAId ? candidate.propertyB : candidate.propertyA;

  let deactivationCreated = false;
  await prisma.$transaction(async (tx) => {
    await tx.duplicateCandidate.update({
      where: { id: candidateId },
      data: { status: "MERGED", resolvedAt: ts, resolvedById: opts.userId ?? null },
    });
    await tx.property.update({ where: { id: secondary.id }, data: { duplicateOfId: primary.id } });
    await tx.propertyHistory.create({
      data: { propertyId: secondary.id, event: "MERGED", message: `物件ID #${primary.displayId} と同一物件として統合されました。`, createdAt: ts },
    });
    await tx.propertyHistory.create({
      data: { propertyId: primary.id, event: "MERGED", message: `物件ID #${secondary.displayId} を重複として統合しました。`, createdAt: ts },
    });
    // 統合された側が掲載中なら停止タスクを作成（同一物件の重複掲載を防止）
    const l = secondary.listing;
    if (l && ["PUBLISHED", "UPDATE_PENDING", "ERROR"].includes(l.status) && l.externalListingId) {
      await tx.listing.update({ where: { id: l.id }, data: { status: "DEACTIVATE_PENDING", version: { increment: 1 } } });
      await tx.listingHistory.create({
        data: { listingId: l.id, action: "DEACTIVATE", fromStatus: l.status, toStatus: "DEACTIVATE_PENDING", message: "重複統合により掲載停止タスクを作成しました。", createdAt: ts },
      });
      deactivationCreated = true;
    }
  });
  await logExecution({
    operation: "DUPLICATE_DETECTION",
    status: "SUCCESS",
    message: `物件ID #${secondary.displayId} を #${primary.displayId} に統合しました。`,
    propertyId: primary.id,
  });
  return { merged: true, primaryId: primary.id, secondaryId: secondary.id, deactivationCreated, secondaryDisplayId: secondary.displayId, primaryDisplayId: primary.displayId };
}
