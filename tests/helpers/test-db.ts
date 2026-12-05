/**
 * テスト用データベースの準備（作成・マイグレーション・初期化）。
 * 安全のため、データベース名が _test または _e2e で終わる場合のみ操作します。
 */
import { execSync } from "node:child_process";
import pg from "pg";

export function assertTestDatabase(url: string) {
  const name = new URL(url).pathname.replace(/^\//, "");
  if (!/_(test|e2e)$/.test(name)) {
    throw new Error(`テスト用ではないデータベース（${name}）は操作できません。名前が _test または _e2e で終わるデータベースを指定してください。`);
  }
  return name;
}

export async function ensureDatabase(url: string) {
  const name = assertTestDatabase(url);
  const admin = new URL(url);
  admin.pathname = "/postgres";
  const client = new pg.Client({ connectionString: admin.toString() });
  await client.connect();
  try {
    const exists = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [name]);
    if (!exists.rowCount) await client.query(`CREATE DATABASE "${name.replace(/"/g, "")}"`);
  } finally {
    await client.end();
  }
}

export function migrate(url: string) {
  assertTestDatabase(url);
  execSync("npx prisma migrate deploy", { stdio: "pipe", env: { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: url, DIRECT_DATABASE_URL: url } });
}

/** すべてのテーブルを空にします（マイグレーション履歴は保持） */
export async function truncateAll(url: string) {
  assertTestDatabase(url);
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    const res = await client.query<{ tablename: string }>("SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'");
    if (res.rows.length) {
      await client.query(`TRUNCATE ${res.rows.map((r) => `"${r.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);
    }
  } finally {
    await client.end();
  }
}

export async function prepareTestDatabase(url: string) {
  await ensureDatabase(url);
  migrate(url);
  await truncateAll(url);
}

export function testDatabaseUrl(kind: "test" | "e2e" = "test") {
  const base = process.env.TEST_DATABASE_URL;
  if (!base) throw new Error("TEST_DATABASE_URL が設定されていません（.env を確認してください）。");
  if (kind === "test") return base;
  if (process.env.E2E_DATABASE_URL) return process.env.E2E_DATABASE_URL;
  const u = new URL(base);
  u.pathname = u.pathname.replace(/_test$/, "_e2e");
  return u.toString();
}
