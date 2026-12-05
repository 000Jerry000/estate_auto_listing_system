import { apiRoute } from "@/lib/api";
import { NotFoundError } from "@/lib/errors";
import { getPropertyDetail } from "@/server/queries/properties";
import { editProperty, propertyEditSchema } from "@/server/properties/edit";

export const GET = apiRoute({}, async ({ params }) => {
  const detail = await getPropertyDetail(params.id);
  if (!detail) throw new NotFoundError("物件が見つかりません。");
  return detail;
});

export const PATCH = apiRoute({ role: "OPERATOR", body: propertyEditSchema }, async ({ params, body, user, ip }) => {
  const detail = await getPropertyDetail(params.id);
  if (!detail) throw new NotFoundError("物件が見つかりません。");
  return editProperty(params.id, body, { userId: user.id, ip });
});
