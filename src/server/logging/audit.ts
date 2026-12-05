import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { now } from "@/server/clock";
import { sanitize } from "./sanitize";

export interface AuditInput {
  userId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: Record<string, unknown>;
  ipAddress?: string | null;
}

/** 管理者操作の監査ログ */
export async function audit(input: AuditInput) {
  await prisma.auditLog.create({
    data: {
      userId: input.userId ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      details: input.details ? (sanitize(input.details) as Prisma.InputJsonValue) : undefined,
      ipAddress: input.ipAddress ?? null,
      createdAt: now(),
    },
  });
}
