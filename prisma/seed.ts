import "dotenv/config";
import { seedDemo } from "../src/server/demo/seed";
import { disconnectPrisma } from "../src/lib/db";

async function main() {
  process.env.SILENT_LOGS = "1";
  const started = Date.now();
  await seedDemo({
    adminEmail: process.env.SEED_ADMIN_EMAIL ?? "admin@tadaheya.jp",
    adminPassword: process.env.SEED_ADMIN_PASSWORD ?? "Tadaheya!2026",
    log: (m) => console.log(`[seed] ${m}`),
  });
  console.log(`[seed] 完了（${((Date.now() - started) / 1000).toFixed(1)}秒）`);
}

main()
  .catch((err) => {
    console.error("[seed] 失敗しました:", err);
    process.exitCode = 1;
  })
  .finally(() => disconnectPrisma());
