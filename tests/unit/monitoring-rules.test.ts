import { describe, expect, it } from "vitest";
import { decideAvailability } from "@/server/monitoring/rules";

const rules = { explicitConfirmations: 1, notFoundThreshold: 3 };

describe("募集状況の判定ルール", () => {
  it("1回見つからなかっただけでは募集終了にしない（確認中にする）", () => {
    const d = decideAvailability({ status: "AVAILABLE", missingCount: 0 }, "NOT_FOUND", rules);
    expect(d.nextStatus).toBe("UNDER_REVIEW");
    expect(d.nextMissingCount).toBe(1);
    expect(d.deactivate).toBe(false);
    expect(d.reason).toContain("1/3");
  });

  it("連続未検出が閾値に達したら情報削除と判定し、停止タスクを作成する", () => {
    const d = decideAvailability({ status: "UNDER_REVIEW", missingCount: 2 }, "NOT_FOUND", rules);
    expect(d.nextStatus).toBe("DELETED");
    expect(d.deactivate).toBe(true);
  });

  it("取得元が募集終了を明示した場合は確定する（確認回数 1）", () => {
    const d = decideAvailability({ status: "AVAILABLE", missingCount: 0 }, "ENDED", rules);
    expect(d.nextStatus).toBe("ENDED");
    expect(d.deactivate).toBe(true);
  });

  it("確認回数 2 の設定では、1回目は確認中・2回目で確定する", () => {
    const r2 = { explicitConfirmations: 2, notFoundThreshold: 3 };
    const first = decideAvailability({ status: "AVAILABLE", missingCount: 0, explicitCount: 0 }, "ENDED", r2);
    expect(first.nextStatus).toBe("UNDER_REVIEW");
    expect(first.deactivate).toBe(false);
    expect(first.nextExplicitCount).toBe(1);

    const second = decideAvailability({ status: first.nextStatus, missingCount: first.nextMissingCount, explicitCount: first.nextExplicitCount }, "ENDED", r2);
    expect(second.nextStatus).toBe("ENDED");
    expect(second.deactivate).toBe(true);
  });

  it("募集中が確認されたら明示回数・未検出回数をリセットする", () => {
    const d = decideAvailability({ status: "UNDER_REVIEW", missingCount: 2, explicitCount: 1 }, "AVAILABLE", rules);
    expect(d).toMatchObject({ nextStatus: "AVAILABLE", nextMissingCount: 0, nextExplicitCount: 0, reopened: false });
  });

  it("募集終了後に募集中へ戻った場合は募集再開と判定する", () => {
    const d = decideAvailability({ status: "ENDED", missingCount: 0 }, "AVAILABLE", rules);
    expect(d.nextStatus).toBe("AVAILABLE");
    expect(d.reopened).toBe(true);
  });

  it("判定不能（通信エラー等）の場合は状態を変更しない", () => {
    const d = decideAvailability({ status: "AVAILABLE", missingCount: 1, explicitCount: 0 }, "UNKNOWN", rules);
    expect(d).toMatchObject({ nextStatus: "AVAILABLE", nextMissingCount: 1, deactivate: false });
  });
});
