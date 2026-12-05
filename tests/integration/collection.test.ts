import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { collectFromSource } from "@/server/collection/service";
import { resetWorld } from "../helpers/fixtures";

describe("物件収集（ATBB / ITANDI BB 模擬アダプター → 正規化 → DB）", () => {
  beforeEach(async () => {
    await resetWorld();
  });

  it("取得元の物件を正規化して登録し、収集履歴を残す", async () => {
    const res = await collectFromSource("ATBB");
    expect(res.fetched).toBe(8);
    expect(res.created).toBe(8);
    const props = await prisma.property.findMany({ where: { sourceCode: "ATBB" } });
    expect(props).toHaveLength(8);
    for (const p of props) {
      expect(p.rent).toBeGreaterThan(0);
      expect(p.normalizedAddress).not.toBe("");
      expect(p.recruitmentStatus).toBe("AVAILABLE");
    }
    const run = await prisma.collectionRun.findUniqueOrThrow({ where: { id: res.runId } });
    expect(run.status).toBe("SUCCEEDED");
  });

  it("再取得しても物件は重複登録されない（変更がなければ未変更として扱う）", async () => {
    await collectFromSource("ATBB");
    const second = await collectFromSource("ATBB");
    expect(second.created).toBe(0);
    expect(await prisma.property.count()).toBe(8);
  });

  it("両方の取得元から収集でき、同一物件は重複候補として記録される（自動統合しない）", async () => {
    await collectFromSource("ATBB");
    const it2 = await collectFromSource("ITANDI");
    expect(it2.created).toBe(8);
    expect(await prisma.property.count()).toBe(16);
    // 統合は管理者の確認後のみ
    expect(await prisma.property.count({ where: { duplicateOfId: { not: null } } })).toBe(0);
  });
});
