/**
 * ジモティー投稿サービス。
 *
 * 重複投稿の防止:
 *  1. Listing.propertyId は一意（1物件 = 1掲載）
 *  2. 状態遷移は「現在の状態・バージョン」を条件にした updateMany で行い、同時実行時は一方のみ成功
 *  3. 外部 API には冪等キー（listing.id + version）を渡し、再試行でも二重作成されない
 *  4. 重複統合済みの物件・重複候補が掲載中の物件は投稿不可
 */
import type { Listing, ListingStatus, Property, PropertyImage } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { ConflictError, NotFoundError, errorMessage, isRecoverable } from "@/lib/errors";
import { ACTIVE_LISTING_STATUSES, UNAVAILABLE_STATUSES } from "@/lib/labels";
import { now } from "@/server/clock";
import { generateListingContent } from "@/server/content/service";
import { recordError } from "@/server/logging/errors";
import { logExecution } from "@/server/logging/logger";
import { normalizeAddress } from "@/server/normalization/normalize";
import { getSetting } from "@/server/settings/system-settings";
import { getJimotyPublisher } from "./registry";
import type { JimotyListingPayload } from "./types";

export interface PublishStep {
  key: string;
  label: string;
  status: "done" | "failed" | "skipped";
  detail?: string;
  at: string;
}

export interface PublishOutcome {
  ok: boolean;
  listingId: string;
  status: ListingStatus;
  externalListingId: string | null;
  simulated: boolean;
  message: string;
  steps: PublishStep[];
}

type ListingWithProperty = Listing & { property: Property & { images: PropertyImage[] } };

const PUBLISHABLE_FROM: ListingStatus[] = ["DRAFT", "PREPARING", "ERROR", "DEACTIVATED"];

async function loadListing(listingId: string): Promise<ListingWithProperty> {
  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    include: { property: { include: { images: { orderBy: { sortOrder: "asc" } } } } },
  });
  if (!listing) throw new NotFoundError("掲載が見つかりません。");
  return listing;
}

/** 条件付き状態遷移。成功時は新しい version を返す。他プロセスが先に遷移させていた場合は null */
async function transition(listing: Pick<Listing, "id" | "version">, from: ListingStatus[], to: ListingStatus, data: Record<string, unknown> = {}) {
  const res = await prisma.listing.updateMany({
    where: { id: listing.id, status: { in: from }, version: listing.version },
    data: { ...data, status: to, version: { increment: 1 } },
  });
  return res.count === 1 ? listing.version + 1 : null;
}

/** 投稿可否のチェック（重複掲載の防止を含む） */
export async function assertPublishable(listing: ListingWithProperty) {
  const p = listing.property;
  if (p.duplicateOfId) {
    const primary = await prisma.property.findUnique({ where: { id: p.duplicateOfId }, select: { displayId: true } });
    throw new ConflictError(`この物件は物件ID #${primary?.displayId} と同一物件として統合済みのため投稿できません。`);
  }
  if (UNAVAILABLE_STATUSES.includes(p.recruitmentStatus)) {
    throw new ConflictError("募集が終了している物件は投稿できません。");
  }
  if (ACTIVE_LISTING_STATUSES.includes(listing.status)) {
    throw new ConflictError("この物件は既に投稿済みです（重複投稿は行いません）。");
  }
  if (!PUBLISHABLE_FROM.includes(listing.status)) {
    throw new ConflictError("この掲載は処理中のため投稿できません。");
  }
  // 信頼度の高い重複候補が既に掲載中なら投稿しない
  const candidates = await prisma.duplicateCandidate.findMany({
    where: { status: "PENDING", score: { gte: 85 }, OR: [{ propertyAId: p.id }, { propertyBId: p.id }] },
    include: {
      propertyA: { select: { id: true, displayId: true, listing: { select: { status: true } } } },
      propertyB: { select: { id: true, displayId: true, listing: { select: { status: true } } } },
    },
  });
  for (const c of candidates) {
    const other = c.propertyAId === p.id ? c.propertyB : c.propertyA;
    if (other.listing && ACTIVE_LISTING_STATUSES.includes(other.listing.status)) {
      throw new ConflictError(`重複の可能性が高い物件ID #${other.displayId} が既に掲載中です。重複候補を確認してください。`);
    }
  }
}

