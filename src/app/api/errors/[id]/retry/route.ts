import { z } from "zod";
import { apiRoute } from "@/lib/api";
import { NotFoundError } from "@/lib/errors";
import { retryError } from "@/server/jobs/retry";
import { audit } from "@/server/logging/audit";

// ジョブはレスポンス後に同じ関数内で実行されるため、実行時間の上限を確保（Vercel Hobby の上限 300 秒）
export const maxDuration = 300;

export const POST = apiRoute({ role: "OPERATOR", rateLimit: { limit: 30, windowMs: 60_000 } }, async ({ params, user, ip }) => {
  if (!z.string().uuid().safeParse(params.id).success) throw new NotFoundError("エラーが見つかりません。");
  const res = await retryError(params.id, { userId: user.id });
  await audit({ userId: user.id, action: "error.retry", entityType: "ErrorLog", entityId: params.id, details: { ok: res.ok }, ipAddress: ip });
  return { ok: res.ok, message: res.ok ? `再試行に成功しました：${res.message}` : `再試行に失敗しました：${res.message}` };
});
