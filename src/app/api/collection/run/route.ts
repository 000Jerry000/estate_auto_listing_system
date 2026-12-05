import { z } from "zod";
import { apiRoute } from "@/lib/api";
import { enqueueJob } from "@/server/jobs";
import { audit } from "@/server/logging/audit";

// ジョブはレスポンス後に同じ関数内で実行されるため、実行時間の上限を確保（Vercel Hobby の上限 300 秒）
export const maxDuration = 300;

const body = z.object({ source: z.enum(["ATBB", "ITANDI", "BOTH"]) });

/** 物件取得ジョブを登録します（同じ取得元のジョブが実行中なら既存ジョブを返す） */
export const POST = apiRoute({ role: "OPERATOR", body, rateLimit: { limit: 20, windowMs: 60_000 } }, async ({ body, user, ip }) => {
  const types = body.source === "BOTH" ? (["COLLECT_ATBB", "COLLECT_ITANDI"] as const) : body.source === "ATBB" ? (["COLLECT_ATBB"] as const) : (["COLLECT_ITANDI"] as const);
  const jobs = [];
  for (const t of types) jobs.push(await enqueueJob(t, { trigger: "MANUAL", userId: user.id, dedupeActive: true }));
  await audit({ userId: user.id, action: "collection.run", entityType: "AutomationJob", entityId: jobs[0].id, details: { source: body.source }, ipAddress: ip });
  const label = body.source === "BOTH" ? "ATBB・ITANDI BB" : body.source === "ATBB" ? "ATBB" : "ITANDI BB";
  return { jobId: jobs[0].id, jobIds: jobs.map((j) => j.id), message: `${label}からの物件取得を開始しました。` };
});
