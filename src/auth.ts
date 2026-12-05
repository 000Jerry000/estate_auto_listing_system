import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";
import { audit } from "@/server/logging/audit";
import { authConfig } from "./auth.config";

class RateLimitedSignin extends CredentialsSignin {
  code = "rate_limited";
}

const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(1).max(200),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(raw, request) {
        const parsed = credentialsSchema.safeParse(raw);
        if (!parsed.success) return null;
        const { email, password } = parsed.data;
        const ip = request?.headers?.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
        // ブルートフォース対策: IP・メールアドレスごとに試行回数を制限
        if (!checkRateLimit(`login:ip:${ip}`, 20, 60_000) || !checkRateLimit(`login:email:${email}`, 5, 60_000)) {
          throw new RateLimitedSignin();
        }
        const user = await prisma.user.findUnique({ where: { email } });
        // ユーザーが存在しない場合もハッシュ比較を行い、応答時間からの推測を防ぐ
        const ok = await bcrypt.compare(password, user?.passwordHash ?? "$2b$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinva");
        if (!user || !ok || !user.isActive) {
          await audit({ userId: user?.id ?? null, action: "LOGIN_FAILED", entityType: "User", entityId: user?.id ?? null, details: { email }, ipAddress: ip });
          return null;
        }
        await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
        await audit({ userId: user.id, action: "LOGIN", entityType: "User", entityId: user.id, ipAddress: ip });
        return { id: user.id, email: user.email, name: user.name, role: user.role };
      },
    }),
  ],
});
