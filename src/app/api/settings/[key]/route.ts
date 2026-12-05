import { apiRoute } from "@/lib/api";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { getSetting, settingSchemas, updateSetting, type SettingKey } from "@/server/settings/system-settings";
import { audit } from "@/server/logging/audit";
import { logExecution } from "@/server/logging/logger";

const LABELS: Record<SettingKey, string> = { monitoring: "募集状況の監視", publishing: "投稿", ai: "文章生成", demo: "デモ" };

function keyOf(raw: string | undefined): SettingKey {
  if (!raw || !(raw in settingSchemas)) throw new NotFoundError("設定が見つかりません。");
  return raw as SettingKey;
}

export const GET = apiRoute({ role: "ADMIN" }, async ({ params }) => ({ value: await getSetting(keyOf(params.key)) }));

export const PATCH = apiRoute({ role: "ADMIN" }, async ({ params, req, user, ip }) => {
  const key = keyOf(params.key);
  const raw = await req.json().catch(() => ({}));
  // 部分更新: 既知の項目のみ受け付け、スキーマで検証
  const patch = settingSchemas[key].partial().strict().parse(raw);
  if (key === "ai" && (patch as { provider?: string }).provider === "anthropic" && !process.env.ANTHROPIC_API_KEY) {
    throw new ConflictError("ANTHROPIC_API_KEY が設定されていないため、Claude を選択できません。");
  }
  const value = await updateSetting(key, patch as never);
  await audit({ userId: user.id, action: "settings.update", entityType: "SystemSetting", entityId: key, details: { fields: Object.keys(patch) }, ipAddress: ip });
  await logExecution({ operation: "SETTINGS", status: "SUCCESS", message: `システム設定「${LABELS[key]}」を変更しました。` });
  return { value, message: `「${LABELS[key]}」の設定を保存しました。` };
});
