import Link from "next/link";
import { AlertOctagon, Building2, CalendarPlus, CheckCircle2, Clock, RefreshCw, XCircle, Activity } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { StatCard } from "@/components/dashboard/stat-card";
import { AutomationChart, CollectionChart, PublishingChart, SourceChart, StatusChart } from "@/components/charts/dashboard-charts";
import { JOB_STATUS, LOG_STATUS } from "@/lib/labels";
import { formatDateTime, formatRelative } from "@/lib/format";
import { getDashboardData } from "@/server/queries/dashboard";

export const metadata = { title: "ダッシュボード" };

export default async function DashboardPage() {
  const data = await getDashboardData();
  const s = data.stats;
  return (
    <>
      <PageHeader title="ダッシュボード" description="物件の収集から投稿・監視までの稼働状況（すべてデータベースの記録から集計）" />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        <StatCard label="登録物件数" value={s.total} icon={Building2} href="/properties" />
        <StatCard label="本日の新規取得件数" value={s.todayNew} icon={CalendarPlus} href="/properties?sort=created" />
        <StatCard label="投稿済み物件数" value={s.published} icon={CheckCircle2} href="/listings?status=PUBLISHED" />
        <StatCard label="投稿待ち物件数" value={s.waiting} icon={Clock} href="/properties?pub=unpublished&status=AVAILABLE" />
        <StatCard label="募集終了物件数" value={s.ended} icon={XCircle} href="/properties?status=ENDED_ALL" />
        <StatCard label="更新が必要な物件数" value={s.needsUpdate} icon={RefreshCw} href="/listings?status=PENDING_TASKS" emphasis="warning" />
        <StatCard label="エラー発生件数" value={s.errors} icon={AlertOctagon} href="/errors" emphasis="danger" />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <CollectionChart daily={data.daily} />
        <PublishingChart daily={data.daily} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <StatusChart data={data.statusDistribution} />
        <SourceChart data={data.sourceDistribution} />
        <AutomationChart daily={data.daily} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="size-4 text-primary" />
              最近のアクティビティ
            </CardTitle>
            <Link href="/logs" className="text-xs text-primary hover:underline">
              すべてのログ
            </Link>
          </CardHeader>
          <CardContent className="px-0 pb-2">
            {data.activity.length === 0 ? (
              <EmptyState title="アクティビティはまだありません" description="物件取得管理から物件を取得すると、ここに履歴が表示されます。" />
            ) : (
              <ul className="divide-y">
                {data.activity.map((a) => (
                  <li key={a.id} className="flex items-start gap-3 px-5 py-2.5">
                    <span className="mt-0.5">
                      <StatusBadge status={LOG_STATUS[a.status]} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm">
                        {a.propertyId ? (
                          <Link href={`/properties/${a.propertyId}`} className="hover:text-primary hover:underline">
                            {a.message}
                          </Link>
                        ) : (
                          a.message
                        )}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {a.operationLabel}・{formatDateTime(a.createdAt)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>最近のジョブ</CardTitle>
            <Link href="/automation" className="text-xs text-primary hover:underline">
              自動化設定
            </Link>
          </CardHeader>
          <CardContent className="px-0 pb-2">
            {data.recentJobs.length === 0 ? (
              <EmptyState title="実行されたジョブはありません" />
            ) : (
              <ul className="divide-y">
                {data.recentJobs.map((j) => (
                  <li key={j.id} className="px-5 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium">{j.typeLabel}</span>
                      <StatusBadge status={JOB_STATUS[j.status]} />
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                      {formatRelative(j.queuedAt)}・{(j.result as { message?: string } | null)?.message ?? j.error ?? (j.status === "RUNNING" ? j.progressMessage : "")}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            <div className="px-5 pt-2">
              <Badge tone="gray">日付は日本時間（JST）で集計</Badge>
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
