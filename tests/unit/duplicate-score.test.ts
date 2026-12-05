import { describe, expect, it } from "vitest";
import { scoreDuplicate, type DuplicateComparable } from "@/server/duplicates/score";

const base: DuplicateComparable = {
  id: "a",
  sourceCode: "ATBB",
  sourcePropertyId: "AT-1",
  managementCode: null,
  normalizedAddress: "東京都新宿区高田馬場3-8-21",
  normalizedName: "メゾン高田馬場",
  roomNumber: "604",
  floor: 6,
  floorPlan: "1K",
  area: 25.5,
  rent: 85000,
  nearestStation: "高田馬場",
};

describe("重複判定スコア", () => {
  it("同一レコードは比較しない", () => {
    expect(scoreDuplicate(base, base)).toBeNull();
  });
  it("同一取得元・同一物件IDは EXACT", () => {
    expect(scoreDuplicate(base, { ...base, id: "b" })).toMatchObject({ score: 100, confidence: "EXACT" });
  });
  it("別取得元でも住所＋部屋番号が一致すれば HIGH", () => {
    const r = scoreDuplicate(base, { ...base, id: "b", sourceCode: "ITANDI", sourcePropertyId: "it_1" });
    expect(r?.confidence).toBe("HIGH");
    expect(r?.score).toBeGreaterThanOrEqual(85);
    expect(r?.score).toBeLessThanOrEqual(99);
  });
  it("同じ建物・同じ階・同じ間取りの別部屋は HIGH にならない（自動統合されない）", () => {
    const r = scoreDuplicate(base, { ...base, id: "b", sourceCode: "ITANDI", sourcePropertyId: "it_2", roomNumber: "605" });
    expect(r).not.toBeNull();
    expect(r!.confidence).not.toBe("HIGH");
    expect(r!.reasons.some((x) => x.includes("部屋番号が異なる"))).toBe(true);
  });
  it("一致要素がなければ候補にしない", () => {
    expect(scoreDuplicate(base, { ...base, id: "b", sourceCode: "ITANDI", sourcePropertyId: "x", normalizedAddress: "大阪府", normalizedName: "別", roomNumber: "101" })).toBeNull();
  });
});
