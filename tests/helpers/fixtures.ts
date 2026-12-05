import bcrypt from "bcryptjs";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { setClock } from "@/server/clock";
import { setJobDriver } from "@/server/jobs/driver";
import { ensureAutomationSettings } from "@/server/jobs/scheduler";
import { DEFAULT_TEMPLATE } from "@/server/templates/service";
import { updateSetting } from "@/server/settings/system-settings";
import { generateDemoPool } from "@/server/demo/catalog";
import { testDatabaseUrl, truncateAll } from "./test-db";

/** テストDBを空にし、最小限の初期データ（ユーザー・取得元・テンプレート・模擬在庫）を投入 */
export async function resetWorld(opts: { pool?: boolean } = {}) {
  setClock(null);
  // ジョブはテスト内で明示的に実行する（自動実行しない）
  setJobDriver({ name: "inline", dispatch: async () => {} });
  await truncateAll(testDatabaseUrl("test"));
  const hash = await bcrypt.hash("Password123", 4);
  const [admin, operator, viewer] = await Promise.all([
    prisma.user.create({ data: { email: "admin@test.jp", name: "管理者", role: "ADMIN", passwordHash: hash } }),
    prisma.user.create({ data: { email: "op@test.jp", name: "運用", role: "OPERATOR", passwordHash: hash } }),
    prisma.user.create({ data: { email: "viewer@test.jp", name: "閲覧", role: "VIEWER", passwordHash: hash } }),
  ]);
  await prisma.propertySource.createMany({
    data: [
      { code: "ATBB", name: "ATBB", description: "テスト用" },
      { code: "ITANDI", name: "ITANDI BB", description: "テスト用" },
    ],
  });
  await prisma.listingTemplate.create({ data: { ...DEFAULT_TEMPLATE, isDefault: true } });
  await ensureAutomationSettings();
  await updateSetting("demo", { arrivalsPerCollection: 0, failNextPublishCount: 0, latencyMs: 0 });
  if (opts.pool !== false) await loadPool(8);
  return { admin, operator, viewer };
}

/** 模擬プラットフォームに物件を公開状態で登録（各取得元 先頭 n 件） */
export async function loadPool(perSource: number) {
  const pool = generateDemoPool();
  const pick = [...pool.filter((r) => r.source === "ATBB").slice(0, perSource), ...pool.filter((r) => r.source === "ITANDI").slice(0, perSource)];
  await prisma.demoSourceRecord.createMany({
    data: pick.map((r, i) => ({ source: r.source, externalId: r.externalId, raw: r.raw as unknown as Prisma.InputJsonValue, released: true, releaseSeq: i })),
  });
  return pick;
}
