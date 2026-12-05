/**
 * サーバー起動時の初期化。Redis 未使用（インライン実行モード）の場合、
 * Web プロセス内でスケジューラーを起動します。
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.INLINE_SCHEDULER === "false" || process.env.NODE_ENV === "test") return;
  // Vercel（サーバーレス）では常駐タイマーが動かないため、/api/cron/tick の呼び出しで定期実行する
  if (process.env.VERCEL) return;
  if (process.env.REDIS_URL && process.env.INLINE_SCHEDULER !== "force") return; // BullMQ ワーカーが担当
  const { startScheduler, ensureAutomationSettings } = await import("@/server/jobs/scheduler");
  try {
    await ensureAutomationSettings();
    startScheduler();
  } catch (err) {
    console.error("[scheduler] 起動に失敗しました:", err);
  }
}
