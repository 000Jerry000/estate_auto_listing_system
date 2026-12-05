const yen = new Intl.NumberFormat("ja-JP");

export function formatYen(value: number | null | undefined): string {
  if (value === null || value === undefined) return "-";
  return `${yen.format(value)}円`;
}

/** 85000 → 8.5万円 */
export function formatMan(value: number): string {
  const man = value / 10000;
  const text = Number.isInteger(man) ? String(man) : man.toFixed(man * 10 === Math.round(man * 10) ? 1 : 2);
  return `${text}万円`;
}

export function formatFeeOrNone(value: number): string {
  return value > 0 ? formatYen(value) : "なし";
}

const dtf = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});
const df = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const dfLong = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  year: "numeric",
  month: "long",
  day: "numeric",
});

export function formatDateTime(value: Date | string | null | undefined): string {
  if (!value) return "-";
  return dtf.format(new Date(value));
}

export function formatDate(value: Date | string | null | undefined): string {
  if (!value) return "-";
  return df.format(new Date(value));
}

export function formatDateLong(value: Date | string | null | undefined): string {
  if (!value) return "-";
  return dfLong.format(new Date(value));
}

export function formatRelative(value: Date | string | null | undefined, base: Date = new Date()): string {
  if (!value) return "-";
  const diff = base.getTime() - new Date(value).getTime();
  const abs = Math.abs(diff);
  const future = diff < 0;
  const units: [number, string][] = [
    [86_400_000, "日"],
    [3_600_000, "時間"],
    [60_000, "分"],
  ];
  for (const [ms, label] of units) {
    if (abs >= ms) {
      const n = Math.floor(abs / ms);
      return future ? `${n}${label}後` : `${n}${label}前`;
    }
  }
  return future ? "まもなく" : "たった今";
}

export function formatDuration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return "-";
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}秒`;
  return `${Math.floor(ms / 60_000)}分${Math.round((ms % 60_000) / 1000)}秒`;
}

export function formatInterval(minutes: number): string {
  if (minutes % 1440 === 0) return `${minutes / 1440}日ごと`;
  if (minutes % 60 === 0) return `${minutes / 60}時間ごと`;
  return `${minutes}分ごと`;
}

export function formatArea(area: number): string {
  return `${area.toFixed(2)}㎡`;
}

export function formatPropertyId(displayId: number): string {
  return `#${displayId}`;
}
