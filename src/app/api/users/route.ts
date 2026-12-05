import { apiRoute } from "@/lib/api";
import { createUser, listUsers, userCreateSchema } from "@/server/users/service";
import { audit } from "@/server/logging/audit";

export const GET = apiRoute({ role: "ADMIN" }, async () => ({ users: await listUsers() }));

export const POST = apiRoute({ role: "ADMIN", body: userCreateSchema, rateLimit: { limit: 10, windowMs: 60_000 } }, async ({ body, user, ip }) => {
  const created = await createUser(body);
  await audit({ userId: user.id, action: "user.create", entityType: "User", entityId: created.id, details: { email: created.email, role: created.role }, ipAddress: ip });
  return { user: created, message: `ユーザー「${created.name}」を作成しました。` };
});
