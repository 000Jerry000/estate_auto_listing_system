import { describe, expect, it } from "vitest";
import { compareProperty, type ComparableProperty } from "@/server/changes/compare";

const existing: ComparableProperty = {
  rent: 80000,
  managementFee: 5000,
  deposit: 80000,
  keyMoney: 0,
  floorPlan: "1K",
  equipment: ["エアコン", "オートロック"],
  description: "説明",
  imageUrls: ["/demo-images/a.svg"],
};
const same = { ...existing, images: existing.imageUrls.map((url) => ({ url, caption: null, sortOrder: 0 })) } as never;

describe("変更検知（物件情報の比較）", () => {
  it("変更がなければ空", () => {
    expect(compareProperty(existing, same)).toEqual([]);
  });
  it("設備の並び順だけの違いは変更としない", () => {
    expect(compareProperty(existing, { ...(same as object), equipment: ["オートロック", "エアコン"] } as never)).toEqual([]);
  });
  it("賃料・設備の変更を検出する", () => {
    const changes = compareProperty(existing, { ...(same as object), rent: 78000, equipment: ["エアコン", "宅配ボックス"] } as never);
    const rent = changes.find((c) => c.field === "rent");
    expect(rent).toMatchObject({ label: "賃料", affectsListing: true });
    expect(rent?.oldValue).toContain("80,000");
    expect(rent?.newValue).toContain("78,000");
    const eq = changes.find((c) => c.field === "equipment");
    expect(eq?.newValue).toContain("追加: 宅配ボックス");
    expect(eq?.newValue).toContain("削除: オートロック");
  });
});
