/**
 * Vercel のビルド時にデータベースのマイグレーションを適用します（npm run vercel-build から実行）。
 *  - 本番デプロイ（VERCEL_ENV=production）のみ実行。プレビューでは実行しません。
 *  - MIGRATE_ON_BUILD=true で常に実行、false で常にスキップ。
 * 直接接続（DATABASE_URL_UNPOOLED）があればそれを使用します（prisma.config.ts）。
 */
import { execSync } from "node:child_process";

const vercelEnv = process.env.VERCEL_ENV ?? "local";
const flag = process.env.MIGRATE_ON_BUILD;
const shouldRun = flag === "true" || (flag !== "false" && vercelEnv === "production");

if (!shouldRun) {
  console.log(`[migrate] スキップしました（VERCEL_ENV=${vercelEnv}）。 Skipped migrations for this environment.`);
  process.exit(0);
}

if (!process.env.DATABASE_URL && !process.env.DATABASE_URL_UNPOOLED && !process.env.DIRECT_DATABASE_URL) {
  console.error(
    "[migrate] DATABASE_URL が設定されていません。Vercel の Storage から Neon（Postgres）を接続し、再デプロイしてください。\n" +
      "[migrate] DATABASE_URL is not set. Connect a Neon (Postgres) database in Vercel → Storage, then redeploy.",
  );
  process.exit(1);
}

console.log("[migrate] prisma migrate deploy を実行します…");
execSync("npx prisma migrate deploy", { stdio: "inherit" });
