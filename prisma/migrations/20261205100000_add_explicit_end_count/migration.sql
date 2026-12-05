-- 取得元が募集終了等を明示した連続回数（確認回数ルール用）
ALTER TABLE "Property" ADD COLUMN "explicitEndCount" INTEGER NOT NULL DEFAULT 0;
