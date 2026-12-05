import { describe, expect, it } from "vitest";
import { MockContentProvider } from "@/server/content/mock-provider";
import { validateContent } from "@/server/content/validate";
import { generateDemoPool, type AtbbRaw, type ItandiRaw } from "@/server/demo/catalog";
import { normalizeAtbb } from "@/server/sources/mock-atbb";
import { normalizeItandi } from "@/server/sources/mock-itandi";
import { factsFromNormalized, SAMPLE_FACTS } from "../helpers/facts";

const provider = new MockContentProvider();
const opts = { tone: "standard" as const, maxTitleLength: 40 };

function check(title: string, description = "詳細はお問い合わせください。", facts = SAMPLE_FACTS) {
  return validateContent({ title, description, highlights: [] }, facts);
}

describe("掲載文の事実確認（validateContent）", () => {
  it("事実どおりの文章は違反なし", () => {
    expect(check("【礼金なし】高田馬場駅 徒歩6分の1K・25.5㎡ 85,000円")).toEqual([]);
  });
  it.each([
    ["人気の1Kマンション", "人気"],
    ["地域最安の1K", "比較・最上級"],
    ["日当たり良好な1K", "日当たり"],
    ["閑静な住宅街の1K", "周辺環境"],
    ["家具付きの1K", "家具"],
  ])("根拠のない表現を検出する: %s", (title, label) => {
    expect(check(title).join()).toContain(label);
  });
  it("南向きの物件であれば日当たりの表現を許可する", () => {
    expect(check("日当たり良好な1K", undefined, { ...SAMPLE_FACTS, equipment: [...SAMPLE_FACTS.equipment, "南向き"] })).toEqual([]);
  });
  it("事実と異なる数値・条件を検出する", () => {
    expect(check("新築の1K").join()).toContain("新築");
    expect(check("築浅の1K").join()).toContain("築浅");
    expect(check("ペット可の1K").join()).toContain("ペット");
    expect(check("敷金なしの1K").join()).toContain("敷金");
    expect(check("駅徒歩3分の1K").join()).toContain("徒歩分数");
    expect(check("月額75,000円の1K").join()).toContain("金額");
    expect(check("2LDKのお部屋").join()).toContain("間取り");
    expect(check("1K 30.0㎡").join()).toContain("面積");
    expect(check("1K 3階のお部屋").join()).toContain("階数");
  });
  it("徒歩8分の物件に「駅近」と書かない", () => {
    expect(check("駅近の1K", undefined, { ...SAMPLE_FACTS, walkingMinutes: 8 }).join()).toContain("駅近");
  });
});

describe("模擬AIプロバイダー（決定的生成）", () => {
  it("同じ入力から同じ文章を生成する", async () => {
    const a = await provider.generate(SAMPLE_FACTS, opts);
    const b = await provider.generate(SAMPLE_FACTS, opts);
    expect(a).toEqual(b);
    expect(a.title.length).toBeLessThanOrEqual(40);
    expect(a.description).toContain("1K");
  });

  it("番地（詳細住所）を文章に含めない", async () => {
    const c = await provider.generate(SAMPLE_FACTS, opts);
    expect(c.description).not.toMatch(/\d+-\d+-\d+/);
  });

  it("デモ在庫のすべての物件について、事実と矛盾しない文章を生成する", async () => {
    const pool = generateDemoPool();
    for (const rec of pool) {
      const n = rec.source === "ATBB" ? normalizeAtbb(rec.raw as AtbbRaw) : normalizeItandi(rec.raw as ItandiRaw);
      const facts = factsFromNormalized(n);
      for (const tone of ["standard", "friendly", "formal"] as const) {
        const content = await provider.generate(facts, { tone, maxTitleLength: 40 });
        expect(validateContent(content, facts), `${rec.externalId} (${tone}): ${content.title}`).toEqual([]);
        expect(content.title.length).toBeLessThanOrEqual(40);
      }
    }
  });
});