async function buildPayload(listing: ListingWithProperty): Promise<JimotyListingPayload> {
  const publishing = await getSetting("publishing");
  const p = listing.property;
  const addr = normalizeAddress(p.street, { prefecture: p.prefecture, city: p.city });
  const images = (listing.imageUrls.length ? listing.imageUrls : p.images.map((i) => i.url)).slice(0, publishing.maxImages);
  return {
    title: listing.title,
    body: listing.description,
    price: p.rent,
    area: addr.publicArea,
    // 位置情報は番地が特定されないよう小数第3位（約100m）に丸める
    latitude: p.latitude !== null ? Math.round(p.latitude * 1000) / 1000 : null,
    longitude: p.longitude !== null ? Math.round(p.longitude * 1000) / 1000 : null,
    imageUrls: images,
    category: "rent",
  };
}

/** 物件に掲載（下書き）が無ければ生成して返す */
export async function ensureListing(propertyId: string, userId?: string | null, jobId?: string | null): Promise<Listing> {
  const existing = await prisma.listing.findUnique({ where: { propertyId } });
  if (existing) return existing;
  return generateListingContent(propertyId, { userId, jobId });
}

/**
 * 掲載を投稿します（新規投稿・再投稿）。
 * 手順: 物件情報の準備 → タイトル生成 → 説明文生成 → 画像選択 → 位置情報の準備 → 掲載 → 掲載IDの保存 → 状態更新
 */
