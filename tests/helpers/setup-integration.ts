import "dotenv/config";
import { afterAll } from "vitest";
import { assertTestDatabase, testDatabaseUrl } from "./test-db";

// アプリの DB 接続先をテスト用DBに切り替え（db.ts は遅延接続のため import 前の設定で有効）
const url = testDatabaseUrl("test");
assertTestDatabase(url);
process.env.DATABASE_URL = url;

afterAll(async () => {
  const { disconnectPrisma } = await import("@/lib/db");
  await disconnectPrisma();
});
