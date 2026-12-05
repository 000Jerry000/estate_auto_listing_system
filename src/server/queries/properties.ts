import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";

export const PAGE_SIZE = 20;

export const propertyFilterSchema = z.object({
  q: z.string().trim().max(100).optional(),
  addr: z.string().trim().max(100).optional(),
  source: z.enum(["ATBB", "ITANDI"]).optional().catch(undefined),
  rentMin: z.coerce.number().int().min(0).optional().catch(undefined),
  rentMax: z.coerce.number().int().min(0).optional().catch(undefined),
  plan: z.string().max(10).optional(),
  status: z.string().max(20).optional(),
  pub: z.string().max(20).optional(),
  dup: z.enum(["merged", "candidates"]).optional().catch(undefined),
  sort: z.enum(["collected", "created", "rent_asc", "rent_desc", "updated"]).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(100000).optional().catch(undefined),
});
export type PropertyFilters = z.infer<typeof propertyFilterSchema>;

export function buildPropertyWhere(f: PropertyFilters): Prisma.PropertyWhereInput {
  const and: Prisma.PropertyWhereInput[] = [];
  if (f.q) and.push({ OR: [{ name: { contains: f.q, mode: "insensitive" } }, { sourcePropertyId: { contains: f.q } }, ...(/^#?\d+$/.test(f.q) ? [{ displayId: Number(f.q.replace("#", "")) }] : [])] });
  if (f.addr) and.push({ address: { contains: f.addr } });
  if (f.source) and.push({ sourceCode: f.source });
  if (f.rentMin !== undefined) and.push({ rent: { gte: f.rentMin } });
  if (f.rentMax !== undefined) and.push({ rent: { lte: f.rentMax } });
  if (f.plan) and.push({ floorPlan: f.plan });
  if (f.status === "ENDED_ALL") and.push({ recruitmentStatus: { in: ["ENDED", "CONTRACTED", "DELISTED", "DELETED"] } });
  else if (f.status) and.push({ recruitmentStatus: f.status as Prisma.EnumRecruitmentStatusFilter["equals"] });
  if (f.pub === "unpublished") and.push({ OR: [{ listing: { is: null } }, { listing: { status: "DRAFT" } }] });
  else if (f.pub) and.push({ listing: { status: f.pub as Prisma.EnumListingStatusFilter["equals"] } });
  if (f.dup === "merged") and.push({ duplicateOfId: { not: null } });
  if (f.dup === "candidates") and.push({ OR: [{ duplicateCandidatesA: { some: { status: "PENDING" } } }, { duplicateCandidatesB: { some: { status: "PENDING" } } }] });
  return and.length ? { AND: and } : {};
}

const ORDER: Record<NonNullable<PropertyFilters["sort"]>, Prisma.PropertyOrderByWithRelationInput[]> = {
  collected: [{ lastCollectedAt: { sort: "desc", nulls: "last" } }, { displayId: "desc" }],
  created: [{ createdAt: "desc" }],
  rent_asc: [{ rent: "asc" }],
  rent_desc: [{ rent: "desc" }],
  updated: [{ updatedAt: "desc" }],
};

export async function listProperties(f: PropertyFilters) {
  const where = buildPropertyWhere(f);
  const page = f.page ?? 1;
  const [total, rows] = await Promise.all([
    prisma.property.count({ where }),
    prisma.property.findMany({
      where,
      orderBy: ORDER[f.sort ?? "collected"],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        displayId: true,
        name: true,
        address: true,
        rent: true,
        managementFee: true,
        floorPlan: true,
        area: true,
        sourceCode: true,
        recruitmentStatus: true,
        updatedAt: true,
        lastCollectedAt: true,
        needsUpdate: true,
        duplicateOfId: true,
        images: { select: { url: true }, orderBy: { sortOrder: "asc" }, take: 1 },
        listing: { select: { id: true, status: true } },
        _count: { select: { duplicateCandidatesA: { where: { status: "PENDING" } }, duplicateCandidatesB: { where: { status: "PENDING" } } } },
      },
    }),
  ]);
  return { total, page, pageSize: PAGE_SIZE, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)), rows };
}

export type PropertyRow = Awaited<ReturnType<typeof listProperties>>["rows"][number];

export async function getPropertyDetail(id: string) {
  if (!z.string().uuid().safeParse(id).success) return null;
  const property = await prisma.property.findUnique({
    where: { id },
    include: {
      source: true,
      images: { orderBy: { sortOrder: "asc" } },
      histories: { orderBy: { createdAt: "desc" }, take: 50 },
      changes: { orderBy: { detectedAt: "desc" }, take: 50 },
      listing: { include: { histories: { orderBy: { createdAt: "desc" }, take: 30, include: { actor: { select: { name: true } } } }, template: { select: { name: true } } } },
      duplicateOf: { select: { id: true, displayId: true, name: true } },
      duplicates: { select: { id: true, displayId: true, name: true, sourceCode: true } },
      duplicateCandidatesA: { include: { propertyB: { select: { id: true, displayId: true, name: true, sourceCode: true } } } },
      duplicateCandidatesB: { include: { propertyA: { select: { id: true, displayId: true, name: true, sourceCode: true } } } },
    },
  });
  if (!property) return null;
  const sourceRecord = await prisma.demoSourceRecord.findUnique({ where: { source_externalId: { source: property.sourceCode, externalId: property.sourcePropertyId } }, select: { id: true, status: true } });
  const templates = await prisma.listingTemplate.findMany({ select: { id: true, name: true, isDefault: true }, orderBy: { createdAt: "asc" } });
  return { property, sourceRecord, templates };
}

export type PropertyDetail = NonNullable<Awaited<ReturnType<typeof getPropertyDetail>>>;
