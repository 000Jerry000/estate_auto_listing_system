import type { Prisma } from "@/generated/prisma/client";
import type { LogStatus, OperationType, SourceCode } from "@/generated/prisma/enums";
import { prisma, type Db } from "@/lib/db";
import { now } from "@/server/clock";
import { redactString, sanitize } from "./sanitize";

export interface ExecutionLogInput {
  operation: OperationType;
  status: LogStatus;
  message: string;
  propertyId?: string | null;
  source?: SourceCode | null;
  jobId?: string | null;
  durationMs?: number | null;
  errorMessage?: string | null;
  metadata?: Record<string, unknown> | null;
}

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 } as const;
type Level = keyof typeof LEVELS;
const currentLevel = (process.env.LOG_LEVEL as Level) ?? "info";

export function consoleLog(level: Level, message: string, meta?: Record<string, unknown>) {
  if (LEVELS[level] < LEVELS[currentLevel]) return;
  if (process.env.NODE_ENV === "test" || process.env.SILENT_LOGS === "1") return;
  const line = JSON.stringify({ t: new Date().toISOString(), level, msg: redactString(message), ...(meta ? sanitize(meta) : {}) });
  (level === "error" ? console.error : level === "warn" ? console.warn : console.log)(line);
}

/** 実行ログを DB に保存します（秘密情報はマスクされます）。 */
export async function logExecution(input: ExecutionLogInput, db: Db = prisma) {
  const data: Prisma.ExecutionLogUncheckedCreateInput = {
    operation: input.operation,
    status: input.status,
    message: redactString(input.message),
    propertyId: input.propertyId ?? null,
    source: input.source ?? null,
    jobId: input.jobId ?? null,
    durationMs: input.durationMs ?? null,
    errorMessage: input.errorMessage ? redactString(input.errorMessage) : null,
    metadata: input.metadata ? (sanitize(input.metadata) as Prisma.InputJsonValue) : undefined,
    createdAt: now(),
  };
  try {
    await db.executionLog.create({ data });
  } catch (err) {
    consoleLog("error", "failed to persist execution log", { err: String(err) });
  }
  consoleLog(input.status === "FAILURE" ? "error" : input.status === "WARNING" ? "warn" : "info", input.message, {
    operation: input.operation,
    propertyId: input.propertyId,
    jobId: input.jobId,
  });
}
