/**
 * テスト用データベースの準備スクリプト。
 *   npx tsx scripts/test-db.ts e2e --seed   # E2E 用DBを作成・初期化し、デモデータを投入
 */
import "dotenv/config";
import { prepareTestDatabase, testDatabaseUrl } from "../tests/helpers/test-db";

async function main() {
  const kind = process.argv[2] === "e2e" ? "e2e" : "test";
  const url = testDatabaseUrl(kind);
  await prepareTestDatabase(url);
  console.log(`[test-db] ${kind} データベースを初期化しました`);
  if (process.argv.includes("--seed")) {
    process.env.DATABASE_URL = url;
    process.env.SILENT_LOGS = "1";
    const { seedDemo } = await import("../src/server/demo/seed");
    const { disconnectPrisma } = await import("../src/lib/db");
    await seedDemo({ adminEmail: process.env.SEED_ADMIN_EMAIL ?? "admin@tadaheya.jp", adminPassword: process.env.SEED_ADMIN_PASSWORD ?? "Tadaheya!2026" });
    await disconnectPrisma();
    console.log("[test-db] デモデータを投入しました");
  }
}

main().catch((err) => {
  console.error("[test-db] 失敗しました:", err);
  process.exitCode = 1;
});
