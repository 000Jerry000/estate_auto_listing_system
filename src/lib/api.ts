import { NextResponse, type NextRequest } from "next/server";
import { ZodError, type ZodType } from "zod";
import type { UserRole } from "@/generated/prisma/enums";
import { auth } from "@/auth";
import { AppError, ForbiddenError, RateLimitError, UnauthorizedError } from "./errors";
import { checkRateLimit } from "./rate-limit";
import { consoleLog } from "@/server/logging/logger";

export interface ApiUser {
  id: string;
  role: UserRole;
  name?: string | null;
  email?: string | null;
}

const ROLE_RANK: Record<UserRole, number> = { VIEWER: 0, OPERATOR: 1, ADMIN: 2 };

export function hasRole(user: { role: UserRole } | null | undefined, required: UserRole) {
  return !!user && ROLE_RANK[user.role] >= ROLE_RANK[required];
}

/** テスト時に認証済みユーザーを差し替えるためのフック */
let testUser: ApiUser | null | undefined;
export function setTestUser(user: ApiUser | null | undefined) {
  testUser = user;
}

/**
 * セッションのユーザーを DB で再確認します（無効化・権限変更を即時に反映するため）。
 */
export async function loadActiveUser(id: string): Promise<ApiUser | null> {
  const { prisma } = await import("./db");
  const user = await prisma.user.findUnique({ where: { id }, select: { id: true, role: true, name: true, email: true, isActive: true } });
  if (!user || !user.isActive) return null;
  return { id: user.id, role: user.role, name: user.name, email: user.email };
}

export async function getApiUser(): Promise<ApiUser | null> {
  if (testUser !== undefined) return testUser;
  const session = await auth();
  if (!session?.user?.id) return null;
  return loadActiveUser(session.user.id);
}

type RouteContext = { params: Promise<Record<string, string>> };

interface HandlerArgs<B> {
  req: NextRequest;
  user: ApiUser;
  body: B;
  params: Record<string, string>;
  ip: string | null;
}

/**
 * API ルートの共通ラッパー: 認証・権限・入力検証（Zod）・レート制限・エラー処理
 */
export function apiRoute<B = undefined>(
  options: { role?: UserRole; body?: ZodType<B>; rateLimit?: { limit: number; windowMs: number } },
  handler: (args: HandlerArgs<B>) => Promise<unknown>,
) {
  return async (req: NextRequest, ctx?: RouteContext) => {
    try {
      const user = await getApiUser();
      if (!user) throw new UnauthorizedError();
      if (options.role && !hasRole(user, options.role)) throw new ForbiddenError();
      const isMutation = req.method !== "GET" && req.method !== "HEAD";
      const rl = options.rateLimit ?? (isMutation ? { limit: 120, windowMs: 60_000 } : { limit: 600, windowMs: 60_000 });
      if (!checkRateLimit(`api:${user.id}:${isMutation ? "w" : "r"}`, rl.limit, rl.windowMs)) throw new RateLimitError();

      let body = undefined as B;
      if (options.body) {
        const json = isMutation ? await req.json().catch(() => ({})) : Object.fromEntries(req.nextUrl.searchParams);
        body = options.body.parse(json);
      }
      const params = ctx?.params ? await ctx.params : {};
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
      const result = await handler({ req, user, body, params, ip });
      if (result instanceof Response) return result;
      return NextResponse.json(result ?? { ok: true });
    } catch (err) {
      return errorResponse(err);
    }
  };
}

export function errorResponse(err: unknown) {
  if (err instanceof ZodError) {
    return NextResponse.json(
      { error: "入力内容に誤りがあります。", issues: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })) },
      { status: 400 },
    );
  }
  if (err instanceof AppError) return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
  consoleLog("error", "unhandled api error", { err: err instanceof Error ? err.stack : String(err) });
  return NextResponse.json({ error: "サーバーエラーが発生しました。時間をおいて再度お試しください。" }, { status: 500 });
}
