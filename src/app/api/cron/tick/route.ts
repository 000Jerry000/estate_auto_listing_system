import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { ensureAutomationSettings, schedulerTick } from "@/server/jobs/scheduler";
import { consoleLog } from "@/server/logging/logger";

export const dynamic = "force-dynamic";
// 登録したジョブは after() でこの関数内で実行されるため、上限まで実行時間を確保（Vercel Hobby の上限は 300 秒）
export const maxDuration = 300;

/**
 * 定期実行の起点（サーバーレス環境用）。
 * 実行時刻を迎えた自動化をジョブとして登録・実行し、取り残されたジョブを再投入します。
 * 呼び出し元: Vercel Cron（vercel.json）または外部の cron サービス。
 * 認証: Authorization: Bearer <CRON_SECRET>
 */
function authorized(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const header = req.headers.get("authorization") ?? "";
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(header);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

async function handle(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: "認証に失敗しました。" }, { status: 401 });
  try {
    await ensureAutomationSettings();
    const enqueued = await schedulerTick();
    return NextResponse.json({ ok: true, enqueued, time: new Date().toISOString() });
  } catch (err) {
    consoleLog("error", "cron tick failed", { err: err instanceof Error ? err.message : String(err) });
    return NextResponse.json({ error: "定期実行の処理に失敗しました。" }, { status: 500 });
  }
}

export const GET = handle;
export const POST = handle;
