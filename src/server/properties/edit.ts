import { z } from "zod";
import { prisma } from "@/lib/db";
import { NotFoundError } from "@/lib/errors";
import { now } from "@/server/clock";
import { compareProperty } from "@/server/changes/compare";
import { generateListingContent } from "@/server/content/service";
import { normalizeEquipment, normalizeFloorPlan } from "@/server/normalization/normalize";
import { audit } from "@/server/logging/audit";
import { logExecution } from "@/server/logging/logger";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v ? v : null));

export const propertyEditSchema = z.object({
  name: z.string().trim().min(1, "物件名を入力してください").max(100),
  rent: z.number().int().min(1000, "賃料が不正です").max(10_000_000),
  managementFee: z.number().int().min(0).max(1_000_000),
  deposit: z.number().int().min(0).max(10_000_000),
  keyMoney: z.number().int().min(0).max(10_000_000),
  floorPlan: z
    .string()
    .trim()
    .min(1)
    .max(10)
    .transform(normalizeFloorPlan)
    .refine((v) => /^\d(S)?(L?D?K|R)$/.test(v), "間取りの形式が不正です"),
  area: z.number().min(5, "専有面積が不正です").max(1000),
  availableNote: optionalText(50),
  nearestStation: optionalText(50),
  walkingMinutes: z.number().int().min(0).max(120).nullish().transform((v) => v ?? null),
  equipment: z.array(z.string().trim().min(1).max(40)).max(60).transform((v) => normalizeEquipment(v)),
  description: optionalText(2000),
});
export type PropertyEdit = z.infer<typeof propertyEditSchema>;

const EXTRA_FIELDS: { field: "name" | "area" | "nearestStation" | "walkingMinutes" | "availableNote"; label: string; fmt?: (v: unknown) => string }[] = [
  { field: "name", label: "物件名" },
  { field: "area", label: "専有面積", fmt: (v) => `${v}㎡` },
  { field: "nearestStation", label: "最寄駅" },
  { field: "walkingMinutes", label: "駅徒歩", fmt: (v) => `${v}分` },
  { field: "availableNote", label: "入居時期" },
];

/** 管理画面からの物件情報の手動編集（変更履歴を記録し、掲載中なら掲載文を再生成して更新待ちにする） */
export async function editProperty(id: string, input: PropertyEdit, opts: { userId: string; ip?: string | null }) {
  const property = await prisma.property.findUnique({ where: { id }, include: { images: { orderBy: { sortOrder: "asc" } }, listing: true } });
  if (!property) throw new NotFoundError("物件が見つかりません。");
  const ts = now();
  const imgs = property.images.map((i) => ({ url: i.url, caption: i.caption, kind: i.kind }));
  const changes: { field: string; label: string; oldValue: string | null; newValue: string | null }[] = compareProperty(
    { ...property, imageUrls: property.images.map((i) => i.url) },
    { ...input, images: imgs as never },
  );
  for (const f of EXTRA_FIELDS) {
    const before = property[f.field];
    const after = input[f.field];
    if ((before ?? null) !== (after ?? null)) {
      const show = (v: unknown) => (v === null || v === undefined || v === "" ? null : f.fmt ? f.fmt(v) : String(v));
      changes.push({ field: f.field, label: f.label, oldValue: show(before), newValue: show(after) });
    }
  }
  if (!changes.length) return { changed: 0, message: "変更はありませんでした。" };

  const live = !!property.listing?.externalListingId && ["PUBLISHED", "UPDATE_PENDING", "ERROR"].includes(property.listing.status);
  await prisma.$transaction(async (tx) => {
    await tx.property.update({ where: { id }, data: { ...input, needsUpdate: live ? true : property.needsUpdate } });
    await tx.propertyChange.createMany({
      data: changes.map((c) => ({ propertyId: id, field: c.field, fieldLabel: c.label, oldValue: c.oldValue, newValue: c.newValue, detectedAt: ts, updateStatus: live ? ("PENDING" as const) : ("NOT_PUBLISHED" as const) })),
    });
    await tx.propertyHistory.create({ data: { propertyId: id, event: "EDITED", message: `管理画面で物件情報を編集しました（${changes.map((c) => c.label).join("・")}）。`, createdAt: ts } });
  });
  await audit({ userId: opts.userId, action: "property.edit", entityType: "Property", entityId: id, details: { fields: changes.map((c) => c.field) }, ipAddress: opts.ip });
  await logExecution({ operation: "PROPERTY_UPDATE", status: "SUCCESS", message: `物件ID #${property.displayId} の物件情報を手動で編集しました（${changes.map((c) => c.label).join("・")}）。`, propertyId: id });

  let regenerated = false;
  if (property.listing && !["PUBLISHING", "UPDATING", "DEACTIVATE_PENDING", "DEACTIVATED"].includes(property.listing.status)) {
    await generateListingContent(id, { userId: opts.userId, reason: "物件情報の編集に合わせて掲載文を再生成しました" });
    regenerated = true;
  }
  return {
    changed: changes.length,
    message: `物件情報を保存しました（${changes.length}件の変更）。${regenerated ? (live ? "掲載文を再生成し、掲載は「更新待ち」になりました。" : "掲載文を再生成しました。") : ""}`,
  };
}
