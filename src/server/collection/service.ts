/**
 * 物件収集パイプライン:
 *   認証 → 一覧取得（差分判定）→ 新着の詳細取得・正規化・登録 → 重複検知
 *   → 更新ありの物件に変更検知フラグ → 一覧から消えた物件を「要確認」に
 * 変更検知（詳細の再取得と比較）は DETECT_CHANGES ジョブで行います。
 */
import type { SourceCode } from "@/generated/prisma/enums";
import { prisma } from "@/lib/db";
import { errorMessage } from "@/lib/errors";
import { SOURCE_LABEL } from "@/lib/labels";
import { now } from "@/server/clock";
import { recordError } from "@/server/logging/errors";
import { logExecution } from "@/server/logging/logger";
import { createPropertyFromSource } from "@/server/properties/ingest";
import { getSourceAdapter } from "@/server/sources/registry";

export interface CollectionResult {
  runId: string;
  source: SourceCode;
  fetched: number;
  created: number;
  modified: number;
  unchanged: number;
  missing: number;
  errors: number;
  duplicateCandidates: number;
  newPropertyIds: string[];
}

type Progress = (pct: number, message: string) => Promise<void>;

export async function getSourceRecord(code: SourceCode) {
  const source = await prisma.propertySource.findUnique({ where: { code } });
  if (source) return source;
  return prisma.propertySource.create({ data: { code, name: SOURCE_LABEL[code] } });
}

