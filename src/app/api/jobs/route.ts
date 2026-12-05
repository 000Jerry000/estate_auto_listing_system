import { z } from "zod";
import { apiRoute } from "@/lib/api";
import { prisma } from "@/lib/db";
import { toJobView } from "@/server/queries/jobs";

const query = z.object({
  ids: z.string().max(2000).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export const GET = apiRoute({ body: query }, async ({ body }) => {
  const ids = body.ids ? body.ids.split(",").filter((s) => z.string().uuid().safeParse(s).success).slice(0, 50) : null;
  const jobs = await prisma.automationJob.findMany({
    where: ids ? { id: { in: ids } } : {},
    orderBy: { queuedAt: "desc" },
    take: ids ? undefined : body.limit,
  });
  return { jobs: jobs.map(toJobView) };
});
