import { defineConfig } from "vitest/config";
import path from "node:path";
import "dotenv/config";

/**
 * unit:        DB 不要の純粋関数テスト
 * integration: テスト用DB（TEST_DATABASE_URL, *_test）を使うサービス・API テスト
 */
export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    environment: "node",
    projects: [
      {
        extends: true,
        test: { name: "unit", include: ["tests/unit/**/*.test.ts"] },
      },
      {
        extends: true,
        test: {
          name: "integration",
          include: ["tests/integration/**/*.test.ts", "tests/api/**/*.test.ts"],
          globalSetup: ["tests/helpers/global-setup.ts"],
          setupFiles: ["tests/helpers/setup-integration.ts"],
          fileParallelism: false,
          // next-auth は拡張子なしで next/server を import するため Vite 経由で解決する
          server: { deps: { inline: ["next-auth", "@auth/core"] } },
          testTimeout: 60_000,
          hookTimeout: 60_000,
          env: { NODE_ENV: "test", DEMO_LATENCY_MS: "0", DEMO_DISABLE_ARRIVALS: "1", SILENT_LOGS: "1", INLINE_SCHEDULER: "false", REDIS_URL: "", AI_PROVIDER: "mock" },
        },
      },
    ],
  },
});
