import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  // マイグレーションは直接接続を使用（Neon の場合 DATABASE_URL はプール経由、DATABASE_URL_UNPOOLED が直接接続）
  datasource: {
    // prisma generate は接続しないため未設定でも可（ビルド環境向け）。migrate 実行時は必須
    url: process.env.DATABASE_URL_UNPOOLED || process.env.DIRECT_DATABASE_URL || process.env.DATABASE_URL || "",
  },
});
