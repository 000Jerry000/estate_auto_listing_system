import { z } from "zod";
import { prisma } from "@/lib/db";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { now } from "@/server/clock";
import { isSafeImageUrl } from "@/server/normalization/normalize";
import { audit } from "@/server/logging/audit";

export const listingEditSchema = z.object({
  title: z.string().trim().min(5, "タイトルは5文字以上で入力してください").max(60, "タイトルは60文字以内で入力してください"),
  description: z.string().trim().min(20, "説明文は20文字以上で入力してください").max(5000, "説明文は5000文字以内で入力してください"),
  imageUrls: z
    .array(z.string().max(500))
    .max(20)
    .refine((urls) => urls.every(isSafeImageUrl), "許可されていない画像URLが含まれています")
    .optional(),
});
export type ListingEdit = z.infer<typeof listingEditSchema>;

/** 掲載文の手動編集。投稿済みの掲載は「更新待ち」になります */
export async function editListingContent(listingId: string, input: ListingEdit, opts: { userId: string; ip?: string | null }) {
  const listing = await prisma.listing.findUnique({ where: { id: listingId }, include: { property: { select: { images: { select: { url: true } } } } } });
  if (!listing) throw new NotFoundError("掲載が見つかりません。");
  if (["PUBLISHING", "UPDATING", "DEACTIVATE_PENDING"].includes(listing.status)) throw new ConflictError("処理中の掲載は編集できません。");
  if (input.imageUrls) {
    const own = new Set(listing.property.images.map((i) => i.url));
    if (input.imageUrls.some((u) => !own.has(u))) throw new ConflictError("物件に登録されていない画像は選択できません。");
  }
  const changed = input.title !== listing.title || input.description !== listing.description || (input.imageUrls && input.imageUrls.join("|") !== listing.imageUrls.join("|"));
  if (!changed) return { message: "変更はありませんでした。", status: listing.status };
  const stale = listing.status === "PUBLISHED";
  const ts = now();
  const res = await prisma.listing.updateMany({
    where: { id: listingId, version: listing.version },
    data: {
      title: input.title,
      description: input.description,
      ...(input.imageUrls ? { imageUrls: input.imageUrls } : {}),
      contentEditedAt: ts,
      version: { increment: 1 },
      ...(stale ? { status: "UPDATE_PENDING" } : {}),
    },
  });
  if (res.count === 0) throw new ConflictError("他の処理が同じ掲載を更新しました。画面を再読み込みしてください。");
  await prisma.listingHistory.create({
    data: { listingId, action: "EDIT", fromStatus: listing.status, toStatus: stale ? "UPDATE_PENDING" : listing.status, message: `掲載内容を手動で編集しました${stale ? "（ジモティーへの反映待ち）" : ""}。`, actorId: opts.userId, isSimulated: false, createdAt: ts },
  });
  await audit({ userId: opts.userId, action: "listing.edit", entityType: "Listing", entityId: listingId, details: { titleChanged: input.title !== listing.title, descriptionChanged: input.description !== listing.description }, ipAddress: opts.ip });
  return { message: stale ? "掲載内容を保存しました。「掲載を更新する」でジモティーに反映されます。" : "掲載内容を保存しました。", status: stale ? "UPDATE_PENDING" : listing.status };
}