export async function collectFromSource(code: SourceCode, opts: { jobId?: string | null; onProgress?: Progress } = {}): Promise<CollectionResult> {
  const started = Date.now();
  const progress: Progress = opts.onProgress ?? (async () => {});
  const source = await getSourceRecord(code);
  const label = SOURCE_LABEL[code];
  const run = await prisma.collectionRun.create({ data: { sourceId: source.id, jobId: opts.jobId ?? null, startedAt: now() } });
  const adapter = getSourceAdapter(code);
  const result: CollectionResult = { runId: run.id, source: code, fetched: 0, created: 0, modified: 0, unchanged: 0, missing: 0, errors: 0, duplicateCandidates: 0, newPropertyIds: [] };

  try {
    await progress(5, `${label} に接続しています`);
    const auth = await adapter.authenticate();
    await prisma.propertySource.update({ where: { id: source.id }, data: { connectionStatus: auth.ok ? "CONNECTED" : "ERROR", lastError: auth.ok ? null : auth.message } });
    if (!auth.ok) throw new Error(`${label} の認証に失敗しました：${auth.message}`);

    await progress(15, "物件一覧を取得しています");
    const list = await adapter.fetchProperties();
    result.fetched = list.length;

    const existing = await prisma.property.findMany({
      where: { sourceId: source.id },
      select: { id: true, displayId: true, sourcePropertyId: true, sourceModifiedAt: true, recruitmentStatus: true, missingCount: true },
    });
    const byExternal = new Map(existing.map((p) => [p.sourcePropertyId, p]));
    const seen = new Set<string>();
    const ts = now();

    const newItems = list.filter((i) => !byExternal.has(i.externalId));
    let processed = 0;
    for (const item of newItems) {
      try {
        const detail = await adapter.fetchPropertyDetails(item.externalId);
        if (!detail) continue;
        const images = await adapter.fetchPropertyImages(item.externalId);
        const normalized = adapter.normalizePropertyData(detail, images);
        const { property, duplicateCandidates } = await createPropertyFromSource(source.id, normalized, { jobId: opts.jobId });
        result.created++;
        result.duplicateCandidates += duplicateCandidates;
        result.newPropertyIds.push(property.id);
      } catch (err) {
        result.errors++;
        await recordError({ error: err, errorType: "NormalizationError", operation: "NORMALIZATION", source: code, jobId: opts.jobId, retryPayload: null, recoverable: false });
        await logExecution({ operation: "NORMALIZATION", status: "FAILURE", message: `${label} の物件（取得元ID ${item.externalId}）の正規化に失敗しました。`, source: code, jobId: opts.jobId, errorMessage: errorMessage(err) });
      }
      processed++;
      await progress(20 + Math.round((processed / Math.max(newItems.length, 1)) * 55), `新着物件を登録しています（${processed}/${newItems.length}）`);
    }

    await progress(80, "更新された物件を確認しています");
    const modifiedIds: string[] = [];
    const unchangedIds: string[] = [];
    for (const item of list) {
      seen.add(item.externalId);
      const p = byExternal.get(item.externalId);
      if (!p) continue;
      const modified = !p.sourceModifiedAt || (item.modifiedAt && item.modifiedAt.getTime() > p.sourceModifiedAt.getTime()) || p.recruitmentStatus !== "AVAILABLE";
      (modified ? modifiedIds : unchangedIds).push(p.id);
    }
    if (modifiedIds.length) await prisma.property.updateMany({ where: { id: { in: modifiedIds } }, data: { sourceCheckPending: true, lastSeenAt: ts, lastCollectedAt: ts, missingCount: 0 } });
    if (unchangedIds.length) await prisma.property.updateMany({ where: { id: { in: unchangedIds } }, data: { lastSeenAt: ts, lastCollectedAt: ts, missingCount: 0 } });
    result.modified = modifiedIds.length;
    result.unchanged = unchangedIds.length;

    // 一覧に存在しない物件は即「募集終了」にせず「要確認」とし、監視ジョブで根拠を確認する
    await progress(90, "掲載が確認できない物件を確認しています");
    const missing = existing.filter((p) => !seen.has(p.sourcePropertyId) && p.recruitmentStatus === "AVAILABLE");
    for (const p of missing) {
      await prisma.property.update({ where: { id: p.id }, data: { recruitmentStatus: "UNDER_REVIEW", missingCount: { increment: 1 }, statusChangedAt: ts, updatedAt: ts } });
      await prisma.propertyHistory.create({
        data: { propertyId: p.id, event: "STATUS_CHANGED", fromStatus: "AVAILABLE", toStatus: "UNDER_REVIEW", message: `${label} の物件一覧に掲載されていませんでした。募集状況の確認が必要です。`, createdAt: ts },
      });
    }
    result.missing = missing.length;

    const finished = now();
    await prisma.collectionRun.update({
      where: { id: run.id },
      data: {
        status: "SUCCEEDED",
        finishedAt: finished,
        durationMs: Date.now() - started,
        fetchedCount: result.fetched,
        createdCount: result.created,
        updatedCount: result.modified,
        unchangedCount: result.unchanged,
        missingCount: result.missing,
        errorCount: result.errors,
        duplicateCandidates: result.duplicateCandidates,
        message: `新規${result.created}件・更新候補${result.modified}件・要確認${result.missing}件`,
      },
    });
    await prisma.propertySource.update({
      where: { id: source.id },
      data: { lastSyncAt: finished, lastSuccessAt: finished, totalCollected: { increment: result.created }, lastError: null },
    });
    await logExecution({
      operation: "COLLECTION",
      status: result.errors ? "WARNING" : "SUCCESS",
      message: result.created > 0 ? `${label} から新規物件を${result.created}件取得しました。` : `${label} の物件情報を同期しました（新規物件なし）。`,
      source: code,
      jobId: opts.jobId,
      durationMs: Date.now() - started,
      metadata: { ...result, newPropertyIds: undefined },
    });
    await progress(100, "取得が完了しました");
    return result;
  } catch (err) {
    const msg = errorMessage(err);
    await prisma.collectionRun.update({ where: { id: run.id }, data: { status: "FAILED", finishedAt: now(), durationMs: Date.now() - started, message: msg, errorCount: result.errors + 1 } });
    await prisma.propertySource.update({ where: { id: source.id }, data: { lastSyncAt: now(), lastError: msg, errorCount: { increment: 1 }, connectionStatus: "ERROR" } });
    await recordError({ error: err, operation: "COLLECTION", source: code, jobId: opts.jobId, retryPayload: { action: "collect", source: code } });
    await logExecution({ operation: "COLLECTION", status: "FAILURE", message: `${label} からの物件取得に失敗しました。`, source: code, jobId: opts.jobId, durationMs: Date.now() - started, errorMessage: msg });
    throw err;
  }
}

/** 接続テスト */
export async function testSourceConnection(code: SourceCode) {
  const adapter = getSourceAdapter(code);
  const source = await getSourceRecord(code);
  try {
    const auth = await adapter.authenticate();
    await prisma.propertySource.update({ where: { id: source.id }, data: { connectionStatus: auth.ok ? "CONNECTED" : "ERROR", lastError: auth.ok ? null : auth.message } });
    return auth;
  } catch (err) {
    await prisma.propertySource.update({ where: { id: source.id }, data: { connectionStatus: "ERROR", lastError: errorMessage(err) } });
    return { ok: false, simulated: adapter.isSimulated, message: errorMessage(err) };
  }
}
