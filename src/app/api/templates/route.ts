import { apiRoute } from "@/lib/api";
import { prisma } from "@/lib/db";
import { templateSchema } from "@/server/templates/schema";
import { audit } from "@/server/logging/audit";

export const GET = apiRoute({}, async () => ({
  templates: await prisma.listingTemplate.findMany({ orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }], include: { _count: { select: { listings: true } } } }),
}));

export const POST = apiRoute({ role: "OPERATOR", body: templateSchema }, async ({ body, user, ip }) => {
  const t = await prisma.listingTemplate.create({ data: body });
  await audit({ userId: user.id, action: "template.create", entityType: "ListingTemplate", entityId: t.id, details: { name: t.name }, ipAddress: ip });
  return { template: t, message: `テンプレート「${t.name}」を作成しました。` };
});
