/**
 * デモデータの生成。
 * 実際のサービス（収集・正規化・重複検知・掲載文生成・投稿・変更検知・監視・停止）を
 * 過去14日分の時刻で順に実行し、整合性のある履歴・ログ・統計を作成します。
 */
import bcrypt from "bcryptjs";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { advanceClock, setClock } from "@/server/clock";
import { generateListingContent } from "@/server/content/service";
import { resolveDuplicate } from "@/server/duplicates/service";
import { ensureAutomationSettings } from "@/server/jobs/scheduler";
import { runJobNow } from "@/server/jobs/queue";
import { publishListing, queueForPublishing } from "@/server/publishing/service";
import { updateSetting } from "@/server/settings/system-settings";
import { generateDemoPool, type AtbbRaw, type ItandiRaw } from "./catalog";
import { rawRent, updateSourceRecord } from "./simulator";
import { DEFAULT_TEMPLATE } from "@/server/templates/service";

const HOUR = 3600_000;
const DAY = 24 * HOUR;

export interface SeedOptions {
  adminEmail: string;
  adminPassword: string;
  days?: number;
  log?: (msg: string) => void;
}

export async function seedDemo(opts: SeedOptions) {
  const log = opts.log ?? (() => {});
  const days = opts.days ?? 14;
  process.env.DEMO_LATENCY_MS = "0";

  // --- ユーザー ---------------------------------------------------------
  const users = [
    { email: opts.adminEmail, name: "管理者", role: "ADMIN" as const, password: opts.adminPassword },
    { email: "operator@tadaheya.jp", name: "運用担当 佐藤", role: "OPERATOR" as const, password: "Operator!2026" },
    { email: "viewer@tadaheya.jp", name: "閲覧ユーザー 田中", role: "VIEWER" as const, password: "Viewer!2026" },
  ];
  const userIds: Record<string, string> = {};
  for (const u of users) {
    const passwordHash = await bcrypt.hash(u.password, 12);
    const row = await prisma.user.upsert({
      where: { email: u.email },
      create: { email: u.email, name: u.name, role: u.role, passwordHash },
      update: {},
    });
    userIds[u.role] = row.id;
  }
  log("ユーザーを作成しました");

  if ((await prisma.property.count()) > 0) {
    log("既に物件データが存在するため、デモデータの生成をスキップしました（初期化する場合は npm run db:reset）");
    return { skipped: true };
  }

  // 中断されたシード実行の残りを片付ける（物件が0件の場合のみ）
  await prisma.collectionRun.deleteMany();
  await prisma.executionLog.deleteMany();
  await prisma.errorLog.deleteMany();
  await prisma.automationJob.deleteMany();
  await prisma.demoSourceRecord.deleteMany();
  await prisma.demoJimotyListing.deleteMany();
  await prisma.listingTemplate.deleteMany();

  // --- 基本設定 ---------------------------------------------------------
  for (const code of ["ATBB", "ITANDI"] as const) {
    await prisma.propertySource.upsert({
      where: { code },
      create: {
        code,
        name: code === "ATBB" ? "ATBB" : "ITANDI BB",
        description: code === "ATBB" ? "アットホーム株式会社の不動産業者間サイト（デモでは模擬データ）" : "イタンジ株式会社の不動産業者間サイト（デモでは模擬データ）",
      },
      update: {},
    });
  }
  await prisma.listingTemplate.create({ data: { ...DEFAULT_TEMPLATE, isDefault: true } });
  await prisma.listingTemplate.create({
    data: {
      name: "賃料重視（シンプル）",
      description: "賃料・駅徒歩をタイトルに出し、本文は要点のみの短い構成です。",
      titleTemplate: "【{{rent_man}}】{{floor_plan}}{{#if nearest_station}}・{{nearest_station}}駅徒歩{{walking_minutes}}分{{/if}}｜{{property_name}}",
      descriptionTemplate: "{{description}}\n\n{{property_details}}\n\n{{cta}}",
      sectionOrder: ["conditions", "access", "highlights"],
      contactInfo: DEFAULT_TEMPLATE.contactInfo,
      callToAction: "ご質問はメッセージでお気軽にどうぞ。",
    },
  });
  await prisma.listingTemplate.create({
    data: {
      name: "設備アピール",
      description: "設備・仕様を本文の先頭に配置する構成です。設備が充実した物件向け。",
      titleTemplate: "{{title}}",
      descriptionTemplate: "{{description}}\n\n{{property_details}}\n\n{{contact}}\n{{cta}}",
      sectionOrder: ["equipment", "highlights", "conditions", "access", "overview"],
      contactInfo: DEFAULT_TEMPLATE.contactInfo,
      callToAction: "設備の詳細や写真の追加をご希望の方はお問い合わせください。",
    },
  });
  await updateSetting("demo", { arrivalsPerCollection: 3, failNextPublishCount: 0, latencyMs: 120 });
  await updateSetting("monitoring", {});
  await updateSetting("publishing", {});
  await updateSetting("ai", {});
  log("取得元・テンプレート・設定を作成しました");

  // --- 模擬プラットフォームの在庫 -------------------------------------------
  const realNow = Date.now();
  const base = realNow - 3 * HOUR; // 当日の処理は現在時刻の3時間前から開始
  const startTs = new Date(base - (days + 1) * DAY);
  const pool = generateDemoPool();
  for (const [i, rec] of pool.entries()) {
    const raw = structuredClone(rec.raw) as AtbbRaw | ItandiRaw;
    stamp(rec.source, raw, startTs);
    await prisma.demoSourceRecord.create({
      data: { source: rec.source, externalId: rec.externalId, raw: raw as unknown as Prisma.InputJsonValue, released: false, releaseSeq: i, createdAt: startTs, updatedAt: startTs },
    });
  }
  log(`模擬プラットフォームに${pool.length}件の物件データを用意しました`);

  await ensureAutomationSettings();

  // --- 日次シミュレーション -------------------------------------------------
  const arrivals = {
    ATBB: [4, 3, 2, 3, 2, 3, 2, 2, 3, 2, 2, 3, 2, 3],
    ITANDI: [3, 2, 2, 2, 1, 2, 2, 2, 1, 2, 2, 2, 2, 2],
  };
  const publishPerDay = [2, 3, 2, 3, 2, 2, 3, 2, 2, 3, 2, 2, 2, 1];
  const operator = userIds.OPERATOR;
  const admin = userIds.ADMIN;

  for (let d = days - 1; d >= 0; d--) {
    const idx = days - 1 - d;
    setClock(new Date(base - d * DAY));
    const dayLabel = d === 0 ? "本日" : `${d}日前`;

    // 物件収集（スケジュール実行）
    await updateSetting("demo", { arrivalsPerCollection: arrivals.ATBB[idx % 14] });
    await runJobNow("COLLECT_ATBB", { trigger: "SCHEDULE" });
    advanceClock(7 * 60_000);
    await updateSetting("demo", { arrivalsPerCollection: arrivals.ITANDI[idx % 14] });
    await runJobNow("COLLECT_ITANDI", { trigger: "SCHEDULE" });
    advanceClock(12 * 60_000);

    // シナリオ別のイベント
    if (d === 7) {
      await runJobNow("DETECT_DUPLICATES", { trigger: "SCHEDULE", payload: { full: true } });
      advanceClock(5 * 60_000);
    }
    if (d === 5) {
      // 管理者が信頼度の高い重複候補を1件統合
      const cand = await prisma.duplicateCandidate.findFirst({ where: { status: "PENDING", confidence: "HIGH" }, orderBy: { createdAt: "asc" } });
      if (cand) await resolveDuplicate(cand.id, "merge", { primaryId: cand.propertyAId, userId: admin });
      advanceClock(3 * 60_000);
    }

    // エラー処理のデモ: 模擬ジモティーのタイムアウト（再試行可能なエラー）
    if (d === 4) await updateSetting("demo", { failNextPublishCount: 1 });

    // 掲載文生成・投稿（運用担当の操作）
    const count = publishPerDay[idx % 14];
    if (d % 3 === 1) {
      const candidates = await pickPublishable(count);
      await queueForPublishing(candidates, { userId: operator });
      advanceClock(2 * 60_000);
      await runJobNow("PUBLISH_LISTINGS", { trigger: "SCHEDULE" });
    } else {
      for (const propertyId of await pickPublishable(count)) {
        const listing = await generateListingContent(propertyId, { userId: operator });
        advanceClock(3 * 60_000);
        await publishListing(listing.id, { userId: operator }).catch(() => null);
        advanceClock(4 * 60_000);
      }
    }

    if (d === 4) {
      // 画像のない物件の投稿（入力検証エラー・再試行不可）
      const noImage = await prisma.property.findFirst({ where: { images: { none: {} }, listing: { is: null }, recruitmentStatus: "AVAILABLE" } });
      if (noImage) {
        const l = await generateListingContent(noImage.id, { userId: operator });
        await publishListing(l.id, { userId: operator }).catch(() => null);
      }
      await updateSetting("demo", { failNextPublishCount: 0 });
    }

    // 取得元での賃料変更（翌日の収集で検知）
    if (d === 10 || d === 3 || d === 1) {
      const n = d === 10 ? 2 : 1;
      for (const rec of await pickPublishedSourceRecords(n, d === 1 ? "ITANDI" : "ATBB")) {
        const rent = rawRent(rec.source, rec.raw);
        await updateSourceRecord(rec.source, rec.externalId, { rent: rent - (d === 1 ? 3000 : 5000) });
      }
    }
    // 変更検知で作成された更新タスクを実行（直近の1件は「更新待ち」のまま残す）
    if (d === 9 || d === 2) {
      await runJobNow("UPDATE_LISTINGS", { trigger: "MANUAL", userId: operator });
    }

    // 取得元での募集終了・成約
    if (d === 7) {
      const recs = await pickPublishedSourceRecords(2, "ATBB");
      if (recs[0]) await updateSourceRecord(recs[0].source, recs[0].externalId, { status: "ENDED" });
      if (recs[1]) await updateSourceRecord(recs[1].source, recs[1].externalId, { status: "CONTRACTED" });
    }
    if (d === 2) {
      const recs = await pickPublishedSourceRecords(1, "ITANDI");
      if (recs[0]) await updateSourceRecord(recs[0].source, recs[0].externalId, { status: "DELETED" });
    }
    if (d === 0) {
      const recs = await pickPublishedSourceRecords(1, "ITANDI");
      if (recs[0]) await updateSourceRecord(recs[0].source, recs[0].externalId, { status: "CONTRACTED" });
    }

    // 募集状況の監視（2日ごと＋本日）
    if (d % 2 === 1 || d === 0) {
      advanceClock(30 * 60_000);
      await runJobNow("MONITOR_AVAILABILITY", { trigger: "SCHEDULE" });
      if (d === 7 || d === 5) await runJobNow("DEACTIVATE_LISTINGS", { trigger: "MANUAL", userId: operator });
    }
    if (d === 0) {
      // 午後の収集で一覧から消えた物件 →「要確認」（即座に募集終了とはしない）
      const recs = await pickPublishedSourceRecords(1, "ATBB");
      if (recs[0]) await updateSourceRecord(recs[0].source, recs[0].externalId, { status: "DELETED" });
      advanceClock(60 * 60_000);
      await updateSetting("demo", { arrivalsPerCollection: 0 });
      await runJobNow("COLLECT_ATBB", { trigger: "SCHEDULE" });
    }
    log(`${dayLabel}のシミュレーションが完了しました`);
  }

  // --- 仕上げ ---------------------------------------------------------------
  setClock(null);
  await prisma.$executeRaw`UPDATE "Property" SET "updatedAt" = GREATEST("createdAt", COALESCE("lastCollectedAt", "createdAt"), COALESCE("statusChangedAt", "createdAt"))`;
  await prisma.$executeRaw`UPDATE "Listing" SET "updatedAt" = COALESCE((SELECT MAX(h."createdAt") FROM "ListingHistory" h WHERE h."listingId" = "Listing"."id"), "Listing"."createdAt")`;
  await prisma.$executeRaw`UPDATE "DuplicateCandidate" SET "updatedAt" = "createdAt" WHERE "status" = 'PENDING'`;
  const settings = await prisma.automationSetting.findMany();
  for (const s of settings) {
    await prisma.automationSetting.update({
      where: { id: s.id },
      data: { nextRunAt: s.enabled && s.triggerMode === "INTERVAL" ? new Date(realNow + s.intervalMinutes * 60_000) : null, lockedBy: null, lockedUntil: null },
    });
  }
  await updateSetting("demo", { arrivalsPerCollection: 5, failNextPublishCount: 0, latencyMs: 120 });
  delete process.env.DEMO_LATENCY_MS;

  const summary = {
    properties: await prisma.property.count(),
    listings: await prisma.listing.count({ where: { status: "PUBLISHED" } }),
    duplicates: await prisma.duplicateCandidate.count({ where: { status: "PENDING" } }),
    changes: await prisma.propertyChange.count(),
    errors: await prisma.errorLog.count(),
    jobs: await prisma.automationJob.count(),
  };
  log(`物件${summary.properties}件・投稿済み${summary.listings}件・重複候補${summary.duplicates}件・変更履歴${summary.changes}件・エラー${summary.errors}件・ジョブ${summary.jobs}件`);
  return { skipped: false, summary };
}

