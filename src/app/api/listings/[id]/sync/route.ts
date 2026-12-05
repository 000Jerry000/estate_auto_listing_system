import { z } from "zod";
import { apiRoute } from "@/lib/api";
import { NotFoundError } from "@/lib/errors";
import { syncListingStatus } from "@/server/publishing/service";

// ジョブはレスポンス後に同じ関数内で実行されるため、実行時間の上限を確保（Vercel Hobby の上限 300 秒）
export const maxDuration = 300;

const EXTERNAL = { active: "掲載中", closed: "停止", deleted: "削除" } as const;

export const POST = apiRoute({ role: "OPERATOR" }, async ({ params, user }) => {
  if (!z.string().uuid().safeParse(params.id).success) throw new NotFoundError("掲載が見つかりません。");
  const res = await syncListingStatus(params.id, { userId: user.id });
  return { ...res, message: res.external ? `掲載状態を確認しました（外部状態：${EXTERNAL[res.external]}）。` : "まだ投稿されていない掲載です。" };
});
