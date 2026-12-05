import { Clock, Database, PlugZap, TriangleAlert } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge, Badge } from "@/components/ui/badge";
import { DemoNotice, EmptyState, PageHeader } from "@/components/ui/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { CollectionNav } from "@/components/collection/collection-nav";
import { CollectionPanel } from "@/components/collection/collection-panel";
import { SourceTestButton } from "@/components/collection/source-test-button";
import { prisma } from "@/lib/db";
import { formatDateTime, formatDuration, formatInterval, formatRelative } from "@/lib/format";
import { CONNECTION_STATUS, JOB_STATUS, SOURCE_LABEL } from "@/lib/labels";
import { currentPermissions } from "@/lib/session";
import { now } from "@/server/clock";

export const metadata = { title: "物件取得管理" };

export default async function CollectionPage() {
  const [{ canOperate }, sources, runs, counts, schedules] = await Promise.all([
    currentPermissions(),
    prisma.propertySource.findMany({ orderBy: { code: "asc" } }),
    prisma.collectionRun.findMany({ orderBy: { startedAt: "desc" }, take: 20, include: { source: { select: { code: true } }, job: { select: { trigger: true } } } }),
    prisma.property.groupBy({ by: ["sourceCode", "recruitmentStatus"], _count: { _all: true }, where: { duplicateOfId: null } }),
    prisma.automationSetting.findMany({ where: { jobType: { in: ["COLLECT_ATBB", "COLLECT_ITANDI"] } } }),
  ]);
  const ts = now();
  const count = (code: string, statuses?: string[]) => counts.filter((c) => c.sourceCode === code && (!statuses || statuses.includes(c.recruitmentStatus))).reduce((a, c) => a + c._count._all, 0);
  const enabled = { ATBB: sources.find((s) => s.code === "ATBB")?.enabled ?? false, ITANDI: sources.find((s) => s.code === "ITANDI")?.enabled ?? false };

  return (
    <>
      <PageHeader title="物件取得管理" description="ATBB・ITANDI BB から物件情報を取得し、正規化して登録します。重複候補と募集状況もここで確認します。">
        <CollectionNav active="/collection" />
      </PageHeader>

      <Card className="mb-4">
        <CardHeader>
          <CardTitle>物件の取得</CardTitle>
          <CardDescription>取得後、新着物件の登録・重複候補の検出・変更検知を自動で行います。同じ取得元の取得が実行中の場合は、その進捗を表示します。</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <DemoNotice>デモ環境では、ATBB・ITANDI BB を模した模擬データソースから取得します。実際のサイトへのアクセス・ログインは行いません。</DemoNotice>
          <CollectionPanel canOperate={canOperate} enabled={enabled} />
        </CardContent>
      </Card>

      <div className="mb-4 grid gap-4 md:grid-cols-2">
        {sources.map((s) => {
          const schedule = schedules.find((x) => x.jobType === (s.code === "ATBB" ? "COLLECT_ATBB" : "COLLECT_ITANDI"));
          return (
            <Card key={s.id}>
              <CardHeader className="flex flex-row items-start justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Database className="size-4 text-primary" />
                    {s.name}
                  </CardTitle>
                  <CardDescription>{s.description}</CardDescription>
                </div>
                <StatusBadge status={CONNECTION_STATUS[s.connectionStatus]} />
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-3 gap-2 text-center">
                  {[
                    { l: "登録物件", v: count(s.code) },
                    { l: "募集中", v: count(s.code, ["AVAILABLE"]) },
                    { l: "要確認", v: count(s.code, ["UNDER_REVIEW"]) },
                  ].map((x) => (
                    <div key={x.l} className="rounded-lg bg-muted/60 py-2">
                      <div className="text-xs text-muted-foreground">{x.l}</div>
                      <div className="text-lg font-semibold tabular">{x.v}</div>
                    </div>
                  ))}
                </div>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
                  <dt className="text-muted-foreground">最終取得</dt>
                  <dd className="tabular">{s.lastSyncAt ? `${formatDateTime(s.lastSyncAt)}（${formatRelative(s.lastSyncAt, ts)}）` : "-"}</dd>
                  <dt className="text-muted-foreground">最終成功</dt>
                  <dd className="tabular">{formatDateTime(s.lastSuccessAt)}</dd>
                  <dt className="text-muted-foreground">累計取得件数</dt>
                  <dd className="tabular">{s.totalCollected.toLocaleString("ja-JP")}件</dd>
                  <dt className="text-muted-foreground">自動取得</dt>
                  <dd className="flex items-center gap-1">
                    <Clock className="size-3.5 text-muted-foreground" />
                    {schedule?.enabled ? `${formatInterval(schedule.intervalMinutes)}（次回 ${formatDateTime(schedule.nextRunAt)}）` : "停止中"}
                  </dd>
                  <dt className="text-muted-foreground">エラー回数</dt>
                  <dd className="tabular">{s.errorCount}回</dd>
                </dl>
                {s.lastError && (
                  <p className="flex items-start gap-1.5 rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">
                    <TriangleAlert className="mt-px size-3.5 shrink-0" />
                    {s.lastError}
                  </p>
                )}
                {canOperate && <SourceTestButton code={s.code} />}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>取得履歴</CardTitle>
          <CardDescription>直近20件の取得処理の結果です。</CardDescription>
        </CardHeader>
        {runs.length ? (
          <Table>
            <THead>
              <TR>
                <TH>開始日時</TH>
                <TH>取得元</TH>
                <TH>実行方法</TH>
                <TH>状態</TH>
                <TH className="text-right">取得</TH>
                <TH className="text-right">新規</TH>
                <TH className="text-right">更新あり</TH>
                <TH className="text-right">重複候補</TH>
                <TH className="text-right">要確認</TH>
                <TH className="text-right">エラー</TH>
                <TH className="text-right">処理時間</TH>
              </TR>
            </THead>
            <TBody>
              {runs.map((r) => (
                <TR key={r.id}>
                  <TD className="whitespace-nowrap tabular">{formatDateTime(r.startedAt)}</TD>
                  <TD>{SOURCE_LABEL[r.source.code]}</TD>
                  <TD className="text-xs">{r.job?.trigger === "SCHEDULE" ? <Badge tone="sky">定期実行</Badge> : <Badge>手動</Badge>}</TD>
                  <TD>
                    <StatusBadge status={JOB_STATUS[r.status]} />
                  </TD>
                  <TD className="text-right tabular">{r.fetchedCount}</TD>
                  <TD className="text-right font-medium tabular">{r.createdCount}</TD>
                  <TD className="text-right tabular">{r.updatedCount}</TD>
                  <TD className="text-right tabular">{r.duplicateCandidates}</TD>
                  <TD className="text-right tabular">{r.missingCount}</TD>
                  <TD className={r.errorCount ? "text-right font-medium text-red-700 tabular" : "text-right tabular"}>{r.errorCount}</TD>
                  <TD className="text-right tabular">{formatDuration(r.durationMs)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        ) : (
          <EmptyState icon={<PlugZap />} title="取得履歴はまだありません" description="上のボタンから物件の取得を実行してください。" />
        )}
      </Card>
    </>
  );
}
