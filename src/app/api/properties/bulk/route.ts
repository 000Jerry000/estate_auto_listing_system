import { z } from "zod";
import { apiRoute } from "@/lib/api";
import { prisma } from "@/lib/db";
import { errorMessage } from "@/lib/errors";
import { enqueueJob } from "@/server/jobs";
import { queueForPublishing, requestDeactivation } from "@/server/publishing/service";
import { audit } from "@/server/logging/audit";

// ジョブはレスポンス後に同じ関数内で実行されるため、実行時間の上限を確保（Vercel Hobby の上限 300 秒）
export const maxDuration = 300;

const body = z.object({
  action: z.enum(["publish", "deactivate", "monitor"]),
  ids: z.array(z.string().uuid()).min(1, "物件を選択してください").max(200, "一度に操作できるのは200件までです"),
});

export const POST = apiRoute({ role: "OPERATOR", body, rateLimit: { limit: 20, windowMs: 60_000 } }, async ({ body, user, ip }) => {
  await audit({ userId: user.id, action: `property.bulk.${body.action}`, entityType: "Property", details: { count: body.ids.length }, ipAddress: ip });

  if (body.action === "publish") {
    const { queued, skipped } = await queueForPublishing(body.ids, { userId: user.id });
    if (!queued.length) {
      return { ok: false, message: `投稿できる物件がありませんでした（スキップ${skipped.length}件：${skipped[0]?.reason ?? ""}）`, skipped };
    }
    const job = await enqueueJob("PUBLISH_LISTINGS", { payload: { listingIds: queued }, userId: user.id });
    return { jobId: job.id, skipped, message: `${queued.length}件の投稿を開始しました。${skipped.length ? `（スキップ${skipped.length}件）` : ""}` };
  }

  if (body.action === "deactivate") {
    const listings = await prisma.listing.findMany({ where: { propertyId: { in: body.ids } }, select: { id: true, propertyId: true } });
    const pending: string[] = [];
    let immediate = 0;
    const skipped: { propertyId: string; reason: string }[] = body.ids.filter((id) => !listings.some((l) => l.propertyId === id)).map((propertyId) => ({ propertyId, reason: "掲載がありません" }));
    for (const l of listings) {
      try {
        const status = await requestDeactivation(l.id, "管理画面から一括停止", { userId: user.id });
        if (status === "DEACTIVATE_PENDING") pending.push(l.id);
        else immediate++;
      } catch (err) {
        skipped.push({ propertyId: l.propertyId, reason: errorMessage(err) });
      }
    }
    if (!pending.length) {
      return { ok: immediate > 0, message: immediate ? `${immediate}件の下書きを停止しました。` : "停止できる掲載がありませんでした。", skipped };
    }
    const job = await enqueueJob("DEACTIVATE_LISTINGS", { payload: { listingIds: pending }, userId: user.id });
    return { jobId: job.id, skipped, message: `${pending.length}件の掲載停止を開始しました。${skipped.length ? `（スキップ${skipped.length}件）` : ""}` };
  }

  const job = await enqueueJob("MONITOR_AVAILABILITY", { payload: { propertyIds: body.ids }, userId: user.id });
  return { jobId: job.id, message: `${body.ids.length}件の募集状況の確認を開始しました。` };
});