function stamp(source: "ATBB" | "ITANDI", raw: AtbbRaw | ItandiRaw, ts: Date) {
  if (source === "ITANDI") {
    (raw as ItandiRaw).updated_at = ts.toISOString();
  } else {
    const jst = new Date(ts.getTime() + 9 * HOUR);
    const p = (n: number) => String(n).padStart(2, "0");
    (raw as AtbbRaw).koshinbi = `${jst.getUTCFullYear()}/${p(jst.getUTCMonth() + 1)}/${p(jst.getUTCDate())} ${p(jst.getUTCHours())}:${p(jst.getUTCMinutes())}:${p(jst.getUTCSeconds())}`;
  }
}

/** 投稿候補: 募集中・未掲載・画像あり・重複統合されていない・重複候補（未判定）がない物件 */
async function pickPublishable(count: number): Promise<string[]> {
  const rows = await prisma.property.findMany({
    where: {
      recruitmentStatus: "AVAILABLE",
      duplicateOfId: null,
      listing: { is: null },
      images: { some: {} },
      duplicateCandidatesA: { none: { status: "PENDING" } },
      duplicateCandidatesB: { none: { status: "PENDING" } },
    },
    orderBy: { createdAt: "asc" },
    take: count,
    select: { id: true },
  });
  return rows.map((r) => r.id);
}

async function pickPublishedSourceRecords(count: number, source: "ATBB" | "ITANDI") {
  const listings = await prisma.listing.findMany({
    where: { status: "PUBLISHED", property: { sourceCode: source, recruitmentStatus: "AVAILABLE" } },
    include: { property: { select: { sourcePropertyId: true } } },
    orderBy: { publishedAt: "asc" },
    take: count,
  });
  const recs = await prisma.demoSourceRecord.findMany({ where: { source, externalId: { in: listings.map((l) => l.property.sourcePropertyId) }, status: "ACTIVE" } });
  return recs;
}
