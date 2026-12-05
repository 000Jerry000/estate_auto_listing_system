/**
 * 重複判定スコア（純粋関数）。
 *
 * 判定ルール（ティア）:
 *   - 同一取得元・同一物件ID ............................ 100（EXACT）
 *   - 元付管理番号の一致 ................................. 95（HIGH）
 *   - 正規化住所 + 部屋番号の一致 ......................... 85（HIGH）
 *   - 建物名 + 所在階 + 間取りの一致 ....................... 65（MEDIUM）
 *   - 正規化住所 + 間取り + 面積がほぼ一致 ................. 50（LOW）
 * さらに補強要素（面積・賃料・駅・建物名の一致）を加点します（上限 99）。
 * 不確実な一致は自動統合せず、管理者の確認を待ちます。
 */
import type { DuplicateConfidence } from "@/generated/prisma/enums";

export interface DuplicateComparable {
  id: string;
  sourceCode: string;
  sourcePropertyId: string;
  managementCode: string | null;
  normalizedAddress: string;
  normalizedName: string;
  roomNumber: string | null;
  floor: number | null;
  floorPlan: string;
  area: number;
  rent: number;
  nearestStation: string | null;
}

export interface DuplicateScore {
  score: number;
  confidence: DuplicateConfidence;
  reasons: string[];
}

export const MIN_CANDIDATE_SCORE = 50;

export function scoreDuplicate(a: DuplicateComparable, b: DuplicateComparable): DuplicateScore | null {
  if (a.id === b.id) return null;
  const reasons: string[] = [];

  if (a.sourceCode === b.sourceCode && a.sourcePropertyId === b.sourcePropertyId) {
    return { score: 100, confidence: "EXACT", reasons: ["取得元の物件IDが一致"] };
  }

  const sameAddress = a.normalizedAddress === b.normalizedAddress;
  const sameRoom = !!a.roomNumber && a.roomNumber === b.roomNumber;
  const sameName = !!a.normalizedName && a.normalizedName === b.normalizedName;
  const sameFloor = a.floor !== null && a.floor === b.floor;
  const samePlan = a.floorPlan === b.floorPlan;
  const areaClose = Math.abs(a.area - b.area) <= 0.5;
  const areaSimilar = Math.abs(a.area - b.area) <= 1.5;
  const sameMgmt = !!a.managementCode && a.managementCode === b.managementCode;

  let base = 0;
  if (sameMgmt) {
    base = 95;
    reasons.push("元付業者の管理番号が一致");
  }
  if (sameAddress && sameRoom) {
    base = Math.max(base, 85);
    reasons.push("正規化住所と部屋番号が一致");
  } else if (sameName && sameFloor && samePlan) {
    base = Math.max(base, 65);
    reasons.push("建物名・所在階・間取りが一致");
  } else if (sameAddress && samePlan && areaSimilar) {
    base = Math.max(base, 50);
    reasons.push("正規化住所・間取りが一致し、面積が近い");
  }
  if (base === 0) return null;

  let bonus = 0;
  if (sameName && !reasons.some((r) => r.includes("建物名"))) {
    bonus += 4;
    reasons.push("建物名が一致");
  }
  if (areaClose) {
    bonus += 5;
    reasons.push(`専有面積がほぼ一致（差 ${Math.abs(a.area - b.area).toFixed(2)}㎡）`);
  }
  const rentDiff = Math.abs(a.rent - b.rent) / Math.max(a.rent, b.rent);
  if (rentDiff <= 0.03) {
    bonus += 3;
    reasons.push(rentDiff === 0 ? "賃料が一致" : "賃料がほぼ一致");
  }
  if (a.nearestStation && a.nearestStation === b.nearestStation) {
    bonus += 2;
    reasons.push("最寄駅が一致");
  }
  if (sameRoom === false && a.roomNumber && b.roomNumber && a.roomNumber !== b.roomNumber) {
    bonus -= 10;
    reasons.push(`部屋番号が異なる（${a.roomNumber} / ${b.roomNumber}）`);
  }

  const score = Math.max(0, Math.min(99, base + bonus));
  const confidence: DuplicateConfidence = score >= 85 ? "HIGH" : score >= 60 ? "MEDIUM" : "LOW";
  return { score, confidence, reasons };
}
