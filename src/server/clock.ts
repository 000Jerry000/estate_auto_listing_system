/**
 * 時刻の取得を一元化します。デモデータ生成（過去日のシミュレーション）や
 * テストで時刻を固定するために上書き可能です。
 */
let override: Date | null = null;

export function now(): Date {
  return override ? new Date(override.getTime()) : new Date();
}

export function setClock(date: Date | null) {
  override = date ? new Date(date.getTime()) : null;
}

export function advanceClock(ms: number) {
  if (!override) throw new Error("clock is not overridden");
  override = new Date(override.getTime() + ms);
}

/** JST での日付の開始時刻（UTC Date）を返す */
export function startOfJstDay(date: Date = now()): Date {
  const jst = new Date(date.getTime() + 9 * 3600_000);
  jst.setUTCHours(0, 0, 0, 0);
  return new Date(jst.getTime() - 9 * 3600_000);
}
