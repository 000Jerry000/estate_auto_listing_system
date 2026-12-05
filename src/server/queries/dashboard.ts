import { prisma } from "@/lib/db";
import { JOB_TYPE, OPERATION_TYPE, RECRUITMENT_STATUS, SOURCE_LABEL } from "@/lib/labels";
import { startOfJstDay } from "@/server/clock";

const DAYS = 14;

function dayKeys(): string[] {
  const keys: string[] = [];
  const today = startOfJstDay();
  for (let i = DAYS - 1; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 86_400_000 + 9 * 3600_000);
    keys.push(d.toISOString().slice(0, 10));
  }
  return keys;
}

type DayRow = { day: string; n: bigint | number };

async function countByDay(sql: Promise<DayRow[]>) {
  const rows = await sql;
  return new Map(rows.map((r) => [r.day, Number(r.n)]));
}

/** ダッシュボードの統計（すべて DB のレコードから集計） */
export async function getDashboardData() {
  const today = startOfJstDay();
  const since = new Date(today.getTime() - (DAYS - 1) * 86_400_000);

  const [total, todayNew, published, waiting, ended, needsUpdate, errors, statusGroups, sourceGroups] = await Promise.all([
    prisma.property.count({ where: { duplicateOfId: null } }),
    prisma.property.count({ where: { createdAt: { gte: today } } }),
    prisma.listing.count({ where: { status: { in: ["PUBLISHED", "UPDATE_PENDING", "UPDATING"] } } }),
    prisma.property.count({
      where: {
        recruitmentStatus: "AVAILABLE",
        duplicateOfId: null,
        OR: [{ listing: { is: null } }, { listing: { status: { in: ["DRAFT", "PREPARING", "ERROR"] } } }],
      },
    }),
    prisma.property.count({ where: { recruitmentStatus: { in: ["ENDED", "CONTRACTED", "DELISTED", "DELETED"] } } }),
    prisma.property.count({ where: { OR: [{ needsUpdate: true }, { listing: { status: { in: ["UPDATE_PENDING", "DEACTIVATE_PENDING"] } } }] } }),
    prisma.errorLog.count({ where: { retryStatus: { not: "RESOLVED" } } }),
    prisma.property.groupBy({ by: ["recruitmentStatus"], _count: { _all: true }, where: { duplicateOfId: null } }),
    prisma.property.groupBy({ by: ["sourceCode"], _count: { _all: true } }),
  ]);

  const [collected, changes, publishes, updates, deactivations, jobsOk, jobsFailed] = await Promise.all([
    countByDay(prisma.$queryRaw<DayRow[]>`SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tokyo', 'YYYY-MM-DD') AS day, count(*) AS n FROM "Property" WHERE "createdAt" >= ${since} GROUP BY 1`),
    countByDay(prisma.$queryRaw<DayRow[]>`SELECT to_char(("detectedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tokyo', 'YYYY-MM-DD') AS day, count(DISTINCT "propertyId") AS n FROM "PropertyChange" WHERE "detectedAt" >= ${since} AND field <> 'recruitmentStatus' GROUP BY 1`),
    countByDay(prisma.$queryRaw<DayRow[]>`SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tokyo', 'YYYY-MM-DD') AS day, count(*) AS n FROM "ListingHistory" WHERE "createdAt" >= ${since} AND action IN ('PUBLISH','REPUBLISH') AND "toStatus" = 'PUBLISHED' GROUP BY 1`),
    countByDay(prisma.$queryRaw<DayRow[]>`SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tokyo', 'YYYY-MM-DD') AS day, count(*) AS n FROM "ListingHistory" WHERE "createdAt" >= ${since} AND action = 'UPDATE' AND "toStatus" = 'PUBLISHED' GROUP BY 1`),
    countByDay(prisma.$queryRaw<DayRow[]>`SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tokyo', 'YYYY-MM-DD') AS day, count(*) AS n FROM "ListingHistory" WHERE "createdAt" >= ${since} AND action = 'DEACTIVATE' AND "toStatus" = 'DEACTIVATED' GROUP BY 1`),
    countByDay(prisma.$queryRaw<DayRow[]>`SELECT to_char(("queuedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tokyo', 'YYYY-MM-DD') AS day, count(*) AS n FROM "AutomationJob" WHERE "queuedAt" >= ${since} AND status = 'SUCCEEDED' GROUP BY 1`),
    countByDay(prisma.$queryRaw<DayRow[]>`SELECT to_char(("queuedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tokyo', 'YYYY-MM-DD') AS day, count(*) AS n FROM "AutomationJob" WHERE "queuedAt" >= ${since} AND status = 'FAILED' GROUP BY 1`),
  ]);

  const keys = dayKeys();
  const label = (k: string) => `${Number(k.slice(5, 7))}/${Number(k.slice(8, 10))}`;
  const daily = keys.map((k) => ({
    day: label(k),
    collected: collected.get(k) ?? 0,
    changes: changes.get(k) ?? 0,
    published: publishes.get(k) ?? 0,
    updated: updates.get(k) ?? 0,
    deactivated: deactivations.get(k) ?? 0,
    jobsOk: jobsOk.get(k) ?? 0,
    jobsFailed: jobsFailed.get(k) ?? 0,
  }));

  const statusOrder = Object.keys(RECRUITMENT_STATUS) as (keyof typeof RECRUITMENT_STATUS)[];
  const statusDistribution = statusOrder.map((s) => ({
    name: RECRUITMENT_STATUS[s].label,
    value: statusGroups.find((g) => g.recruitmentStatus === s)?._count._all ?? 0,
  }));
  const sourceDistribution = (["ATBB", "ITANDI"] as const).map((s) => ({
    name: SOURCE_LABEL[s],
    value: sourceGroups.find((g) => g.sourceCode === s)?._count._all ?? 0,
  }));

  const activity = await prisma.executionLog.findMany({
    where: { operation: { not: "JOB" }, OR: [{ status: { in: ["SUCCESS", "WARNING", "FAILURE"] } }, { message: { contains: "検知" } }] },
    orderBy: { createdAt: "desc" },
    take: 12,
    select: { id: true, operation: true, status: true, message: true, createdAt: true, propertyId: true },
  });

  const recentJobs = await prisma.automationJob.findMany({ orderBy: { queuedAt: "desc" }, take: 6 });

  return {
    stats: { total, todayNew, published, waiting, ended, needsUpdate, errors },
    daily,
    statusDistribution,
    sourceDistribution,
    activity: activity.map((a) => ({ ...a, operationLabel: OPERATION_TYPE[a.operation] })),
    recentJobs: recentJobs.map((j) => ({ ...j, typeLabel: JOB_TYPE[j.type] })),
  };
}

export type DashboardData = Awaited<ReturnType<typeof getDashboardData>>;
