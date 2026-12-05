import type { Prisma } from "@/generated/prisma/client";
import type { OperationType, SourceCode } from "@/generated/prisma/enums";
import { prisma, type Db } from "@/lib/db";
import { errorMessage, isRecoverable } from "@/lib/errors";
import { now } from "@/server/clock";
import { redactString, sanitize } from "./sanitize";

export interface RecordErrorInput {
  error: unknown;
  errorType?: string;
  operation: OperationType;
  propertyId?: string | null;
  listingId?: string | null;
  source?: SourceCode | null;
  jobId?: string | null;
  /** 再試行時に実行する処理の情報（例: { action: "publish", listingId }） */
  retryPayload?: Record<string, unknown> | null;
  recoverable?: boolean;
}

export async function recordError(input: RecordErrorInput, db: Db = prisma) {
  const err = input.error;
  const recoverable = input.recoverable ?? (isRecoverable(err) && !!input.retryPayload);
  const name = input.errorType ?? (err instanceof Error ? err.name : "UnknownError");
  return db.errorLog.create({
    data: {
      errorType: name,
      message: redactString(errorMessage(err)),
      detail: err instanceof Error && err.stack ? redactString(err.stack.split("\n").slice(0, 6).join("\n")) : null,
      operation: input.operation,
      propertyId: input.propertyId ?? null,
      listingId: input.listingId ?? null,
      source: input.source ?? null,
      jobId: input.jobId ?? null,
      recoverable,
      retryStatus: recoverable ? "PENDING" : "NOT_RETRYABLE",
      retryPayload: input.retryPayload ? (sanitize(input.retryPayload) as Prisma.InputJsonValue) : undefined,
      createdAt: now(),
    },
  });
}
