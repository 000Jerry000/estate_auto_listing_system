import { z } from "zod";
import { apiRoute } from "@/lib/api";
import { prisma } from "@/lib/db";
import { NotFoundError } from "@/lib/errors";
import { now } from "@/server/clock";
import { audit } from "@/server/logging/audit";

/** 手動で解決済みにする（原因を確認・対応した場合） */
export const POST = apiRoute({ role: "OPERATOR" }, async ({ params, user, ip }) => {
  if (!z.string().uuid().safeParse(params.id).success) throw new NotFoundError("エラーが見つかりません。");
  const res = await prisma.errorLog.updateMany({ where: { id: params.id, retryStatus: { not: "RESOLVED" } }, data: { retryStatus: "RESOLVED", resolvedAt: now() } });
  if (res.count === 0) throw new NotFoundError("未解決のエラーが見つかりません。");
  await audit({ userId: user.id, action: "error.resolve", entityType: "ErrorLog", entityId: params.id, ipAddress: ip });
  return { message: "エラーを解決済みにしました。" };
});
