import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { runAvailabilityMonitoring } from "@/server/monitoring/service";
import { executeDeactivation } from "@/server/publishing/service";
import { updateSourceRecord } from "@/server/demo/simulator";
import { updateSetting } from "@/server/settings/system-settings";
import { resetWorld } from "../helpers/fixtures";
import { collectAndPublishOne } from "../helpers/flow";

describe("募集状況の監視と掲載停止", () => {
  beforeEach(async () => {
    await resetWorld();
  });

  it("取得元で1回見つからないだけでは募集終了にせず、掲載も停止しない", async () => {
    const { property, listingId } = await collectAndPublishOne();
    await updateSourceRecord("ATBB", property.sourcePropertyId, { status: "DELETED" });

    const summary = await runAvailabilityMonitoring({ propertyIds: [property.id] });
    expect(summary.underReview).toBe(1);
    expect(summary.deactivationTasks).toBe(0);
    const p = await prisma.property.findUniqueOrThrow({ where: { id: property.id } });
    expect(p.recruitmentStatus).toBe("UNDER_REVIEW");
    expect(p.missingCount).toBe(1);
    expect((await prisma.listing.findUniqueOrThrow({ where: { id: listingId } })).status).toBe("PUBLISHED");
  });

  it("連続で見つからない場合は閾値に達した時点で停止タスクを作成する", async () => {
    const { property, listingId } = await collectAndPublishOne();
    await updateSourceRecord("ATBB", property.sourcePropertyId, { status: "DELETED" });
    for (let i = 0; i < 3; i++) await runAvailabilityMonitoring({ propertyIds: [property.id] });
    expect((await prisma.property.findUniqueOrThrow({ where: { id: property.id } })).recruitmentStatus).toBe("DELETED");
    expect((await prisma.listing.findUniqueOrThrow({ where: { id: listingId } })).status).toBe("DEACTIVATE_PENDING");
  });

  it("取得元が募集終了を明示したら停止タスクを作成し、停止実行で停止済みになる", async () => {
    const { property, listingId } = await collectAndPublishOne();
    await updateSourceRecord("ATBB", property.sourcePropertyId, { status: "ENDED" });

    const summary = await runAvailabilityMonitoring({ propertyIds: [property.id] });
    expect(summary.deactivationTasks).toBe(1);
    expect((await prisma.property.findUniqueOrThrow({ where: { id: property.id } })).recruitmentStatus).toBe("ENDED");
    expect((await prisma.listing.findUniqueOrThrow({ where: { id: listingId } })).status).toBe("DEACTIVATE_PENDING");

    const res = await executeDeactivation(listingId);
    expect(res.ok).toBe(true);
    const listing = await prisma.listing.findUniqueOrThrow({ where: { id: listingId } });
    expect(listing.status).toBe("DEACTIVATED");
    const remote = await prisma.demoJimotyListing.findUniqueOrThrow({ where: { externalId: listing.externalListingId! } });
    expect(remote.status).not.toBe("active");
    // 停止後は関連する変更が「反映済み」になる
    expect(await prisma.propertyChange.count({ where: { propertyId: property.id, updateStatus: "PENDING" } })).toBe(0);
  });

  it("確認回数 2 の設定では、募集終了の表示を2回連続で確認してから確定する", async () => {
    await updateSetting("monitoring", { explicitConfirmations: 2 });
    const { property, listingId } = await collectAndPublishOne();
    await updateSourceRecord("ATBB", property.sourcePropertyId, { status: "ENDED" });

    await runAvailabilityMonitoring({ propertyIds: [property.id] });
    let p = await prisma.property.findUniqueOrThrow({ where: { id: property.id } });
    expect(p.recruitmentStatus).toBe("UNDER_REVIEW");
    expect(p.explicitEndCount).toBe(1);
    expect((await prisma.listing.findUniqueOrThrow({ where: { id: listingId } })).status).toBe("PUBLISHED");

    await runAvailabilityMonitoring({ propertyIds: [property.id] });
    p = await prisma.property.findUniqueOrThrow({ where: { id: property.id } });
    expect(p.recruitmentStatus).toBe("ENDED");
    expect((await prisma.listing.findUniqueOrThrow({ where: { id: listingId } })).status).toBe("DEACTIVATE_PENDING");
  });
});
