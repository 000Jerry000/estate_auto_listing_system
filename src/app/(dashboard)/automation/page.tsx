import Link from "next/link";
import { StatusBadge } from "@/components/ui/badge";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { AutomationCard } from "@/components/automation/automation-card";
import { prisma } from "@/lib/db";
import { formatDateTime, formatDuration } from "@/lib/format";
import { JOB_STATUS, JOB_TRIGGER, JOB_TYPE } from "@/lib/labels";
import { currentPermissions } from "@/lib/session";
import { getJobDriver } from "@/server/jobs/driver";
import { ensureAutomationSettings } from "@/server/jobs";
import { AUTOMATION_DEFAULTS } from "@/server/jobs/definitions";

export const metadata = { title: "自動化設定" };

const GROUPS: { title: string; types: string[] }[] = [
  { title: "物件の取得・検知", types: ["COLLECT_ATBB", "COLLECT_ITANDI", "DETECT_CHANGES", "DETECT_DUPLICATES", "MONITOR_AVAILABILITY"] },
  { title: "ジモティー投稿", types: ["GENERATE_CONTENT", "PUBLISH_LISTINGS", "UPDATE_LISTINGS", "DEACTIVATE_LISTINGS"] },
  { title: "エラー処理", types: ["RETRY_ERRORS"] },
];

export default async function AutomationPage() {
  await ensureAutomationSettings();
  const [{ canOperate, isAdmin }, settings, active, recent] = await Promise.all([
    currentPermissions(),
    prisma.automationSetting.findMany(),
    prisma.automationJob.groupBy({ by: ["type"], where: { status: { in: ["QUEUED", "RUNNING"] } }, _count: { _all: true } }),
    prisma.automationJob.findMany({ orderBy: { queuedAt: "desc" }, take: 15, include: { triggeredBy: { select: { name: true } } } }),
  ]);
  const driver = getJobDriver().name;
  const order = AUTOMATION_DEFAULTS.map((d) => d.jobType as string);

  return (
    <>
      <PageHeader title="自動化設定" description="物件の取得・監視・投稿などの自動実行スケジュールを設定します。自動実行がOFFでも「今すぐ実行」で手動実行できます。" />
      <div className="mb-4 rounded-lg border bg-surface px-4 py-2.5 text-xs text-muted-foreground">
        実行方式：
        <span className="font-medium text-foreground">
          {driver === "bullmq" ? "ジョブキュー（BullMQ / Redis）でワーカーが実行" : driver === "serverless" ? "サーバーレス実行（Vercel）" : "アプリ内で実行（Redis 未設定のためインライン実行）"}
        </span>
        ・同じ種類のジョブは同時に1つだけ実行され、スケジュールの重複登録は冪等キーで防止されます。
        {driver === "serverless" && (
          <span className="mt-1 block">
            定期実行は定期実行エンドポイント（/api/cron/tick）が呼び出されたときに、実行時刻を過ぎた自動化をまとめて実行します。呼び出し間隔より短い実行間隔は、次の呼び出しまで待機します。
          </span>
        )}
        {!isAdmin && <span className="ml-1">設定の変更は管理者のみ可能です。</span>}
      </div>

      {GROUPS.map((g) => (
        <section key={g.title} className="mb-6">
          <h2 className="mb-2 text-sm font-semibold text-muted-foreground">{g.title}</h2>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {settings
              .filter((s) => g.types.includes(s.jobType))
              .sort((a, b) => order.indexOf(a.jobType) - order.indexOf(b.jobType))
              .map((s) => (
                <AutomationCard
                  key={s.id}
                  isAdmin={isAdmin}
                  canOperate={canOperate}
                  s={{
                    jobType: s.jobType,
                    name: s.name,
                    description: s.description,
                    enabled: s.enabled,
                    triggerMode: s.triggerMode,
                    intervalMinutes: s.intervalMinutes,
                    batchSize: s.batchSize,
                    maxRetries: s.maxRetries,
                    retryDelaySeconds: s.retryDelaySeconds,
                    lastRunAt: s.lastRunAt?.toISOString() ?? null,
                    nextRunAt: s.nextRunAt?.toISOString() ?? null,
                    lastStatus: s.lastStatus,
                    lastMessage: s.lastMessage,
                    running: active.some((a) => a.type === s.jobType),
                  }}
                />
              ))}
          </div>
        </section>
      ))}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>最近のジョブ</CardTitle>
            <CardDescription>直近15件。すべての履歴は処理履歴・ログで確認できます。</CardDescription>
          </div>
          <Link href="/logs?tab=jobs" className="text-sm text-primary hover:underline">
            すべて表示
          </Link>
        </CardHeader>
        {recent.length ? (
          <Table>
            <THead>
              <TR>
                <TH>登録日時</TH>
                <TH>ジョブ</TH>
                <TH>実行方法</TH>
                <TH>状態</TH>
                <TH>結果</TH>
                <TH className="text-right">試行</TH>
                <TH className="text-right">処理時間</TH>
              </TR>
            </THead>
            <TBody>
              {recent.map((j) => (
                <TR key={j.id}>
                  <TD className="whitespace-nowrap tabular">{formatDateTime(j.queuedAt)}</TD>
                  <TD className="whitespace-nowrap">{JOB_TYPE[j.type]}</TD>
                  <TD className="whitespace-nowrap text-xs">
                    {JOB_TRIGGER[j.trigger]}
                    {j.triggeredBy && <span className="text-muted-foreground">（{j.triggeredBy.name}）</span>}
                  </TD>
                  <TD>
                    <StatusBadge status={JOB_STATUS[j.status]} />
                  </TD>
                  <TD className="max-w-md text-xs">
                    {j.status === "RUNNING" ? `${j.progress}%・${j.progressMessage ?? ""}` : j.error ? <span className="text-red-700">{j.error}</span> : ((j.result as { message?: string } | null)?.message ?? "-")}
                  </TD>
                  <TD className="text-right tabular">
                    {j.attempts}/{j.maxAttempts}
                  </TD>
                  <TD className="text-right tabular">{formatDuration(j.durationMs)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        ) : (
          <EmptyState title="ジョブの実行履歴はありません" />
        )}
      </Card>
    </>
  );
}
