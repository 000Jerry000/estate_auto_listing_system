import { describe, expect, it } from "vitest";
import { generateDemoPool, type AtbbRaw, type ItandiRaw } from "@/server/demo/catalog";
import { normalizeAtbb } from "@/server/sources/mock-atbb";
import { normalizeItandi } from "@/server/sources/mock-itandi";
import { isSafeImageUrl } from "@/server/normalization/normalize";

describe("デモ用の模擬プラットフォームデータ", () => {
  const pool = generateDemoPool();

  it("30件以上の物件があり、両方の取得元を含む", () => {
    expect(pool.length).toBeGreaterThanOrEqual(30);
    expect(pool.some((r) => r.source === "ATBB")).toBe(true);
    expect(pool.some((r) => r.source === "ITANDI")).toBe(true);
  });

  it("シードが同じなら同じデータを生成する（決定的）", () => {
    expect(generateDemoPool()).toEqual(pool);
  });

  it("取得元ごとの物件IDは一意", () => {
    const keys = pool.map((r) => `${r.source}:${r.externalId}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("すべての物件が正規化でき、必須項目と安全な画像URLを持つ", () => {
    for (const rec of pool) {
      const n = rec.source === "ATBB" ? normalizeAtbb(rec.raw as AtbbRaw) : normalizeItandi(rec.raw as ItandiRaw);
      expect(n.sourcePropertyId).toBe(rec.externalId);
      expect(n.rent, rec.externalId).toBeGreaterThan(10000);
      expect(n.prefecture, rec.externalId).not.toBe("");
      expect(n.city, rec.externalId).not.toBe("");
      expect(n.floorPlan, rec.externalId).toMatch(/^\d(R|K|DK|LDK|SLDK|SDK|SK)$/);
      expect(n.area, rec.externalId).toBeGreaterThan(10);
      for (const img of n.images) expect(isSafeImageUrl(img.url)).toBe(true);
    }
  });

  it("別取得元に同一物件（表記ゆれの重複）が含まれる", () => {
    const norm = pool.map((rec) => (rec.source === "ATBB" ? normalizeAtbb(rec.raw as AtbbRaw) : normalizeItandi(rec.raw as ItandiRaw)));
    const key = (n: (typeof norm)[number]) => `${n.normalizedAddress}#${n.roomNumber}`;
    const atbb = new Set(norm.filter((n) => n.sourceCode === "ATBB").map(key));
    const shared = norm.filter((n) => n.sourceCode === "ITANDI" && atbb.has(key(n)));
    expect(shared.length).toBeGreaterThan(0);
  });
});
