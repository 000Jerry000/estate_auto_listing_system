import { defineConfig, devices } from "@playwright/test";
import "dotenv/config";

/**
 * E2E テスト（デモ業務フロー）。
 * E2E 専用データベース（*_e2e）を初期化・シードしたうえで、本番ビルドのアプリを起動して実行します。
 *   npm run test:e2e
 * 既に起動済みのサーバーに対して実行する場合: E2E_BASE_URL=http://localhost:3000 npx playwright test
 */
const PORT = Number(process.env.E2E_PORT ?? 3100);
const external = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 240_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  globalSetup: external ? undefined : "./tests/e2e/global-setup.ts",
  use: {
    baseURL: external ?? `http://localhost:${PORT}`,
    locale: "ja-JP",
    timezoneId: "Asia/Tokyo",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 1000 } } }],
  webServer: external
    ? undefined
    : {
        command: `npx next build && npx next start -p ${PORT}`,
        url: `http://localhost:${PORT}/api/health`,
        timeout: 600_000,
        reuseExistingServer: false,
        stdout: "ignore",
        stderr: "pipe",
        env: {
          DATABASE_URL: e2eUrl(),
          INLINE_SCHEDULER: "false",
          REDIS_URL: "",
          AI_PROVIDER: "mock",
          DEMO_LATENCY_MS: "20",
        },
      },
});

function e2eUrl() {
  if (process.env.E2E_DATABASE_URL) return process.env.E2E_DATABASE_URL;
  const base = process.env.TEST_DATABASE_URL ?? "";
  return base.replace(/_test$/, "_e2e");
}
