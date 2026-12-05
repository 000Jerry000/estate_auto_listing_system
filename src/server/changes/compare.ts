/**
 * 物件変更の比較エンジン（純粋関数）。
 * 既存の物件レコードと新たに取得したデータを比較し、変更点の一覧を返します。
 */
import { formatYen } from "@/lib/format";
import type { NormalizedProperty } from "@/server/sources/types";

export interface ComparableProperty {
  rent: number;
  managementFee: number;
  deposit: number;
  keyMoney: number;
  floorPlan: string;
  equipment: string[];
  description: string | null;
  imageUrls: string[];
}

export interface FieldChange {
  field: keyof ComparableProperty;
  label: string;
  oldValue: string | null;
  newValue: string | null;
  /** 掲載内容の更新が必要な変更か */
  affectsListing: boolean;
}

const MONEY_FIELDS: { field: "rent" | "managementFee" | "deposit" | "keyMoney"; label: string }[] = [
  { field: "rent", label: "賃料" },
  { field: "managementFee", label: "管理費" },
  { field: "deposit", label: "敷金" },
  { field: "keyMoney", label: "礼金" },
];

export const CHANGE_FIELD_LABELS: Record<string, string> = {
  rent: "賃料",
  managementFee: "管理費",
  deposit: "敷金",
  keyMoney: "礼金",
  floorPlan: "間取り",
  equipment: "設備",
  description: "物件説明",
  imageUrls: "画像",
  recruitmentStatus: "募集状況",
};

export function compareProperty(existing: ComparableProperty, incoming: Pick<NormalizedProperty, "rent" | "managementFee" | "deposit" | "keyMoney" | "floorPlan" | "equipment" | "description" | "images">): FieldChange[] {
  const changes: FieldChange[] = [];
  for (const { field, label } of MONEY_FIELDS) {
    if (existing[field] !== incoming[field]) {
      changes.push({ field, label, oldValue: formatYen(existing[field]), newValue: formatYen(incoming[field]), affectsListing: true });
    }
  }
  if (existing.floorPlan !== incoming.floorPlan) {
    changes.push({ field: "floorPlan", label: "間取り", oldValue: existing.floorPlan, newValue: incoming.floorPlan, affectsListing: true });
  }
  const oldEq = [...existing.equipment].sort();
  const newEq = [...incoming.equipment].sort();
  if (oldEq.join("|") !== newEq.join("|")) {
    const added = newEq.filter((e) => !oldEq.includes(e));
    const removed = oldEq.filter((e) => !newEq.includes(e));
    changes.push({
      field: "equipment",
      label: "設備",
      oldValue: existing.equipment.join("、"),
      newValue: [incoming.equipment.join("、"), added.length ? `（追加: ${added.join("、")}）` : "", removed.length ? `（削除: ${removed.join("、")}）` : ""].join(""),
      affectsListing: true,
    });
  }
  if ((existing.description ?? "") !== (incoming.description ?? "")) {
    changes.push({ field: "description", label: "物件説明", oldValue: existing.description, newValue: incoming.description, affectsListing: true });
  }
  const newUrls = incoming.images.map((i) => i.url);
  if (existing.imageUrls.join("|") !== newUrls.join("|")) {
    changes.push({ field: "imageUrls", label: "画像", oldValue: `${existing.imageUrls.length}枚`, newValue: `${newUrls.length}枚`, affectsListing: true });
  }
  return changes;
}
