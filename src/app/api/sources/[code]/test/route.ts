import { apiRoute } from "@/lib/api";
import { NotFoundError } from "@/lib/errors";
import { testSourceConnection } from "@/server/collection/service";
import { audit } from "@/server/logging/audit";

export const POST = apiRoute({ role: "OPERATOR", rateLimit: { limit: 10, windowMs: 60_000 } }, async ({ params, user, ip }) => {
  const code = params.code?.toUpperCase();
  if (code !== "ATBB" && code !== "ITANDI") throw new NotFoundError("取得元が見つかりません。");
  const res = await testSourceConnection(code);
  await audit({ userId: user.id, action: "source.test", entityType: "PropertySource", entityId: code, details: { ok: res.ok }, ipAddress: ip });
  return { ok: res.ok, message: res.ok ? `接続に成功しました。${res.simulated ? "（デモ：模擬API）" : ""}` : `接続に失敗しました：${res.message}` };
});
