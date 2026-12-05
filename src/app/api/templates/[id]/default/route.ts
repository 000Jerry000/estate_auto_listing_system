import { z } from "zod";
import { apiRoute } from "@/lib/api";
import { NotFoundError } from "@/lib/errors";
import { setDefaultTemplate } from "@/server/templates/service";
import { audit } from "@/server/logging/audit";

export const POST = apiRoute({ role: "OPERATOR" }, async ({ params, user, ip }) => {
  if (!z.string().uuid().safeParse(params.id).success) throw new NotFoundError("テンプレートが見つかりません。");
  await setDefaultTemplate(params.id);
  await audit({ userId: user.id, action: "template.default", entityType: "ListingTemplate", entityId: params.id, ipAddress: ip });
  return { message: "既定のテンプレートを変更しました。" };
});
