"use server";
import { AuthError } from "next-auth";
import { signIn } from "@/auth";

export async function loginAction(_prev: { error?: string } | undefined, formData: FormData) {
  const callbackUrl = String(formData.get("callbackUrl") ?? "/");
  try {
    await signIn("credentials", {
      email: formData.get("email"),
      password: formData.get("password"),
      redirectTo: callbackUrl.startsWith("/") && !callbackUrl.startsWith("//") ? callbackUrl : "/",
    });
    return {};
  } catch (err) {
    if (err instanceof AuthError) {
      if ((err as AuthError & { code?: string }).code === "rate_limited") {
        return { error: "ログイン試行回数が上限に達しました。1分ほど待ってから再度お試しください。" };
      }
      return { error: "メールアドレスまたはパスワードが正しくありません。" };
    }
    throw err;
  }
}
