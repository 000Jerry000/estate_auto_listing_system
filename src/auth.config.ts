import type { NextAuthConfig } from "next-auth";

/**
 * Edge/Proxy でも使用する認証設定（DB・bcrypt を含まない）。
 */
export const authConfig = {
  pages: { signIn: "/login" },
  session: { strategy: "jwt", maxAge: 8 * 60 * 60 },
  trustHost: process.env.AUTH_TRUST_HOST === "true" || process.env.NODE_ENV !== "production",
  providers: [],
  callbacks: {
    authorized({ auth, request }) {
      const { pathname } = request.nextUrl;
      const isLoggedIn = !!auth?.user;
      if (pathname.startsWith("/login")) {
        // 無効化されたユーザーはセッションが残っていてもログイン画面を表示
        if (isLoggedIn && request.nextUrl.searchParams.get("reason") !== "inactive") return Response.redirect(new URL("/", request.nextUrl));
        return true;
      }
      if (pathname === "/api/health") return true;
      if (pathname.startsWith("/api/")) {
        return isLoggedIn ? true : Response.json({ error: "ログインが必要です。" }, { status: 401 });
      }
      return isLoggedIn;
    },
    jwt({ token, user }) {
      if (user) {
        token.uid = user.id;
        token.role = (user as { role?: string }).role;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.uid as string;
        session.user.role = token.role as "ADMIN" | "OPERATOR" | "VIEWER";
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
