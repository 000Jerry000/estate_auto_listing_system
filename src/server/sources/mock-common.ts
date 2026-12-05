import type { SourceCode } from "@/generated/prisma/enums";
import { prisma } from "@/lib/db";
import { sleep } from "@/lib/utils";
import { getSetting } from "@/server/settings/system-settings";
import { rawModifiedAt, releaseNewArrivals } from "@/server/demo/simulator";
import type { AvailabilityResult, RawPropertyDetail, SourceListItem } from "./types";

export async function mockLatency(multiplier = 1) {
  const env = process.env.DEMO_LATENCY_MS;
  const ms = env !== undefined ? Number(env) : (await getSetting("demo")).latencyMs;
  if (ms > 0) await sleep(ms * multiplier);
}

/**
 * 模擬プラットフォームの募集中物件一覧。
 * 取得のたびに模擬市場で新着物件が公開されます（デモ設定「1回の取得での新着件数」）。
 */
export async function mockList(source: SourceCode): Promise<SourceListItem[]> {
  const demo = await getSetting("demo");
  if (process.env.DEMO_DISABLE_ARRIVALS !== "1") await releaseNewArrivals(source, demo.arrivalsPerCollection);
  await mockLatency(2);
  const rows = await prisma.demoSourceRecord.findMany({
    where: { source, released: true, status: "ACTIVE" },
    select: { externalId: true, raw: true },
    orderBy: { releaseSeq: "asc" },
  });
  return rows.map((r) => ({ externalId: r.externalId, modifiedAt: rawModifiedAt(source, r.raw) }));
}

export async function mockDetail(source: SourceCode, externalId: string): Promise<RawPropertyDetail | null> {
  await mockLatency(0.3);
  const row = await prisma.demoSourceRecord.findUnique({ where: { source_externalId: { source, externalId } } });
  if (!row || !row.released || row.status === "DELETED") return null;
  return { externalId, raw: row.raw };
}

const EVIDENCE: Record<string, AvailabilityResult> = {
  ACTIVE: { state: "AVAILABLE", evidence: "物件詳細の掲載状態が「募集中」" },
  ENDED: { state: "ENDED", evidence: "物件詳細の掲載状態が「募集終了」" },
  CONTRACTED: { state: "CONTRACTED", evidence: "物件詳細の掲載状態が「成約済」" },
  DELISTED: { state: "DELISTED", evidence: "物件詳細の掲載状態が「掲載終了」" },
};

export async function mockAvailability(source: SourceCode, externalId: string): Promise<AvailabilityResult> {
  await mockLatency(0.3);
  const row = await prisma.demoSourceRecord.findUnique({ where: { source_externalId: { source, externalId } } });
  if (!row || !row.released || row.status === "DELETED") {
    return { state: "NOT_FOUND", evidence: "物件詳細が取得できません（404 / 該当物件なし）" };
  }
  return EVIDENCE[row.status];
}
