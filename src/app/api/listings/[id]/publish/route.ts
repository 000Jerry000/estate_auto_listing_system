import { z } from "zod";
import { apiRoute } from "@/lib/api";
import { NotFoundError } from "@/lib/errors";
import { publishListing } from "@/server/publishing/service";
import { audit } from "@/server/logging/audit";

export const POST = apiRoute({ role: "OPERATOR", rateLimit: { limit: 30, windowMs: 60_000 } }, async ({ params, user, ip }) => {
  if (!z.string().uuid().safeParse(params.id).success) throw new NotFoundError("掲載が見つかりません。");
  const res = await publishListing(params.id, { userId: user.id });
  await audit({ userId: user.id, action: "listing.publish", entityType: "Listing", entityId: params.id, details: { ok: res.ok, simulated: res.simulated }, ipAddress: ip });
  return res;
});
