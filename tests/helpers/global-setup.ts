import "dotenv/config";
import { ensureDatabase, migrate, testDatabaseUrl } from "./test-db";

/** 統合テスト前に一度だけ: テスト用DBの作成とマイグレーション */
export default async function setup() {
  const url = testDatabaseUrl("test");
  await ensureDatabase(url);
  migrate(url);
}
