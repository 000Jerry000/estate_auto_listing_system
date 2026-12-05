/**
 * Docker が使えない開発環境向けのローカル PostgreSQL 起動スクリプト。
 * embedded-postgres パッケージに同梱された PostgreSQL バイナリを使用します。
 *
 *   npm run db:local
 *
 * データは .data/postgres に保存されます。Ctrl+C で停止します。
 */
import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "node:fs";
import path from "node:path";

const port = Number(process.env.LOCAL_DB_PORT ?? 5433);
const databaseDir = path.resolve(process.cwd(), ".data/postgres");
const databases = ["tadaheya_dev", "tadaheya_test", "tadaheya_e2e"];

async function main() {
  const pg = new EmbeddedPostgres({
    databaseDir,
    user: "tadaheya",
    password: "tadaheya",
    port,
    persistent: true,
    onLog: () => {},
  });

  if (!existsSync(path.join(databaseDir, "PG_VERSION"))) {
    console.log("[local-db] 初期化中...");
    await pg.initialise();
  }
  await pg.start();

  for (const name of databases) {
    try {
      await pg.createDatabase(name);
      console.log(`[local-db] データベース作成: ${name}`);
    } catch {
      // 既に存在する
    }
  }

  console.log(`[local-db] PostgreSQL 起動完了: postgresql://tadaheya:tadaheya@localhost:${port}/tadaheya_dev`);
  console.log("[local-db] Ctrl+C で停止します。");

  const shutdown = async () => {
    console.log("\n[local-db] 停止中...");
    await pg.stop();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
  // keep alive
  setInterval(() => {}, 1 << 30);
}

main().catch((err) => {
  console.error("[local-db] 起動に失敗しました:", err);
  process.exit(1);
});
