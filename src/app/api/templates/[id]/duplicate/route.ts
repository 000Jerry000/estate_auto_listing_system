import { z } from "zod";
import { apiRoute } from "@/lib/api";
import { prisma } from "@/lib/db";
import { NotFoundError } from "@/lib/errors";
import { audit } from "@/server/logging/audit";

export const POST = apiRoute({ role: "OPERATOR" }, async ({ params, user, ip }) => {
  if (!z.string().uuid().safeParse(params.id).success) throw new NotFoundError("テンプレートが見つかりません。");
  const src = await prisma.listingTemplate.findUnique({ where: { id: params.id } });
  if (!src) throw new NotFoundError("テンプレートが見つかりません。");
  const { id: _id, createdAt: _c, updatedAt: _u, isDefault: _d, ...rest } = src;
  const t = await prisma.listingTemplate.create({ data: { ...rest, name: `${src.name}（コピー）`.slice(0, 50), isDefault: false } });
  await audit({ userId: user.id, action: "template.duplicate", entityType: "ListingTemplate", entityId: t.id, details: { from: src.id }, ipAddress: ip });
  return { template: t, message: `「${src.name}」を複製しました。` };
});
