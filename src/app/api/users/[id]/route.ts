import { z } from "zod";
import { apiRoute } from "@/lib/api";
import { NotFoundError } from "@/lib/errors";
import { updateUser, userUpdateSchema } from "@/server/users/service";
import { audit } from "@/server/logging/audit";

export const PATCH = apiRoute({ role: "ADMIN", body: userUpdateSchema }, async ({ params, body, user, ip }) => {
  if (!z.string().uuid().safeParse(params.id).success) throw new NotFoundError("ユーザーが見つかりません。");
  const updated = await updateUser(params.id, body, user.id);
  await audit({ userId: user.id, action: "user.update", entityType: "User", entityId: params.id, details: { fields: Object.keys(body), passwordChanged: !!body.password }, ipAddress: ip });
  return { user: updated, message: `ユーザー「${updated.name}」を更新しました。` };
});