export async function publishListing(listingId: string, opts: { userId?: string | null; jobId?: string | null } = {}): Promise<PublishOutcome> {
  const started = Date.now();
  const steps: PublishStep[] = [];
  const step = (key: string, label: string, status: PublishStep["status"], detail?: string) =>
    steps.push({ key, label, status, detail, at: now().toISOString() });

  let listing = await loadListing(listingId);
  const isRepublish = listing.status === "DEACTIVATED" || (listing.status === "ERROR" && !!listing.publishedAt);
  await assertPublishable(listing);
  const publisher = getJimotyPublisher();

  // 1. 物件情報の準備（投稿準備中）
  const fromStatus = listing.status;
  let version = await transition(listing, PUBLISHABLE_FROM, "PREPARING", { lastError: null });
  if (version === null) throw new ConflictError("他の処理が同じ掲載を更新中です。しばらく待ってから再度お試しください。");
  step("prepare", "物件情報の準備", "done", `物件ID #${listing.property.displayId}・${listing.property.name}`);

  try {
    // 2-3. タイトル・説明文（未生成・空の場合は生成）
    listing = await loadListing(listingId);
    if (!listing.title.trim() || !listing.description.trim()) {
      await prisma.listing.update({ where: { id: listingId }, data: { status: "DRAFT", version: { increment: 1 } } });
      await generateListingContent(listing.propertyId, { userId: opts.userId, jobId: opts.jobId });
      listing = await loadListing(listingId);
      version = await transition(listing, ["DRAFT"], "PREPARING");
      if (version === null) throw new ConflictError("他の処理が同じ掲載を更新中です。");
      listing = await loadListing(listingId);
      step("title", "掲載タイトルの生成", "done", listing.title);
      step("description", "説明文の生成", "done", `${listing.description.length}文字`);
    } else {
      step("title", "掲載タイトルの生成", "done", `${listing.title}（生成済み）`);
      step("description", "説明文の生成", "done", `${listing.description.length}文字（生成済み）`);
    }

    // 4-5. 画像・位置情報
    const payload = await buildPayload(listing);
    step("images", "物件画像の選択", payload.imageUrls.length ? "done" : "failed", `${payload.imageUrls.length}枚`);
    step("location", "位置情報の準備", "done", `${payload.area}（番地は非公開）`);

    // 6. 掲載の実行（投稿中）
    version = await transition({ id: listingId, version: listing.version }, ["PREPARING"], "PUBLISHING");
    if (version === null) throw new ConflictError("他の処理が同じ掲載を更新中です。");
    const publishCount = await prisma.listingHistory.count({ where: { listingId, action: { in: ["PUBLISH", "REPUBLISH"] } } });
    const idempotencyKey = `listing:${listingId}:publish:${publishCount + 1}`;
    const result = await publisher.createListing(payload, idempotencyKey);
    step("publish", publisher.isSimulated ? "掲載の実行（模擬ジモティー）" : "ジモティーへの掲載", "done", publisher.isSimulated ? "デモ環境のため実際の投稿は行われていません" : undefined);

    // 7-8. 掲載IDの保存・状態更新
    const ts = now();
    const publishingVersion = version;
    const ok = await prisma.$transaction(async (tx) => {
      const res = await tx.listing.updateMany({
        where: { id: listingId, status: "PUBLISHING", version: publishingVersion },
        data: {
          status: "PUBLISHED",
          externalListingId: result.externalId,
          externalUrl: result.url,
          isSimulated: result.simulated,
          publishedAt: ts,
          lastSyncedAt: ts,
          deactivatedAt: null,
          lastError: null,
          version: { increment: 1 },
        },
      });
      if (res.count !== 1) return false;
      await tx.property.update({ where: { id: listing.propertyId }, data: { needsUpdate: false } });
      await tx.listingHistory.create({
        data: {
          listingId,
          action: isRepublish ? "REPUBLISH" : "PUBLISH",
          fromStatus,
          toStatus: "PUBLISHED",
          message: result.simulated
            ? `${isRepublish ? "再投稿" : "投稿"}が完了しました（模擬ジモティー・掲載ID ${result.externalId}）。`
            : `ジモティーへの${isRepublish ? "再投稿" : "投稿"}が完了しました（掲載ID ${result.externalId}）。`,
          externalListingId: result.externalId,
          isSimulated: result.simulated,
          steps: [...steps, { key: "save", label: "掲載IDの保存", status: "done", detail: result.externalId, at: ts.toISOString() }, { key: "status", label: "投稿ステータスの更新", status: "done", detail: "投稿済み", at: ts.toISOString() }] as object,
          actorId: opts.userId ?? null,
          createdAt: ts,
        },
      });
      return true;
    });
    if (!ok) throw new ConflictError("掲載の状態が変更されたため、結果を保存できませんでした。");
    step("save", "掲載IDの保存", "done", result.externalId);
    step("status", "投稿ステータスの更新", "done", "投稿済み");

    await logExecution({
      operation: "PUBLISHING",
      status: "SUCCESS",
      message: `物件ID #${listing.property.displayId} の${isRepublish ? "再投稿" : "投稿"}が完了しました。${result.simulated ? "（デモ：模擬ジモティー）" : ""}`,
      propertyId: listing.propertyId,
      jobId: opts.jobId,
      durationMs: Date.now() - started,
      metadata: { listingId, externalListingId: result.externalId, simulated: result.simulated },
    });
    return {
      ok: true,
      listingId,
      status: "PUBLISHED",
      externalListingId: result.externalId,
      simulated: result.simulated,
      message: result.simulated ? "模擬ジモティーへの投稿が完了しました（デモ環境のため実際には掲載されていません）。" : "ジモティーへの投稿が完了しました。",
      steps,
    };
  } catch (err) {
    if (err instanceof ConflictError) throw err;
    const msg = errorMessage(err);
    step("publish", "掲載の実行", "failed", msg);
    await failListing(listingId, fromStatus, isRepublish ? "REPUBLISH" : "PUBLISH", msg, steps, opts.userId);
    await recordError({
      error: err,
      operation: "PUBLISHING",
      propertyId: listing.propertyId,
      listingId,
      jobId: opts.jobId,
      retryPayload: { action: "publish", listingId },
      recoverable: isRecoverable(err),
    });
    await logExecution({
      operation: "PUBLISHING",
      status: "FAILURE",
      message: `物件ID #${listing.property.displayId} の投稿に失敗しました。`,
      propertyId: listing.propertyId,
      jobId: opts.jobId,
      durationMs: Date.now() - started,
      errorMessage: msg,
    });
    return { ok: false, listingId, status: "ERROR", externalListingId: null, simulated: publisher.isSimulated, message: `投稿に失敗しました：${msg}`, steps };
  }
}

