import { z } from "zod";
import { apiRoute } from "@/lib/api";
import { NotFoundError } from "@/lib/errors";
import { executeDeactivation } from "@/server/publishing/service";
import { audit } from "@/server/logging/audit";

export const POST = apiRoute({ role: "OPERATOR" }, async ({ params, user, ip }) => {
  if (!z.string().uuid().safeParse(params.id).success) throw new NotFoundError("掲載が見つかりません。");
  const res = await executeDeactivation(params.id, { userId: user.id });
  await audit({ userId: user.id, action: "listing.deactivate.execute", entityType: "Listing", entityId: params.id, details: { ok: res.ok }, ipAddress: ip });
  return res;
});
