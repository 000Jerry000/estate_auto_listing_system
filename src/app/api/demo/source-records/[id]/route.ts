import { z } from "zod";
import { apiRoute } from "@/lib/api";
import { prisma } from "@/lib/db";
import { NotFoundError } from "@/lib/errors";
import { DEMO_SOURCE_STATUS, SOURCE_LABEL } from "@/lib/labels";
import { updateSourceRecord } from "@/server/demo/simulator";
import { audit } from "@/server/logging/audit";

const body = z
  .object({
    rent: z.number().int().min(1000).max(10_000_000).optional(),
    managementFee: z.number().int().min(0).max(1_000_000).optional(),
    status: z.enum(["ACTIVE", "ENDED", "CONTRACTED", "DELISTED", "DELETED"]).optional(),
  })
  .refine((b) => b.rent !== undefined || b.managementFee !== undefined || b.status !== undefined, "変更内容を指定してください");

/**
 * デモ用: 模擬取得元（ATBB / ITANDI BB）上の物件データを変更します。
 * 実プラットフォームには一切アクセスしません（INTEGRATION_MODE=demo のみ）。
 */
export const PATCH = apiRoute({ role: "OPERATOR", body }, async ({ params, body, user, ip }) => {
  if (process.env.INTEGRATION_MODE && process.env.INTEGRATION_MODE !== "demo") throw new NotFoundError("デモモードでのみ利用できます。");
  if (!z.string().uuid().safeParse(params.id).success) throw new NotFoundError("取得元データが見つかりません。");
  const record = await prisma.demoSourceRecord.findUnique({ where: { id: params.id } });
  if (!record) throw new NotFoundError("取得元データが見つかりません。");
  const updated = await updateSourceRecord(record.source, record.externalId, body);
  await audit({ userId: user.id, action: "demo.source.update", entityType: "DemoSourceRecord", entityId: record.id, details: body, ipAddress: ip });
  const parts = [
    body.rent !== undefined ? `賃料を${body.rent.toLocaleString("ja-JP")}円` : null,
    body.managementFee !== undefined ? `管理費を${body.managementFee.toLocaleString("ja-JP")}円` : null,
    body.status ? `掲載状態を「${DEMO_SOURCE_STATUS[body.status].label}」` : null,
  ].filter(Boolean);
  return { record: { id: updated.id, status: updated.status }, message: `${SOURCE_LABEL[record.source]}（模擬）上の ${record.externalId} の${parts.join("・")}に変更しました。次回の取得・監視で検知されます。` };
});
