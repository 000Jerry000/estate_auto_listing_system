import { z } from "zod";
import { apiRoute } from "@/lib/api";
import { NotFoundError } from "@/lib/errors";
import { LISTING_STATUS } from "@/lib/labels";
import { prisma } from "@/lib/db";
import { generateListingContent } from "@/server/content/service";

// ジョブはレスポンス後に同じ関数内で実行されるため、実行時間の上限を確保（Vercel Hobby の上限 300 秒）
export const maxDuration = 300;

const body = z.object({ templateId: z.string().uuid().nullish() });

export const POST = apiRoute({ role: "OPERATOR", body, rateLimit: { limit: 30, windowMs: 60_000 } }, async ({ params, body, user }) => {
  if (!z.string().uuid().safeParse(params.id).success) throw new NotFoundError("物件が見つかりません。");
  const before = await prisma.listing.findUnique({ where: { propertyId: params.id }, select: { status: true } });
  const listing = await generateListingContent(params.id, { templateId: body.templateId, userId: user.id, reason: "管理画面から掲載文を生成しました" });
  const became = before?.status === "PUBLISHED" && listing.status === "UPDATE_PENDING";
  return {
    listingId: listing.id,
    title: listing.title,
    status: listing.status,
    provider: listing.generatorProvider,
    message: `掲載文を生成しました（${LISTING_STATUS[listing.status].label}）。${became ? "投稿済みのため「更新待ち」になりました。" : ""}`,
  };
});
