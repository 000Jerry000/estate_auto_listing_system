import { apiRoute } from "@/lib/api";
import { prisma } from "@/lib/db";
import { NotFoundError } from "@/lib/errors";
import { toJobView } from "@/server/queries/jobs";

export const GET = apiRoute({}, async ({ params }) => {
  const job = await prisma.automationJob.findUnique({ where: { id: params.id } }).catch(() => null);
  if (!job) throw new NotFoundError("ジョブが見つかりません。");
  return { job: toJobView(job) };
});
