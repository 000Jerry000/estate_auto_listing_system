/**
 * 取得データの登録・更新（収集・変更検知で共通利用）。
 */
import type { Prisma, Property, RecruitmentStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { RECRUITMENT_STATUS, UNAVAILABLE_STATUSES } from "@/lib/labels";
import { now } from "@/server/clock";
import { compareProperty, type FieldChange } from "@/server/changes/compare";
import { generateListingContent } from "@/server/content/service";
import { detectDuplicatesFor } from "@/server/duplicates/service";
import { logExecution } from "@/server/logging/logger";
import { getSetting } from "@/server/settings/system-settings";
import type { NormalizedProperty } from "@/server/sources/types";

function propertyData(n: NormalizedProperty) {
  return {
    sourceCode: n.sourceCode,
    sourcePropertyId: n.sourcePropertyId,
    sourceUrl: n.sourceUrl,
    managementCode: n.managementCode,
    name: n.name,
    normalizedName: n.normalizedName,
    address: n.address,
    normalizedAddress: n.normalizedAddress,
    prefecture: n.prefecture,
    city: n.city,
    street: n.street,
    latitude: n.latitude,
    longitude: n.longitude,
    rent: n.rent,
    managementFee: n.managementFee,
    deposit: n.deposit,
    keyMoney: n.keyMoney,
    floorPlan: n.floorPlan,
    buildingType: n.buildingType,
    structure: n.structure,
    builtYear: n.builtYear,
    builtMonth: n.builtMonth,
    buildingFloors: n.buildingFloors,
    floor: n.floor,
    roomNumber: n.roomNumber,
    area: n.area,
    availableDate: n.availableDate,
    availableNote: n.availableNote,
    equipment: n.equipment,
    nearestStation: n.nearestStation,
    stationLine: n.stationLine,
    walkingMinutes: n.walkingMinutes,
    description: n.description,
    sourceModifiedAt: n.sourceModifiedAt,
  } satisfies Partial<Prisma.PropertyUncheckedCreateInput>;
}

export async function createPropertyFromSource(sourceId: string, n: NormalizedProperty, opts: { jobId?: string | null } = {}) {
  const ts = now();
  const property = await prisma.$transaction(async (tx) => {
    const p = await tx.property.create({
      data: {
        ...propertyData(n),
        sourceId,
        recruitmentStatus: "AVAILABLE",
        lastSeenAt: ts,
        lastCollectedAt: ts,
        lastCheckedAt: ts,
        createdAt: ts,
        updatedAt: ts,
        images: { create: n.images.map((img, i) => ({ url: img.url, caption: img.caption, kind: img.kind, sortOrder: i, createdAt: ts })) },
      },
    });
    await tx.propertyHistory.create({
      data: {
        propertyId: p.id,
        event: "CREATED",
        message: `${n.sourceCode === "ATBB" ? "ATBB" : "ITANDI BB"} から新規取得しました（取得元ID ${n.sourcePropertyId}）。`,
        toStatus: "AVAILABLE",
        snapshot: snapshotOf(n) as Prisma.InputJsonValue,
        createdAt: ts,
      },
    });
    return p;
  });
  const dupes = await detectDuplicatesFor(property.id, { jobId: opts.jobId });
  return { property, duplicateCandidates: dupes };
}

function snapshotOf(n: NormalizedProperty) {
  return { rent: n.rent, managementFee: n.managementFee, deposit: n.deposit, keyMoney: n.keyMoney, floorPlan: n.floorPlan, equipment: n.equipment, images: n.images.length };
}

export interface ApplyResult {
  changes: FieldChange[];
  reopened: boolean;
  updateTaskCreated: boolean;
}

/**
 * 既存物件に取得データを適用します（変更検知）。
 *  1. 変更前・変更後の値を PropertyChange に保存
 *  2. 履歴を記録し「更新が必要」に設定
 *  3. 掲載中なら掲載文を再生成し、更新タスク（更新待ち）を作成
 *  4. 設定により更新タスクを即時実行
 */
export async function applyIncomingData(existing: Property, n: NormalizedProperty, opts: { jobId?: string | null } = {}): Promise<ApplyResult> {
  const images = await prisma.propertyImage.findMany({ where: { propertyId: existing.id }, orderBy: { sortOrder: "asc" } });
  const changes = compareProperty({ ...existing, imageUrls: images.map((i) => i.url) }, n);
  const ts = now();
  const reopened = existing.recruitmentStatus !== "AVAILABLE";
  const listing = await prisma.listing.findUnique({ where: { propertyId: existing.id } });
  const isLive = !!listing && ["PUBLISHED", "UPDATE_PENDING", "ERROR"].includes(listing.status) && !!listing.externalListingId;

  await prisma.$transaction(async (tx) => {
    const statusUpdate: { recruitmentStatus?: RecruitmentStatus; statusChangedAt?: Date } = {};
    if (reopened) {
      statusUpdate.recruitmentStatus = "AVAILABLE";
      statusUpdate.statusChangedAt = ts;
    }
    await tx.property.update({
      where: { id: existing.id },
      data: {
        ...(changes.length ? propertyData(n) : { sourceModifiedAt: n.sourceModifiedAt }),
        ...statusUpdate,
        missingCount: 0,
        lastSeenAt: ts,
        lastCollectedAt: ts,
        lastCheckedAt: ts,
        sourceCheckPending: false,
        ...(changes.length && isLive ? { needsUpdate: true } : {}),
        updatedAt: ts,
      },
    });
    if (changes.some((c) => c.field === "imageUrls")) {
      await tx.propertyImage.deleteMany({ where: { propertyId: existing.id } });
      await tx.propertyImage.createMany({ data: n.images.map((img, i) => ({ propertyId: existing.id, url: img.url, caption: img.caption, kind: img.kind, sortOrder: i, createdAt: ts })) });
    }
    for (const c of changes) {
      await tx.propertyChange.create({
        data: {
          propertyId: existing.id,
          field: c.field,
          fieldLabel: c.label,
          oldValue: c.oldValue,
          newValue: c.newValue,
          detectedAt: ts,
          updateStatus: isLive ? "PENDING" : "NOT_PUBLISHED",
        },
      });
    }
    if (changes.length) {
      await tx.propertyHistory.create({
        data: {
          propertyId: existing.id,
          event: "UPDATED",
          message: `取得元の情報変更を検知しました（${changes.map((c) => c.label).join("・")}）。`,
          snapshot: snapshotOf(n) as Prisma.InputJsonValue,
          createdAt: ts,
        },
      });
    }
    if (reopened) {
      await tx.propertyChange.create({
        data: { propertyId: existing.id, field: "recruitmentStatus", fieldLabel: "募集状況", oldValue: RECRUITMENT_STATUS[existing.recruitmentStatus].label, newValue: RECRUITMENT_STATUS.AVAILABLE.label, detectedAt: ts, updateStatus: "NOT_PUBLISHED" },
      });
      await tx.propertyHistory.create({
        data: {
          propertyId: existing.id,
          event: "STATUS_CHANGED",
          fromStatus: existing.recruitmentStatus,
          toStatus: "AVAILABLE",
          message: UNAVAILABLE_STATUSES.includes(existing.recruitmentStatus) ? "募集再開を検知しました。" : "取得結果に再び掲載されていることを確認しました。",
          createdAt: ts,
        },
      });
    }
  });

  for (const c of changes) {
    await logExecution({
      operation: "PROPERTY_UPDATE",
      status: "INFO",
      message: `物件ID #${existing.displayId} の${c.label}変更を検知しました（${c.field === "description" ? "内容変更" : `${c.oldValue} → ${c.newValue}`}）。`,
      propertyId: existing.id,
      source: existing.sourceCode,
      jobId: opts.jobId,
    });
  }
  if (reopened && UNAVAILABLE_STATUSES.includes(existing.recruitmentStatus)) {
    await logExecution({ operation: "MONITORING", status: "INFO", message: `物件ID #${existing.displayId} の募集再開を検知しました。`, propertyId: existing.id, source: existing.sourceCode, jobId: opts.jobId });
  }

  let updateTaskCreated = false;
  if (changes.some((c) => c.affectsListing) && listing) {
    const publishing = await getSetting("publishing");
    if (publishing.regenerateOnChange && !["PUBLISHING", "UPDATING", "DEACTIVATE_PENDING", "DEACTIVATED"].includes(listing.status)) {
      // 掲載中なら generateListingContent が「更新待ち」に遷移させる（更新タスクの作成）
      await generateListingContent(existing.id, { jobId: opts.jobId, reason: "物件情報の変更を検知したため掲載文を再生成しました" });
      updateTaskCreated = isLive;
    } else if (isLive && listing.status === "PUBLISHED") {
      await prisma.listing.update({ where: { id: listing.id }, data: { status: "UPDATE_PENDING", version: { increment: 1 } } });
      await prisma.listingHistory.create({ data: { listingId: listing.id, action: "UPDATE", fromStatus: "PUBLISHED", toStatus: "UPDATE_PENDING", message: "物件情報の変更を検知したため更新タスクを作成しました。", isSimulated: false, createdAt: now() } });
      updateTaskCreated = true;
    }
    if (updateTaskCreated) {
      await logExecution({ operation: "PROPERTY_UPDATE", status: "INFO", message: `物件ID #${existing.displayId} の掲載更新タスクを作成しました。`, propertyId: existing.id, jobId: opts.jobId });
    }
  }
  return { changes, reopened, updateTaskCreated };
}
