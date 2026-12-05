import Link from "next/link";
import { z } from "zod";
import { CircleStop, Send, Upload } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import type { ListingStatus } from "@/generated/prisma/enums";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { DemoNotice, EmptyState, PageHeader, SubNav } from "@/components/ui/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { FilterBar } from "@/components/common/filter-bar";
import { Pagination } from "@/components/common/pagination";
import { Thumb } from "@/components/common/thumb";
import { RunJobButton } from "@/components/jobs/run-job-button";
import { ListingActions } from "@/components/listings/listing-actions";
import { prisma } from "@/lib/db";
import { formatDateTime, formatPropertyId, formatYen } from "@/lib/format";
import { LISTING_STATUS, RECRUITMENT_STATUS } from "@/lib/labels";
import { currentPermissions } from "@/lib/session";
import { getPublishBlocker } from "@/server/publishing/service";

export const metadata = { title: "投稿管理" };
const PAGE_SIZE = 20;
const STATUSES = Object.keys(LISTING_STATUS) as [ListingStatus, ...ListingStatus[]];

const filterSchema = z.object({
  status: z.enum(STATUSES).optional().catch(undefined),
  q: z.string().trim().max(100).optional().catch(undefined),
  page: z.coerce.number().int().min(1).catch(1).default(1),
});

const TABS: { key?: ListingStatus; label: string }[] = [
  { label: "すべて" },
  { key: "DRAFT", label: "未投稿（下書き）" },
  { key: "PREPARING", label: "投稿準備中" },
  { key: "PUBLISHED", label: "投稿済み" },
  { key: "UPDATE_PENDING", label: "更新待ち" },
  { key: "DEACTIVATE_PENDING", label: "停止待ち" },
  { key: "DEACTIVATED", label: "停止済み" },
  { key: "ERROR", label: "エラー" },
];