async function failListing(listingId: string, fromStatus: ListingStatus, action: "PUBLISH" | "REPUBLISH" | "UPDATE" | "DEACTIVATE", msg: string, steps: PublishStep[] | null, userId?: string | null) {
  const ts = now();
  await prisma.listing.update({ where: { id: listingId }, data: { status: "ERROR", lastError: msg, version: { increment: 1 } } });
  await prisma.listingHistory.create({
    data: {
      listingId,
      action: "ERROR",
      fromStatus,
      toStatus: "ERROR",
      message: `${{ PUBLISH: "投稿", REPUBLISH: "再投稿", UPDATE: "掲載更新", DEACTIVATE: "掲載停止" }[action]}に失敗しました：${msg}`,
      steps: steps ? (steps as object) : undefined,
      actorId: userId ?? null,
      createdAt: ts,
    },
  });
}

/** 更新待ちの掲載をジモティーに反映します */
export async function updatePublishedListing(listingId: string, opts: { userId?: string | null; jobId?: string | null } = {}) {
  const started = Date.now();
  const listing = await loadListing(listingId);
  if (!listing.externalListingId) throw new ConflictError("まだ投稿されていない掲載です。");
  if (!["UPDATE_PENDING", "PUBLISHED", "ERROR"].includes(listing.status)) throw new ConflictError("この掲載は更新できる状態ではありません。");
  if (UNAVAILABLE_STATUSES.includes(listing.property.recruitmentStatus)) throw new ConflictError("募集終了の物件は更新ではなく停止してください。");
  const fromStatus = listing.status;
  const version = await transition(listing, ["UPDATE_PENDING", "PUBLISHED", "ERROR"], "UPDATING");
  if (version === null) throw new ConflictError("他の処理が同じ掲載を更新中です。");
  const publisher = getJimotyPublisher();
  try {
    const payload = await buildPayload(listing);
    const result = await publisher.updateListing(listing.externalListingId, payload);
    const ts = now();
    await prisma.$transaction(async (tx) => {
      await tx.listing.updateMany({ where: { id: listingId, version }, data: { status: "PUBLISHED", lastSyncedAt: ts, lastError: null, version: { increment: 1 } } });
      await tx.propertyChange.updateMany({ where: { propertyId: listing.propertyId, updateStatus: { in: ["PENDING", "UPDATING", "FAILED"] } }, data: { updateStatus: "APPLIED", appliedAt: ts } });
      await tx.property.update({ where: { id: listing.propertyId }, data: { needsUpdate: false } });
      await tx.listingHistory.create({
        data: {
          listingId,
          action: "UPDATE",
          fromStatus,
          toStatus: "PUBLISHED",
          message: result.simulated ? `掲載内容を更新しました（模擬ジモティー・掲載ID ${result.externalId}）。` : `ジモティーの掲載内容を更新しました。`,
          externalListingId: result.externalId,
          isSimulated: result.simulated,
          actorId: opts.userId ?? null,
          createdAt: ts,
        },
      });
    });
    await logExecution({
      operation: "PROPERTY_UPDATE",
      status: "SUCCESS",
      message: `物件ID #${listing.property.displayId} の掲載内容を更新しました。${result.simulated ? "（デモ：模擬ジモティー）" : ""}`,
      propertyId: listing.propertyId,
      jobId: opts.jobId,
      durationMs: Date.now() - started,
    });
    return { ok: true, message: "掲載内容を更新しました。" };
  } catch (err) {
    const msg = errorMessage(err);
    await failListing(listingId, fromStatus, "UPDATE", msg, null, opts.userId);
    await prisma.propertyChange.updateMany({ where: { propertyId: listing.propertyId, updateStatus: { in: ["PENDING", "UPDATING"] } }, data: { updateStatus: "FAILED" } });
    await recordError({ error: err, operation: "PROPERTY_UPDATE", propertyId: listing.propertyId, listingId, jobId: opts.jobId, retryPayload: { action: "update", listingId }, recoverable: isRecoverable(err) });
    await logExecution({ operation: "PROPERTY_UPDATE", status: "FAILURE", message: `物件ID #${listing.property.displayId} の掲載更新に失敗しました。`, propertyId: listing.propertyId, jobId: opts.jobId, errorMessage: msg });
    return { ok: false, message: `掲載更新に失敗しました：${msg}` };
  }
}

