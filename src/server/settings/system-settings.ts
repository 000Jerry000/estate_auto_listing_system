import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { prisma, type Db } from "@/lib/db";

/**
 * システム設定（SystemSetting テーブル）。キーごとに Zod スキーマとデフォルト値を持ちます。
 */
export const settingSchemas = {
  monitoring: z.object({
    /** 取得元が「募集終了」等を明示した場合、何回の確認で確定するか */
    explicitConfirmations: z.number().int().min(1).max(5).default(1),
    /** 物件が見つからない（404・一覧に存在しない）状態が何回連続したら「情報削除」と判定するか */
    notFoundThreshold: z.number().int().min(1).max(10).default(3),
    /** 判定不能（通信エラー等）の場合の再試行回数 */
    retryAttempts: z.number().int().min(0).max(5).default(2),
    /** 募集終了物件の再確認期間（日）。この期間内は募集再開を検知します */
    reopenWatchDays: z.number().int().min(0).max(90).default(14),
    /** 募集終了を検知した際、停止タスクを自動実行するか */
    autoDeactivate: z.boolean().default(false),
  }),
  publishing: z.object({
    /** 定期投稿ジョブで「未投稿」の下書きも自動投稿するか（false の場合は投稿予約分のみ） */
    autoPublishDrafts: z.boolean().default(false),
    /** 1掲載あたりの最大画像枚数 */
    maxImages: z.number().int().min(1).max(20).default(10),
    /** 変更検知時に掲載文を自動再生成するか */
    regenerateOnChange: z.boolean().default(true),
    /** 変更検知時に更新タスクを自動実行するか */
    autoUpdate: z.boolean().default(false),
  }),
  ai: z.object({
    provider: z.enum(["mock", "anthropic"]).default("mock"),
    tone: z.enum(["standard", "friendly", "formal"]).default("standard"),
    maxTitleLength: z.number().int().min(20).max(60).default(40),
  }),
  demo: z.object({
    /** 1回の取得で模擬プラットフォームに追加される新着物件数 */
    arrivalsPerCollection: z.number().int().min(0).max(30).default(5),
    /** 次の N 回の投稿を模擬的に失敗させる（エラー処理の確認用） */
    failNextPublishCount: z.number().int().min(0).max(20).default(0),
    /** 模擬外部 API の応答遅延（ミリ秒） */
    latencyMs: z.number().int().min(0).max(3000).default(120),
  }),
} as const;

export type SettingKey = keyof typeof settingSchemas;
export type SettingValue<K extends SettingKey> = z.infer<(typeof settingSchemas)[K]>;

export async function getSetting<K extends SettingKey>(key: K, db: Db = prisma): Promise<SettingValue<K>> {
  const row = await db.systemSetting.findUnique({ where: { key } });
  const schema = settingSchemas[key];
  const parsed = schema.safeParse(row?.value ?? {});
  if (parsed.success) return parsed.data as SettingValue<K>;
  return schema.parse({}) as SettingValue<K>;
}

export async function updateSetting<K extends SettingKey>(
  key: K,
  patch: Partial<SettingValue<K>>,
  db: Db = prisma,
): Promise<SettingValue<K>> {
  const current = await getSetting(key, db);
  const next = settingSchemas[key].parse({ ...current, ...patch }) as SettingValue<K>;
  await db.systemSetting.upsert({
    where: { key },
    create: { key, value: next as Prisma.InputJsonValue },
    update: { value: next as Prisma.InputJsonValue },
  });
  return next;
}

export async function getAllSettings() {
  const entries = await Promise.all(
    (Object.keys(settingSchemas) as SettingKey[]).map(async (k) => [k, await getSetting(k)] as const),
  );
  return Object.fromEntries(entries) as { [K in SettingKey]: SettingValue<K> };
}

/** 投稿失敗シミュレーションのカウンタを原子的に1減らし、失敗させるべきなら true */
export async function consumeFailPublishToken(): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT key FROM "SystemSetting" WHERE key = 'demo' FOR UPDATE`;
    const demo = await getSetting("demo", tx);
    if (demo.failNextPublishCount <= 0) return false;
    await updateSetting("demo", { failNextPublishCount: demo.failNextPublishCount - 1 }, tx);
    return true;
  });
}
