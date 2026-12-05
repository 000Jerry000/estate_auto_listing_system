import { z } from "zod";
import { apiRoute } from "@/lib/api";
import { NotFoundError } from "@/lib/errors";
import { JOB_TYPE } from "@/lib/labels";
import { enqueueJob } from "@/server/jobs";
import { audit } from "@/server/logging/audit";

// ジョブはレスポンス後に同じ関数内で実行されるため、実行時間の上限を確保（Vercel Hobby の上限 300 秒）
export const maxDuration = 300;

const JOB_TYPES = Object.keys(JOB_TYPE) as [keyof typeof JOB_TYPE, ...(keyof typeof JOB_TYPE)[]];
const body = z.object({ full: z.boolean().optional() });

/** 自動化ジョブを今すぐ実行（同種ジョブが待機中・実行中なら既存ジョブを返す） */
export const POST = apiRoute({ role: "OPERATOR", body, rateLimit: { limit: 30, windowMs: 60_000 } }, async ({ params, body, user, ip }) => {
  const type = z.enum(JOB_TYPES).safeParse(params.type);
  if (!type.success) throw new NotFoundError("ジョブ種別が見つかりません。");
  const job = await enqueueJob(type.data, { trigger: "MANUAL", userId: user.id, dedupeActive: true, payload: body.full ? { full: true } : undefined });
  await audit({ userId: user.id, action: "automation.run", entityType: "AutomationJob", entityId: job.id, details: { type: type.data }, ipAddress: ip });
  return { jobId: job.id, message: `「${JOB_TYPE[type.data]}」を開始しました。` };
});
