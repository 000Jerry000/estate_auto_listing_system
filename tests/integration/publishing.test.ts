import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { collectFromSource } from "@/server/collection/service";
import { generateListingContent } from "@/server/content/service";
import { runChangeDetection } from "@/server/changes/service";
import { publishListing, updatePublishedListing } from "@/server/publishing/service";
import { updateSourceRecord } from "@/server/demo/simulator";
import { resetWorld } from "../helpers/fixtures";
import { collectAndPublishOne } from "../helpers/flow";

describe("投稿（模擬ジモティー）", () => {
  beforeEach(async () => {
    await resetWorld();
  });

  it("同じ掲載を同時に投稿しても、ジモティー側の掲載は1件のみ（重複投稿の防止）", async () => {
    await collectFromSource("ATBB");
    const property = await prisma.property.findFirstOrThrow({ where: { images: { some: {} } }, orderBy: { displayId: "asc" } });
    const listing = await generateListingContent(property.id, {});

    const results = await Promise.allSettled([publishListing(listing.id), publishListing(listing.id), publishListing(listing.id)]);
    const succeeded = results.filter((r) => r.status === "fulfilled" && r.value.ok);
    expect(succeeded).toHaveLength(1);
    expect(await prisma.demoJimotyListing.count()).toBe(1);

    const saved = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
    expect(saved.status).toBe("PUBLISHED");
    expect(saved.externalListingId).toMatch(/^DEMO-JMT-/);
    expect(saved.isSimulated).toBe(true);

    // 投稿済みの掲載を再投稿しようとしても拒否される
    await expect(publishListing(listing.id)).rejects.toThrow("既に投稿済み");
    expect(await prisma.demoJimotyListing.count()).toBe(1);
  });

  it("模擬投稿の結果は「模擬」であることを明示する（実際に掲載されたとは表示しない）", async () => {
    const { outcome } = await collectAndPublishOne();
    expect(outcome.simulated).toBe(true);
    expect(outcome.message).toContain("実際には掲載されていません");
  });

  it("取得元で賃料が変わると更新待ちになり、更新すると掲載内容に反映される", async () => {
    const { property, listingId } = await collectAndPublishOne();
    const newRent = property.rent - 3000;
    await updateSourceRecord("ATBB", property.sourcePropertyId, { rent: newRent });

    const res = await runChangeDetection({ full: true });
    expect(res.changed).toBe(1);

    const updated = await prisma.property.findUniqueOrThrow({ where: { id: property.id } });
    expect(updated.rent).toBe(newRent);
    const change = await prisma.propertyChange.findFirstOrThrow({ where: { propertyId: property.id, field: "rent" } });
    expect(change.updateStatus).toBe("PENDING");
    const pending = await prisma.listing.findUniqueOrThrow({ where: { id: listingId } });
    expect(pending.status).toBe("UPDATE_PENDING");

    const out = await updatePublishedListing(listingId);
    expect(out.ok).toBe(true);
    const listing = await prisma.listing.findUniqueOrThrow({ where: { id: listingId } });
    expect(listing.status).toBe("PUBLISHED");
    const remote = await prisma.demoJimotyListing.findUniqueOrThrow({ where: { externalId: listing.externalListingId! } });
    expect(remote.price).toBe(newRent);
    expect((await prisma.propertyChange.findUniqueOrThrow({ where: { id: change.id } })).updateStatus).toBe("APPLIED");
  });
});
