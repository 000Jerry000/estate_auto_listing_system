import NextAuth from "next-auth";
import { authConfig } from "./auth.config";

/** 未ログインのアクセスをログイン画面へ（API は 401） */
const { auth } = NextAuth(authConfig);
export default auth;

export const config = {
  matcher: ["/((?!api/auth|_next/static|_next/image|demo-images|favicon.ico|icon.svg|apple-icon).*)"],
};
