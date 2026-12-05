import { z } from "zod";
import { apiRoute } from "@/lib/api";
import { prisma } from "@/lib/db";
import { NotFoundError } from "@/lib/errors";
import { JOB_TYPE } from "@/lib/labels";
import { now } from "@/server/clock";
import { audit } from "@/server/logging/audit";
import { logExecution } from "@/server/logging/logger";

const JOB_TYPES = Object.keys(JOB_TYPE) as [keyof typeof JOB_TYPE, ...(keyof typeof JOB_TYPE)[]];

const body = z.object({
  enabled: z.boolean().optional(),
  triggerMode: z.enum(["INTERVAL", "AFTER_COLLECTION"]).optional(),
  intervalMinutes: z.number().int().min(5, "実行間隔は5分以上にしてください").max(10080, "実行間隔は7日以内にしてください").optional(),
  batchSize: z.number().int().min(1).max(500).optional(),
  maxRetries: z.number().int().min(0).max(10).optional(),
  retryDelaySeconds: z.number().int().min(5).max(3600).optional(),
});

export const PATCH = apiRoute({ role: "ADMIN", body }, async ({ params, body, user, ip }) => {
  const type = z.enum(JOB_TYPES).safeParse(params.type);
  if (!type.success) throw new NotFoundError("自動化設定が見つかりません。");
  const current = await prisma.automationSetting.findUnique({ where: { jobType: type.data } });
  if (!current) throw new NotFoundError("自動化設定が見つかりません。");
  const next = { ...current, ...body };
  // 間隔実行が有効なら次回実行時刻を再計算、それ以外は予定なし
  const nextRunAt =
    next.enabled && next.triggerMode === "INTERVAL"
      ? body.intervalMinutes !== undefined || body.enabled !== undefined || body.triggerMode !== undefined || !current.nextRunAt
        ? new Date(now().getTime() + next.intervalMinutes * 60_000)
        : current.nextRunAt
      : null;
  const updated = await prisma.automationSetting.update({ where: { jobType: type.data }, data: { ...body, nextRunAt } });
  await audit({ userId: user.id, action: "automation.update", entityType: "AutomationSetting", entityId: type.data, details: body, ipAddress: ip });
  await logExecution({ operation: "SETTINGS", status: "SUCCESS", message: `自動化設定「${JOB_TYPE[type.data]}」を変更しました。` });
  return { setting: updated, message: `「${JOB_TYPE[type.data]}」の設定を保存しました。` };
});