/** 掲載停止の予約（停止待ち）。投稿済みでない場合はそのまま停止済みにします */
export async function requestDeactivation(listingId: string, reason: string, opts: { userId?: string | null } = {}) {
  const listing = await loadListing(listingId);
  if (listing.status === "DEACTIVATED" || listing.status === "DEACTIVATE_PENDING") return listing.status;
  const ts = now();
  if (!listing.externalListingId) {
    const v = await transition(listing, [listing.status], "DEACTIVATED", { deactivatedAt: ts });
    if (v === null) throw new ConflictError("他の処理が同じ掲載を更新中です。");
    await prisma.listingHistory.create({ data: { listingId, action: "DEACTIVATE", fromStatus: listing.status, toStatus: "DEACTIVATED", message: `${reason}（未投稿のため外部への停止処理は不要）`, actorId: opts.userId ?? null, isSimulated: false, createdAt: ts } });
    return "DEACTIVATED" as const;
  }
  if (["PUBLISHING", "UPDATING"].includes(listing.status)) throw new ConflictError("掲載が処理中です。完了後に停止してください。");
  const v = await transition(listing, [listing.status], "DEACTIVATE_PENDING");
  if (v === null) throw new ConflictError("他の処理が同じ掲載を更新中です。");
  await prisma.listingHistory.create({ data: { listingId, action: "DEACTIVATE", fromStatus: listing.status, toStatus: "DEACTIVATE_PENDING", message: `停止タスクを作成しました：${reason}`, actorId: opts.userId ?? null, isSimulated: false, createdAt: ts } });
  return "DEACTIVATE_PENDING" as const;
}

/** 停止待ちの掲載をジモティー上で停止します */
export async function executeDeactivation(listingId: string, opts: { userId?: string | null; jobId?: string | null } = {}) {
  const started = Date.now();
  const listing = await loadListing(listingId);
  if (listing.status === "DEACTIVATED") return { ok: true, message: "既に停止済みです。" };
  if (listing.status !== "DEACTIVATE_PENDING" && !(listing.status === "ERROR" && listing.externalListingId)) {
    throw new ConflictError("停止待ちの掲載ではありません。");
  }
  if (!listing.externalListingId) throw new ConflictError("外部掲載IDがありません。");
  const fromStatus = listing.status;
  const publisher = getJimotyPublisher();
  try {
    const result = await publisher.deactivateListing(listing.externalListingId);
    const ts = now();
    const v = await transition(listing, [fromStatus], "DEACTIVATED", { deactivatedAt: ts, lastSyncedAt: ts, lastError: null });
    if (v === null) throw new ConflictError("他の処理が同じ掲載を更新中です。");
    // 掲載停止により、未反映の変更（募集終了など）は反映済みとする
    await prisma.propertyChange.updateMany({ where: { propertyId: listing.propertyId, updateStatus: { in: ["PENDING", "UPDATING", "FAILED"] } }, data: { updateStatus: "APPLIED", appliedAt: ts } });
    await prisma.listingHistory.create({
      data: {
        listingId,
        action: "DEACTIVATE",
        fromStatus,
        toStatus: "DEACTIVATED",
        message: result.simulated ? `掲載を停止しました（模擬ジモティー・掲載ID ${result.externalId}）。` : `ジモティーの掲載を停止しました。`,
        externalListingId: result.externalId,
        isSimulated: result.simulated,
        actorId: opts.userId ?? null,
        createdAt: ts,
      },
    });
    await logExecution({
      operation: "DEACTIVATION",
      status: "SUCCESS",
      message: `物件ID #${listing.property.displayId} の掲載を停止しました。${result.simulated ? "（デモ：模擬ジモティー）" : ""}`,
      propertyId: listing.propertyId,
      jobId: opts.jobId,
      durationMs: Date.now() - started,
    });
    return { ok: true, message: "掲載を停止しました。" };
  } catch (err) {
    if (err instanceof ConflictError) throw err;
    const msg = errorMessage(err);
    await failListing(listingId, fromStatus, "DEACTIVATE", msg, null, opts.userId);
    await recordError({ error: err, operation: "DEACTIVATION", propertyId: listing.propertyId, listingId, jobId: opts.jobId, retryPayload: { action: "deactivate", listingId }, recoverable: isRecoverable(err) });
    await logExecution({ operation: "DEACTIVATION", status: "FAILURE", message: `物件ID #${listing.property.displayId} の掲載停止に失敗しました。`, propertyId: listing.propertyId, jobId: opts.jobId, errorMessage: msg });
    return { ok: false, message: `掲載停止に失敗しました：${msg}` };
  }
}

