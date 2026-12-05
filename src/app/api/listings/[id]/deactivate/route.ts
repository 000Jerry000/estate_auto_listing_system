import { z } from "zod";
import { apiRoute } from "@/lib/api";
import { NotFoundError } from "@/lib/errors";
import { executeDeactivation, requestDeactivation } from "@/server/publishing/service";
import { audit } from "@/server/logging/audit";

// ジョブはレスポンス後に同じ関数内で実行されるため、実行時間の上限を確保（Vercel Hobby の上限 300 秒）
export const maxDuration = 300;

const body = z.object({
  reason: z.string().trim().min(1).max(200).default("管理画面から手動で停止"),
  /** true の場合、停止タスクの作成後すぐに停止処理を実行 */
  execute: z.boolean().default(false),
});

export const POST = apiRoute({ role: "OPERATOR", body }, async ({ params, body, user, ip }) => {
  if (!z.string().uuid().safeParse(params.id).success) throw new NotFoundError("掲載が見つかりません。");
  const status = await requestDeactivation(params.id, body.reason, { userId: user.id });
  await audit({ userId: user.id, action: "listing.deactivate.request", entityType: "Listing", entityId: params.id, details: { reason: body.reason, execute: body.execute }, ipAddress: ip });
  if (status === "DEACTIVATE_PENDING" && body.execute) return executeDeactivation(params.id, { userId: user.id });
  return {
    ok: true,
    status,
    message: status === "DEACTIVATED" ? "掲載を停止しました（未投稿のため外部への停止処理はありません）。" : "停止タスクを作成しました（停止待ち）。「停止処理を実行」でジモティー上の掲載を停止します。",
  };
});
