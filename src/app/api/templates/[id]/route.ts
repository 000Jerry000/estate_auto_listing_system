import { z } from "zod";
import { apiRoute } from "@/lib/api";
import { prisma } from "@/lib/db";
import { NotFoundError } from "@/lib/errors";
import { templateSchema } from "@/server/templates/schema";
import { deleteTemplate } from "@/server/templates/service";
import { audit } from "@/server/logging/audit";

async function find(id: string) {
  if (!z.string().uuid().safeParse(id).success) throw new NotFoundError("テンプレートが見つかりません。");
  const t = await prisma.listingTemplate.findUnique({ where: { id } });
  if (!t) throw new NotFoundError("テンプレートが見つかりません。");
  return t;
}

export const GET = apiRoute({}, async ({ params }) => ({ template: await find(params.id) }));

export const PATCH = apiRoute({ role: "OPERATOR", body: templateSchema }, async ({ params, body, user, ip }) => {
  await find(params.id);
  const t = await prisma.listingTemplate.update({ where: { id: params.id }, data: body });
  await audit({ userId: user.id, action: "template.update", entityType: "ListingTemplate", entityId: t.id, details: { name: t.name }, ipAddress: ip });
  return { template: t, message: `テンプレート「${t.name}」を保存しました。` };
});

export const DELETE = apiRoute({ role: "OPERATOR" }, async ({ params, user, ip }) => {
  const t = await find(params.id);
  await deleteTemplate(t.id);
  await audit({ userId: user.id, action: "template.delete", entityType: "ListingTemplate", entityId: t.id, details: { name: t.name }, ipAddress: ip });
  return { message: `テンプレート「${t.name}」を削除しました。` };
});
