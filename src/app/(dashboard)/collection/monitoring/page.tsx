import Link from "next/link";
import { CircleStop, Radar, Settings2 } from "lucide-react";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { CollectionNav } from "@/components/collection/collection-nav";
import { RunJobButton } from "@/components/jobs/run-job-button";
import { ListingActions } from "@/components/listings/listing-actions";
import { prisma } from "@/lib/db";
import { formatDateTime, formatInterval, formatPropertyId } from "@/lib/format";
import { LISTING_STATUS, LOG_STATUS, RECRUITMENT_STATUS, SOURCE_LABEL } from "@/lib/labels";
import { currentPermissions } from "@/lib/session";
import { now } from "@/server/clock";
import { getSetting } from "@/server/settings/system-settings";

export const metadata = { title: "募集状況の監視" };

export default async function MonitoringPage() {
  const since = new Date(now().getTime() - 14 * 86_400_000);
  const [{ canOperate, isAdmin }, rules, review, pendingDeactivation, recentChanges, logs, schedule] = await Promise.all([
    currentPermissions(),
    getSetting("monitoring"),
    prisma.property.findMany({
      where: { duplicateOfId: null, OR: [{ recruitmentStatus: "UNDER_REVIEW" }, { recruitmentStatus: "AVAILABLE", missingCount: { gt: 0 } }] },
      orderBy: { missingCount: "desc" },
      include: { listing: { select: { status: true } } },
    }),
    prisma.listing.findMany({
      where: { status: "DEACTIVATE_PENDING" },
      orderBy: { updatedAt: "asc" },
      include: { property: { select: { id: true, displayId: true, name: true, roomNumber: true, recruitmentStatus: true, sourceCode: true } }, histories: { where: { action: "DEACTIVATE" }, orderBy: { createdAt: "desc" }, take: 1 } },
    }),
    prisma.propertyHistory.findMany({
      where: { event: "STATUS_CHANGED", createdAt: { gte: since } },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: { property: { select: { id: true, displayId: true, name: true, roomNumber: true, sourceCode: true, listing: { select: { status: true } } } } },
    }),
    prisma.executionLog.findMany({ where: { operation: "MONITORING", jobId: { not: null }, status: "SUCCESS" }, orderBy: { createdAt: "desc" }, take: 8 }),
    prisma.automationSetting.findUnique({ where: { jobType: "MONITOR_AVAILABILITY" } }),
  ]);

  return (
    <>
      <PageHeader
        title="募集状況の監視"
        description="取得元の掲載状態を確認し、募集終了・成約・削除を検知します。1回見つからなかっただけでは募集終了と判定しません。"
        actions={canOperate ? <RunJobButton url="/api/automation/MONITOR_AVAILABILITY/run" label="募集状況の監視を実行" icon={<Radar />} variant="default" /> : undefined}
      >
        <CollectionNav active="/collection/monitoring" />
      </PageHeader>

      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader className="flex flex-row items-start justify-between">
            <div>
              <CardTitle>判定ルール</CardTitle>
              <CardDescription>
                自動監視：{schedule?.enabled ? `${formatInterval(schedule.intervalMinutes)}（次回 ${formatDateTime(schedule.nextRunAt)}）` : "停止中"}
              </CardDescription>
            </div>
            {isAdmin && (
              <Button asChild variant="ghost" size="sm">
                <Link href="/settings#monitoring">
                  <Settings2 />
                  変更
                </Link>
              </Button>
            )}
          </CardHeader>
          <CardContent>
            <ul className="space-y-1.5 text-sm">
              <li className="flex flex-col border-b border-dashed pb-1.5 last:border-0">
                <span className="text-xs text-muted-foreground">取得元が募集終了・成約を明示</span>
                <span className="font-medium">{rules.explicitConfirmations}回の確認で確定</span>
              </li>
              <li className="flex flex-col border-b border-dashed pb-1.5 last:border-0">
                <span className="text-xs text-muted-foreground">物件情報が見つからない</span>
                <span className="font-medium">{rules.notFoundThreshold}回連続で「情報削除」</span>
              </li>
              <li className="flex flex-col border-b border-dashed pb-1.5 last:border-0">
                <span className="text-xs text-muted-foreground">通信エラー等で判定不能</span>
                <span className="font-medium">{rules.retryAttempts}回再試行・状態は変更しない</span>
              </li>
              <li className="flex flex-col border-b border-dashed pb-1.5 last:border-0">
                <span className="text-xs text-muted-foreground">募集再開の確認期間</span>
                <span className="font-medium">{rules.reopenWatchDays}日間</span>
              </li>
              <li className="flex flex-col border-b border-dashed pb-1.5 last:border-0">
                <span className="text-xs text-muted-foreground">掲載停止の自動実行</span>
                <span className="font-medium">{rules.autoDeactivate ? "自動で停止" : "停止待ちで確認後に実行"}</span>
              </li>
            </ul>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
            <div>
              <CardTitle>停止待ちの掲載（{pendingDeactivation.length}件）</CardTitle>
              <CardDescription>募集終了などを検知し、ジモティー上の掲載停止を待っている掲載です。</CardDescription>
            </div>
            {canOperate && pendingDeactivation.length > 0 && <RunJobButton url="/api/automation/DEACTIVATE_LISTINGS/run" label="停止処理をまとめて実行" icon={<CircleStop />} variant="destructive" />}
          </CardHeader>
          {pendingDeactivation.length ? (
            <Table>
              <THead>
                <TR>
                  <TH>物件</TH>
                  <TH>募集状況</TH>
                  <TH>停止理由</TH>
                  {canOperate && <TH>操作</TH>}
                </TR>
              </THead>
              <TBody>
                {pendingDeactivation.map((l) => (
                  <TR key={l.id}>
                    <TD>
                      <Link href={`/properties/${l.property.id}`} className="text-primary hover:underline">
                        {formatPropertyId(l.property.displayId)} {l.property.name} {l.property.roomNumber ?? ""}
                      </Link>
                    </TD>
                    <TD>
                      <StatusBadge status={RECRUITMENT_STATUS[l.property.recruitmentStatus]} />
                    </TD>
                    <TD className="text-xs">{l.histories[0]?.message ?? "-"}</TD>
                    {canOperate && (
                      <TD>
                        <ListingActions listing={l} canPublish={false} size="sm" />
                      </TD>
                    )}
                  </TR>
                ))}
              </TBody>
            </Table>
          ) : (
            <EmptyState title="停止待ちの掲載はありません" />
          )}
        </Card>
      </div>

      <Card className="mb-4">
        <CardHeader>
          <CardTitle>要確認・未検出の物件（{review.length}件）</CardTitle>
          <CardDescription>取得結果に含まれなかった物件です。次回以降の確認で募集中に戻るか、規定回数に達すると「情報削除」と判定されます。</CardDescription>
        </CardHeader>
        {review.length ? (
          <Table>
            <THead>
              <TR>
                <TH>物件</TH>
                <TH>取得元</TH>
                <TH>募集状況</TH>
                <TH>投稿状況</TH>
                <TH className="text-right">連続未検出</TH>
                <TH>最終確認</TH>
                <TH>最後に確認できた日時</TH>
              </TR>
            </THead>
            <TBody>
              {review.map((p) => (
                <TR key={p.id}>
                  <TD>
                    <Link href={`/properties/${p.id}`} className="text-primary hover:underline">
                      {formatPropertyId(p.displayId)} {p.name} {p.roomNumber ?? ""}
                    </Link>
                  </TD>
                  <TD>{SOURCE_LABEL[p.sourceCode]}</TD>
                  <TD>
                    <StatusBadge status={RECRUITMENT_STATUS[p.recruitmentStatus]} />
                  </TD>
                  <TD>{p.listing ? <StatusBadge status={LISTING_STATUS[p.listing.status]} /> : <Badge>未投稿</Badge>}</TD>
                  <TD className="text-right tabular">
                    {p.missingCount} / {rules.notFoundThreshold}回
                  </TD>
                  <TD className="tabular">{formatDateTime(p.lastCheckedAt)}</TD>
                  <TD className="tabular">{formatDateTime(p.lastSeenAt)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        ) : (
          <EmptyState title="要確認の物件はありません" />
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>最近の募集状況の変化（14日間）</CardTitle>
          </CardHeader>
          {recentChanges.length ? (
            <Table>
              <THead>
                <TR>
                  <TH>日時</TH>
                  <TH>物件</TH>
                  <TH>変化</TH>
                  <TH>判定根拠</TH>
                </TR>
              </THead>
              <TBody>
                {recentChanges.map((h) => (
                  <TR key={h.id}>
                    <TD className="whitespace-nowrap tabular">{formatDateTime(h.createdAt)}</TD>
                    <TD className="min-w-40">
                      <Link href={`/properties/${h.property.id}`} className="text-primary hover:underline">
                        {formatPropertyId(h.property.displayId)} {h.property.name}
                      </Link>
                    </TD>
                    <TD className="whitespace-nowrap">
                      {h.fromStatus && h.toStatus ? (
                        <span className="flex items-center gap-1">
                          <StatusBadge status={RECRUITMENT_STATUS[h.fromStatus]} />→<StatusBadge status={RECRUITMENT_STATUS[h.toStatus]} />
                        </span>
                      ) : (
                        "-"
                      )}
                    </TD>
                    <TD className="text-xs text-muted-foreground">{h.message}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          ) : (
            <EmptyState title="募集状況の変化はありません" />
          )}
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>監視の実行履歴</CardTitle>
          </CardHeader>
          <CardContent>
            {logs.length ? (
              <ul className="space-y-3">
                {logs.map((l) => (
                  <li key={l.id} className="text-sm">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="tabular">{formatDateTime(l.createdAt)}</span>
                      <StatusBadge status={LOG_STATUS[l.status]} />
                    </div>
                    <p className="mt-0.5">{l.message}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">まだ実行されていません。</p>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
