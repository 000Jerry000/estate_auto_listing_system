import { prisma } from "@/lib/db";
import { collectFromSource } from "@/server/collection/service";
import { generateListingContent } from "@/server/content/service";
import { publishListing } from "@/server/publishing/service";

/** ATBB から収集し、画像のある最初の物件を投稿済みにする */
export async function collectAndPublishOne() {
  await collectFromSource("ATBB");
  const property = await prisma.property.findFirstOrThrow({
    where: { sourceCode: "ATBB", duplicateOfId: null, images: { some: {} } },
    orderBy: { displayId: "asc" },
  });
  const listing = await generateListingContent(property.id, {});
  const outcome = await publishListing(listing.id, {});
  if (!outcome.ok) throw new Error(outcome.message);
  return { property, listingId: listing.id, outcome };
}
