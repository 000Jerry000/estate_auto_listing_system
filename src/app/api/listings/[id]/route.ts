import { z } from "zod";
import { apiRoute } from "@/lib/api";
import { prisma } from "@/lib/db";
import { NotFoundError } from "@/lib/errors";
import { editListingContent, listingEditSchema } from "@/server/publishing/edit";

export const GET = apiRoute({}, async ({ params }) => {
  if (!z.string().uuid().safeParse(params.id).success) throw new NotFoundError("掲載が見つかりません。");
  const listing = await prisma.listing.findUnique({ where: { id: params.id }, include: { property: { select: { id: true, displayId: true, name: true, rent: true } }, histories: { orderBy: { createdAt: "desc" }, take: 30 } } });
  if (!listing) throw new NotFoundError("掲載が見つかりません。");
  return { listing };
});

export const PATCH = apiRoute({ role: "OPERATOR", body: listingEditSchema }, async ({ params, body, user, ip }) => {
  if (!z.string().uuid().safeParse(params.id).success) throw new NotFoundError("掲載が見つかりません。");
  return editListingContent(params.id, body, { userId: user.id, ip });
});
