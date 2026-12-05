import { redirect } from "next/navigation";
import { auth } from "@/auth";
import type { UserRole } from "@/generated/prisma/enums";
import { hasRole, loadActiveUser } from "./api";

/** サーバーコンポーネント用: ログインユーザーを取得（未ログインならログイン画面へ） */
export async function requireSession() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  // 無効化されたユーザー・権限変更は即時に反映
  const user = await loadActiveUser(session.user.id);
  if (!user) redirect("/login?reason=inactive");
  return { ...session.user, role: user.role, name: user.name };
}

export async function requirePageRole(role: UserRole) {
  const user = await requireSession();
  if (!hasRole(user, role)) redirect("/");
  return user;
}

export async function currentPermissions() {
  const user = await requireSession();
  return { user, canOperate: hasRole(user, "OPERATOR"), isAdmin: hasRole(user, "ADMIN") };
}
