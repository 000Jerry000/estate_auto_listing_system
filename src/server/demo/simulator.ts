/**
 * 模擬 ATBB / ITANDI BB プラットフォーム。
 * 外部プラットフォーム上のデータを DemoSourceRecord テーブルで再現し、
 * デモ操作（賃料変更・募集終了など）を「取得元側の変更」として反映します。
 */
import type { Prisma } from "@/generated/prisma/client";
import type { DemoSourceStatus, SourceCode } from "@/generated/prisma/enums";
import { prisma } from "@/lib/db";
import { NotFoundError } from "@/lib/errors";
import { now } from "@/server/clock";
import { BUILDINGS, createRng, generateRoom, toAtbbRaw, toItandiRaw, type AtbbRaw, type ItandiRaw } from "./catalog";

export async function listReleasedRecords(source: SourceCode) {
  return prisma.demoSourceRecord.findMany({
    where: { source, released: true },
    orderBy: { releaseSeq: "asc" },
  });
}

export async function getRecord(source: SourceCode, externalId: string) {
  return prisma.demoSourceRecord.findUnique({ where: { source_externalId: { source, externalId } } });
}

/**
 * 新着物件の公開（模擬プラットフォーム上の市場活動）。
 * 未公開の物件を releaseSeq 順に公開し、在庫がなければ新たに生成します。
 */
export async function releaseNewArrivals(source: SourceCode, count: number): Promise<number> {
  if (count <= 0) return 0;
  const pending = await prisma.demoSourceRecord.findMany({
    where: { source, released: false },
    orderBy: { releaseSeq: "asc" },
    take: count,
    select: { id: true },
  });
  const ts = now();
  for (const p of pending) {
    const row = await prisma.demoSourceRecord.findUniqueOrThrow({ where: { id: p.id } });
    const raw = structuredClone(row.raw) as unknown as AtbbRaw | ItandiRaw;
    stampModified(source, raw, ts);
    await prisma.demoSourceRecord.update({ where: { id: p.id }, data: { released: true, raw: raw as unknown as Prisma.InputJsonValue, updatedAt: ts } });
  }
  let created = 0;
  const shortage = count - pending.length;
  if (shortage > 0) {
    const total = await prisma.demoSourceRecord.count({ where: { source } });
    const rng = createRng(total * 7919 + (source === "ATBB" ? 1 : 2));
    for (let i = 0; i < shortage; i++) {
      const building = rng.pick(BUILDINGS);
      const room = generateRoom(building, rng, { roomIndex: 10 + ((total + i) % 80) });
      const externalId = source === "ATBB" ? `AT-${200000 + total + i}` : `it_${300000 + (total + i) * 3}`;
      const raw = source === "ATBB" ? toAtbbRaw(room, externalId, rng) : toItandiRaw(room, externalId, rng);
      stampModified(source, raw, ts);
      await prisma.demoSourceRecord.create({
        data: { source, externalId, raw: raw as unknown as Prisma.InputJsonValue, released: true, releaseSeq: 100000 + total + i, createdAt: ts, updatedAt: ts },
      });
      created++;
    }
  }
  return pending.length + created;
}

function stampModified(source: SourceCode, raw: AtbbRaw | ItandiRaw, ts: Date) {
  if (source === "ATBB") {
    const jst = new Date(ts.getTime() + 9 * 3600_000);
    (raw as AtbbRaw).koshinbi = `${jst.getUTCFullYear()}/${String(jst.getUTCMonth() + 1).padStart(2, "0")}/${String(jst.getUTCDate()).padStart(2, "0")} ${String(jst.getUTCHours()).padStart(2, "0")}:${String(jst.getUTCMinutes()).padStart(2, "0")}:${String(jst.getUTCSeconds()).padStart(2, "0")}`;
  } else {
    (raw as ItandiRaw).updated_at = ts.toISOString();
  }
}

export interface SourceRecordPatch {
  rent?: number;
  managementFee?: number;
  status?: DemoSourceStatus;
}

/** 取得元側の物件情報を変更します（デモ操作: 賃料変更・募集終了など） */
export async function updateSourceRecord(source: SourceCode, externalId: string, patch: SourceRecordPatch) {
  const record = await getRecord(source, externalId);
  if (!record) throw new NotFoundError("取得元の物件データが見つかりません。");
  const raw = structuredClone(record.raw) as unknown as AtbbRaw | ItandiRaw;
  const ts = now();
  if (source === "ATBB") {
    const r = raw as AtbbRaw;
    if (patch.rent !== undefined) {
      const man = patch.rent / 10000;
      r.chinryo = Number.isInteger(man) ? `${man}万円` : `${patch.rent.toLocaleString("ja-JP")}円`;
    }
    if (patch.managementFee !== undefined) r.kanrihi = patch.managementFee > 0 ? `${patch.managementFee.toLocaleString("ja-JP")}円` : "なし";
  } else {
    const r = raw as ItandiRaw;
    if (patch.rent !== undefined) {
      const depMonths = r.price.rent > 0 ? r.price.deposit / r.price.rent : 0;
      const keyMonths = r.price.rent > 0 ? r.price.key_money / r.price.rent : 0;
      r.price.rent = patch.rent;
      r.price.deposit = Math.round(patch.rent * depMonths);
      r.price.key_money = Math.round(patch.rent * keyMonths);
    }
    if (patch.managementFee !== undefined) r.price.management_fee = patch.managementFee;
  }
  stampModified(source, raw, ts);
  return prisma.demoSourceRecord.update({
    where: { id: record.id },
    data: {
      raw: raw as unknown as Prisma.InputJsonValue,
      status: patch.status ?? record.status,
      updatedAt: ts,
    },
  });
}

export function rawSummary(source: SourceCode, raw: unknown) {
  if (source === "ATBB") {
    const r = raw as AtbbRaw;
    return { name: r.tatemonoMei, room: r.heyaNo, address: r.shozaichi, rent: r.chinryo, floorPlan: r.madori, imageCount: r.gazo.length };
  }
  const r = raw as ItandiRaw;
  return {
    name: r.building.name,
    room: r.room.number,
    address: `${r.address.prefecture}${r.address.city}${r.address.line}`,
    rent: `${r.price.rent.toLocaleString("ja-JP")}円`,
    floorPlan: r.room.layout,
    imageCount: r.photos.length,
  };
}

export function rawRent(source: SourceCode, raw: unknown): number {
  if (source === "ITANDI") return (raw as ItandiRaw).price.rent;
  const s = (raw as AtbbRaw).chinryo.normalize("NFKC").replace(/,/g, "");
  const man = s.match(/([\d.]+)万/);
  if (man) return Math.round(Number(man[1]) * 10000);
  return Number(s.replace(/[^\d]/g, ""));
}

/** 生データに記録された更新日時（取得元が返す「最終更新日」） */
export function rawModifiedAt(source: SourceCode, raw: unknown): Date | null {
  if (source === "ITANDI") {
    const v = (raw as ItandiRaw).updated_at;
    return v ? new Date(v) : null;
  }
  const v = (raw as AtbbRaw).koshinbi;
  if (!v) return null;
  const d = new Date(`${v.replace(/\//g, "-").replace(" ", "T")}+09:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}
