import type { AutomationJob } from "@/generated/prisma/client";
import { JOB_TYPE } from "@/lib/labels";

/** クライアントに返すジョブ情報 */
export function toJobView(j: AutomationJob) {
  return {
    id: j.id,
    type: j.type,
    typeLabel: JOB_TYPE[j.type],
    status: j.status,
    trigger: j.trigger,
    progress: j.progress,
    progressMessage: j.progressMessage,
    result: (j.result as Record<string, unknown> | null) ?? null,
    error: j.error,
    attempts: j.attempts,
    queuedAt: j.queuedAt,
    startedAt: j.startedAt,
    finishedAt: j.finishedAt,
    durationMs: j.durationMs,
  };
}
