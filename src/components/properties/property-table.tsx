"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Ban, Copy, Eye, MoreHorizontal, Send, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { useConfirm } from "@/components/ui/dialog";
import { EmptyState, Progress } from "@/components/ui/misc";
import { Thumb } from "@/components/common/thumb";
import { useAction } from "@/hooks/use-action";
import { useJobs } from "@/hooks/use-job";
import { LISTING_STATUS, RECRUITMENT_STATUS, SOURCE_LABEL } from "@/lib/labels";
import { formatArea, formatDateTime, formatYen } from "@/lib/format";
import type { PropertyRow } from "@/server/queries/properties";

export function PropertyTable({ rows, canOperate }: { rows: PropertyRow[]; canOperate: boolean }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const { run, isPending, pending } = useAction();
  const confirm = useConfirm();
  const { jobs, track, running } = useJobs();
  const allChecked = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const someChecked = rows.some((r) => selected.has(r.id));
  const selectedRows = useMemo(() => rows.filter((r) => selected.has(r.id)), [rows, selected]);

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const bulk = async (action: "publish" | "deactivate") => {
    const ids = [...selected];
    const ok = await confirm({
      title: action === "publish" ? `${ids.length}件の物件を一括投稿しますか？` : `${ids.length}件の物件の掲載を停止しますか？`,
      description:
        action === "publish"
          ? "掲載文が未作成の物件は自動で生成されます。投稿済み・募集終了・重複統合済みの物件はスキップされます。"
          : "投稿済みの掲載に停止タスクを作成し、停止処理を実行します。",
      confirmLabel: action === "publish" ? "一括投稿する" : "停止する",
      destructive: action === "deactivate",
    });
    if (!ok) return;
    const res = await run<{ message: string; jobId?: string }>(`bulk-${action}`, "/api/properties/bulk", { body: { action, ids } });
    if (res?.jobId) track([res.jobId]);
    setSelected(new Set());
  };

  if (rows.length === 0) {
    return <EmptyState title="条件に一致する物件はありません" description="検索条件を変更するか、物件取得管理から物件を取得してください。" action={<Button asChild variant="outline"><Link href="/collection">物件取得管理へ</Link></Button>} />;
  }

  return (
    <div>
      {canOperate && (someChecked || jobs.length > 0) && (
        <div className="flex flex-wrap items-center gap-2 border-b bg-primary-soft/50 px-4 py-2.5">
          {someChecked && (
            <>
              <span className="text-sm font-medium">{selected.size}件を選択中</span>
              <Button size="sm" onClick={() => bulk("publish")} loading={isPending("bulk-publish")} disabled={!!pending}>
                <Send />
                一括投稿
              </Button>
              <Button size="sm" variant="outline" onClick={() => bulk("deactivate")} loading={isPending("bulk-deactivate")} disabled={!!pending}>
                <Ban />
                一括停止
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
                選択を解除
              </Button>
            </>
          )}
          {jobs.map((j) => (
            <div key={j.id} className="ml-auto flex min-w-64 items-center gap-2 text-xs">
              <span className="whitespace-nowrap">{j.typeLabel}</span>
              <Progress value={j.progress} indeterminate={j.status === "QUEUED"} className="w-32" />
              <span className="whitespace-nowrap text-muted-foreground">{j.status === "SUCCEEDED" ? "完了" : j.status === "FAILED" ? "失敗" : (j.progressMessage ?? "待機中")}</span>
            </div>
          ))}
          {running && jobs.length === 0 && <span className="text-xs text-muted-foreground">処理を開始しています…</span>}
        </div>
      )}
      <Table>
        <THead>
          <TR className="hover:bg-transparent">
            {canOperate && (
              <TH className="w-10">
                <Checkbox
                  aria-label="すべて選択"
                  checked={allChecked ? true : someChecked ? "indeterminate" : false}
                  onCheckedChange={(v) => setSelected(v ? new Set(rows.map((r) => r.id)) : new Set())}
                />
              </TH>
            )}
            <TH className="w-16">画像</TH>
            <TH>物件名</TH>
            <TH>所在地</TH>
            <TH className="text-right">賃料</TH>
            <TH>間取り</TH>
            <TH>取得元</TH>
            <TH>募集状況</TH>
            <TH>投稿状況</TH>
            <TH>最終更新日</TH>
            <TH className="w-12" />
          </TR>
        </THead>
        <TBody>
          {rows.map((r) => {
            const dupCount = r._count.duplicateCandidatesA + r._count.duplicateCandidatesB;
            return (
              <TR key={r.id} data-state={selected.has(r.id) ? "selected" : undefined}>
                {canOperate && (
                  <TD>
                    <Checkbox aria-label={`${r.name}を選択`} checked={selected.has(r.id)} onCheckedChange={() => toggle(r.id)} />
                  </TD>
                )}
                <TD>
                  <Thumb src={r.images[0]?.url} alt={r.name} className="h-11 w-14" />
                </TD>
                <TD className="min-w-48">
                  <Link href={`/properties/${r.id}`} className="font-medium hover:text-primary hover:underline">
                    {r.name}
                  </Link>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] text-muted-foreground">
                    <span className="tabular">#{r.displayId}</span>
                    {r.duplicateOfId && <Badge tone="gray">重複統合済み</Badge>}
                    {dupCount > 0 && (
                      <Badge tone="amber">
                        <Copy className="size-3" />
                        重複候補{dupCount}
                      </Badge>
                    )}
                    {r.needsUpdate && <Badge tone="amber">要更新</Badge>}
                  </div>
                </TD>
                <TD className="min-w-48 text-xs text-muted-foreground">{r.address}</TD>
                <TD className="text-right tabular">
                  <div className="font-medium">{formatYen(r.rent)}</div>
                  {r.managementFee > 0 && <div className="text-[11px] text-muted-foreground">管理費 {formatYen(r.managementFee)}</div>}
                </TD>
                <TD className="whitespace-nowrap">
                  {r.floorPlan}
                  <div className="text-[11px] text-muted-foreground">{formatArea(r.area)}</div>
                </TD>
                <TD>
                  <Badge tone={r.sourceCode === "ATBB" ? "blue" : "violet"}>{SOURCE_LABEL[r.sourceCode]}</Badge>
                </TD>
                <TD>
                  <StatusBadge status={RECRUITMENT_STATUS[r.recruitmentStatus]} />
                </TD>
                <TD>{r.listing ? <StatusBadge status={LISTING_STATUS[r.listing.status]} /> : <StatusBadge status={LISTING_STATUS.DRAFT} />}</TD>
                <TD className="whitespace-nowrap text-xs text-muted-foreground tabular">{formatDateTime(r.updatedAt)}</TD>
                <TD>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label="操作">
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                      <DropdownMenuItem asChild>
                        <Link href={`/properties/${r.id}`}>
                          <Eye />
                          詳細を見る
                        </Link>
                      </DropdownMenuItem>
                      {canOperate && (
                        <DropdownMenuItem onSelect={() => run(`gen-${r.id}`, `/api/properties/${r.id}/generate`, { body: {} })}>
                          <Sparkles />
                          掲載文を生成
                        </DropdownMenuItem>
                      )}
                      {r.listing && (
                        <DropdownMenuItem asChild>
                          <Link href={`/listings/${r.listing.id}`}>
                            <Send />
                            投稿内容を見る
                          </Link>
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TD>
              </TR>
            );
          })}
        </TBody>
      </Table>
    </div>
  );
}