/** 掲載状態を外部と照合します */
export async function syncListingStatus(listingId: string, opts: { userId?: string | null } = {}) {
  const listing = await loadListing(listingId);
  if (!listing.externalListingId) return { status: listing.status, external: null };
  const result = await getJimotyPublisher().getListingStatus(listing.externalListingId);
  const ts = now();
  await prisma.listing.update({ where: { id: listingId }, data: { lastSyncedAt: ts } });
  await prisma.listingHistory.create({
    data: { listingId, action: "STATUS_SYNC", fromStatus: listing.status, toStatus: listing.status, message: `掲載状態を確認しました（外部状態: ${{ active: "掲載中", closed: "停止", deleted: "削除" }[result.status]}）。`, externalListingId: result.externalId, isSimulated: result.simulated, actorId: opts.userId ?? null, createdAt: ts },
  });
  return { status: listing.status, external: result.status };
}

/** 投稿予約（投稿準備中にする）— 一括投稿ジョブで処理されます */
export async function queueForPublishing(propertyIds: string[], opts: { userId?: string | null } = {}) {
  const queued: string[] = [];
  const skipped: { propertyId: string; reason: string }[] = [];
  for (const propertyId of propertyIds) {
    try {
      const listing = await ensureListing(propertyId, opts.userId);
      const full = await loadListing(listing.id);
      await assertPublishable(full);
      if (full.status !== "PREPARING") {
        const v = await transition(full, ["DRAFT", "ERROR", "DEACTIVATED"], "PREPARING");
        if (v === null) throw new ConflictError("処理中のため予約できません。");
      }
      queued.push(listing.id);
    } catch (err) {
      skipped.push({ propertyId, reason: errorMessage(err) });
    }
  }
  return { queued, skipped };
}

/** 投稿できない理由（投稿可能なら null）。画面のボタン制御用 */
export async function getPublishBlocker(propertyId: string): Promise<string | null> {
  const property = await prisma.property.findUnique({ where: { id: propertyId }, include: { images: true, listing: true } });
  if (!property) return "物件が見つかりません。";
  const probe = { ...(property.listing ?? { id: "", status: "DRAFT" as ListingStatus }), property } as ListingWithProperty;
  try {
    await assertPublishable(probe);
  } catch (err) {
    return errorMessage(err);
  }
  const imageCount = property.listing?.imageUrls.length || property.images.length;
  if (!imageCount) return "物件画像が無いため投稿できません（1枚以上の画像が必要です）。";
  return null;
}

/** 物件から直接投稿（掲載文が未生成なら生成してから投稿） */
export async function publishProperty(propertyId: string, opts: { userId?: string | null; jobId?: string | null } = {}) {
  const listing = await ensureListing(propertyId, opts.userId, opts.jobId);
  return publishListing(listing.id, opts);
}
