import { z } from "zod";
import { apiRoute } from "@/lib/api";
import { NotFoundError } from "@/lib/errors";
import { resolveDuplicate } from "@/server/duplicates/service";
import { audit } from "@/server/logging/audit";

// ジョブはレスポンス後に同じ関数内で実行されるため、実行時間の上限を確保（Vercel Hobby の上限 300 秒）
export const maxDuration = 300;

const body = z.object({
  decision: z.enum(["merge", "not_duplicate"]),
  primaryId: z.string().uuid().optional(),
});

export const POST = apiRoute({ role: "OPERATOR", body }, async ({ params, body, user, ip }) => {
  if (!z.string().uuid().safeParse(params.id).success) throw new NotFoundError("重複候補が見つかりません。");
  const res = await resolveDuplicate(params.id, body.decision, { primaryId: body.primaryId, userId: user.id });
  await audit({ userId: user.id, action: `duplicate.${body.decision}`, entityType: "DuplicateCandidate", entityId: params.id, details: { primaryId: body.primaryId }, ipAddress: ip });
  if (!res.merged) return { ...res, message: "別物件として判定しました。両方の物件を引き続き投稿対象とします。" };
  return {
    ...res,
    message: `物件ID #${res.secondaryDisplayId} を #${res.primaryDisplayId} に統合しました。${res.deactivationCreated ? "統合された側の掲載に停止タスクを作成しました。" : ""}`,
  };
});
