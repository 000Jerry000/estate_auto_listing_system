/**
 * 募集状況の判定ルール（純粋関数）。
 * 取得結果に1回存在しなかっただけでは募集終了とせず、取得元の明示的な根拠や
 * 連続した未検出回数に基づいて判定します。
 */
import type { RecruitmentStatus } from "@/generated/prisma/enums";
import type { AvailabilityState } from "@/server/sources/types";

export interface MonitoringRules {
  explicitConfirmations: number;
  notFoundThreshold: number;
}

export interface AvailabilityDecision {
  nextStatus: RecruitmentStatus;
  nextMissingCount: number;
  /** 取得元が募集終了等を明示した連続回数（確認回数のルール用） */
  nextExplicitCount: number;
  /** 掲載停止タスクを作成すべきか */
  deactivate: boolean;
  /** 募集再開か */
  reopened: boolean;
  reason: string;
}

const EXPLICIT: Partial<Record<AvailabilityState, RecruitmentStatus>> = {
  ENDED: "ENDED",
  CONTRACTED: "CONTRACTED",
  DELISTED: "DELISTED",
};

export function decideAvailability(
  current: { status: RecruitmentStatus; missingCount: number; explicitCount?: number },
  observed: AvailabilityState,
  rules: MonitoringRules,
): AvailabilityDecision {
  const unavailable = ["ENDED", "CONTRACTED", "DELISTED", "DELETED"].includes(current.status);
  if (observed === "AVAILABLE") {
    return {
      nextStatus: "AVAILABLE",
      nextMissingCount: 0,
      nextExplicitCount: 0,
      deactivate: false,
      reopened: unavailable,
      reason: unavailable ? "取得元で募集中に戻っていることを確認（募集再開）" : current.status === "UNDER_REVIEW" ? "取得元で募集中であることを確認" : "募集中",
    };
  }
  if (observed === "UNKNOWN") {
    return { nextStatus: current.status, nextMissingCount: current.missingCount, nextExplicitCount: current.explicitCount ?? 0, deactivate: false, reopened: false, reason: "判定不能のため状態を変更しません" };
  }
  const explicit = EXPLICIT[observed];
  if (explicit) {
    // 既に募集終了等で確定済みなら状態を維持
    if (current.status === explicit) return { nextStatus: explicit, nextMissingCount: 0, nextExplicitCount: current.explicitCount ?? 0, deactivate: true, reopened: false, reason: "取得元が募集終了を明示" };
    const streak = (current.explicitCount ?? 0) + 1;
    if (streak >= rules.explicitConfirmations) {
      return { nextStatus: explicit, nextMissingCount: 0, nextExplicitCount: streak, deactivate: true, reopened: false, reason: "取得元が募集終了を明示" };
    }
    return { nextStatus: "UNDER_REVIEW", nextMissingCount: current.missingCount, nextExplicitCount: streak, deactivate: false, reopened: false, reason: `募集終了の表示を確認（${streak}/${rules.explicitConfirmations}回）` };
  }
  // NOT_FOUND
  if (current.status === "DELETED") return { nextStatus: "DELETED", nextMissingCount: current.missingCount, nextExplicitCount: 0, deactivate: false, reopened: false, reason: "削除済み" };
  const missing = current.missingCount + 1;
  if (missing >= rules.notFoundThreshold) {
    return { nextStatus: "DELETED", nextMissingCount: missing, nextExplicitCount: 0, deactivate: true, reopened: false, reason: `物件情報が${missing}回連続で確認できないため削除と判定` };
  }
  return { nextStatus: "UNDER_REVIEW", nextMissingCount: missing, nextExplicitCount: 0, deactivate: false, reopened: false, reason: `物件情報が確認できません（${missing}/${rules.notFoundThreshold}回）` };
}
