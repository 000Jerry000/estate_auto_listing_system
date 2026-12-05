import { execSync } from "node:child_process";

/** E2E 用データベースを初期化し、デモデータを投入します */
export default function globalSetup() {
  execSync("npx tsx scripts/test-db.ts e2e --seed", { stdio: "inherit" });
}