export default async function ListingsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const raw = await searchParams;
  const f = filterSchema.parse(raw);
  const where: Prisma.ListingWhereInput = {
    ...(f.status ? { status: f.status } : {}),
    ...(f.q
      ? {
          OR: [
            { title: { contains: f.q, mode: "insensitive" } },
            { externalListingId: { contains: f.q, mode: "insensitive" } },
            { property: { name: { contains: f.q, mode: "insensitive" } } },
            ...(/^#?\d+$/.test(f.q) ? [{ property: { displayId: Number(f.q.replace("#", "")) } }] : []),
          ],
        }
      : {}),
  };
  const [{ canOperate }, total, rows, counts] = await Promise.all([
    currentPermissions(),
    prisma.listing.count({ where }),
    prisma.listing.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      skip: (f.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { property: { select: { id: true, displayId: true, name: true, roomNumber: true, rent: true, recruitmentStatus: true, images: { select: { url: true }, take: 1, orderBy: { sortOrder: "asc" } } } } },
    }),
    prisma.listing.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  const countOf = (s?: ListingStatus) => (s ? counts.find((c) => c.status === s)?._count._all ?? 0 : counts.reduce((a, c) => a + c._count._all, 0));
  const blockers = new Map<string, string | null>();
  if (canOperate) {
    for (const r of rows) if (["DRAFT", "PREPARING", "ERROR", "DEACTIVATED"].includes(r.status)) blockers.set(r.id, await getPublishBlocker(r.propertyId));
  }
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const tabHref = (s?: string) => (s ? `/listings?status=${s}` : "/listings");

  return (
    <>
      <PageHeader
        title="投稿管理"
        description="ジモティーへの投稿・更新・停止の状況を管理します。各掲載の内容はプレビューを確認しながら編集できます。"
        actions={
          canOperate ? (
            <div className="flex flex-wrap items-start gap-2">
              {countOf("PREPARING") > 0 && <RunJobButton url="/api/automation/PUBLISH_LISTINGS/run" label={`投稿準備中を投稿（${countOf("PREPARING")}件）`} icon={<Send />} variant="default" />}
              {countOf("UPDATE_PENDING") > 0 && <RunJobButton url="/api/automation/UPDATE_LISTINGS/run" label={`更新待ちを反映（${countOf("UPDATE_PENDING")}件）`} icon={<Upload />} />}
              {countOf("DEACTIVATE_PENDING") > 0 && <RunJobButton url="/api/automation/DEACTIVATE_LISTINGS/run" label={`停止待ちを停止（${countOf("DEACTIVATE_PENDING")}件）`} icon={<CircleStop />} variant="destructive" />}
            </div>
          ) : undefined
        }
      >
        <SubNav active={tabHref(f.status)} items={TABS.map((t) => ({ href: tabHref(t.key), label: t.label, count: countOf(t.key) }))} />
      </PageHeader>
      <DemoNotice className="mb-4">デモ環境では模擬ジモティーに投稿します。「投稿済み」は模擬ジモティー上での掲載を意味し、実際のジモティーには掲載されていません（掲載IDは DEMO- で始まります）。</DemoNotice>
      <Card>
        <div className="border-b p-4">
          <FilterBar fields={[{ type: "text", name: "q", placeholder: "タイトル・物件名・物件ID・掲載ID", className: "w-80" }]} />
        </div>
        {rows.length ? (
          <Table>
            <THead>
              <TR>
                <TH className="w-16">画像</TH>
                <TH>掲載タイトル / 物件</TH>
                <TH className="text-right">賃料</TH>
                <TH>投稿状況</TH>
                <TH>募集状況</TH>
                <TH>掲載ID</TH>
                <TH>投稿日時</TH>
                <TH>最終更新</TH>
                {canOperate && <TH>操作</TH>}
              </TR>
            </THead>
            <TBody>
              {rows.map((l) => {
                const blocker = blockers.get(l.id) ?? null;
                return (
                  <TR key={l.id}>
                    <TD>
                      <Thumb src={l.imageUrls[0] ?? l.property.images[0]?.url} alt={l.property.name} className="size-12" />
                    </TD>
                    <TD className="min-w-72 max-w-md">
                      <Link href={`/listings/${l.id}`} className="line-clamp-2 font-medium text-primary hover:underline">
                        {l.title}
                      </Link>
                      <Link href={`/properties/${l.property.id}`} className="text-xs text-muted-foreground hover:underline">
                        {formatPropertyId(l.property.displayId)} {l.property.name} {l.property.roomNumber ?? ""}
                      </Link>
                      {l.lastError && <p className="mt-0.5 line-clamp-1 text-xs text-red-700">{l.lastError}</p>}
                      {blocker && !l.lastError && <p className="mt-0.5 line-clamp-1 text-xs text-amber-700">{blocker}</p>}
                    </TD>
                    <TD className="whitespace-nowrap text-right tabular">{formatYen(l.property.rent)}</TD>
                    <TD>
                      <StatusBadge status={LISTING_STATUS[l.status]} />
                    </TD>
                    <TD>
                      <StatusBadge status={RECRUITMENT_STATUS[l.property.recruitmentStatus]} />
                    </TD>
                    <TD className="whitespace-nowrap font-mono text-[11px]">
                      {l.externalListingId ?? "-"}
                      {l.externalListingId && l.isSimulated && <Badge className="ml-1">デモ</Badge>}
                    </TD>
                    <TD className="whitespace-nowrap tabular text-xs">{formatDateTime(l.publishedAt)}</TD>
                    <TD className="whitespace-nowrap tabular text-xs">{formatDateTime(l.updatedAt)}</TD>
                    {canOperate && (
                      <TD>
                        <ListingActions listing={l} canPublish={!blocker} publishBlockedReason={blocker} size="sm" compact />
                      </TD>
                    )}
                  </TR>
                );
              })}
            </TBody>
          </Table>
        ) : (
          <EmptyState title="該当する掲載はありません" description="物件一覧または物件詳細から掲載文を生成すると、ここに表示されます。" />
        )}
        <Pagination page={f.page} pages={pages} total={total} pageSize={PAGE_SIZE} basePath="/listings" params={raw} />
      </Card>
    </>
  );
}
