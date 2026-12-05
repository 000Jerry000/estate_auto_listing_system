import { z } from "zod";
import { apiRoute } from "@/lib/api";
import { NotFoundError } from "@/lib/errors";
import { publishProperty } from "@/server/publishing/service";
import { audit } from "@/server/logging/audit";

// ジョブはレスポンス後に同じ関数内で実行されるため、実行時間の上限を確保（Vercel Hobby の上限 300 秒）
export const maxDuration = 300;

export const POST = apiRoute({ role: "OPERATOR", rateLimit: { limit: 30, windowMs: 60_000 } }, async ({ params, user, ip }) => {
  if (!z.string().uuid().safeParse(params.id).success) throw new NotFoundError("物件が見つかりません。");
  const res = await publishProperty(params.id, { userId: user.id });
  await audit({ userId: user.id, action: "listing.publish", entityType: "Listing", entityId: res.listingId, details: { ok: res.ok, simulated: res.simulated }, ipAddress: ip });
  return res;
});
