import Link from "next/link";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { DemoNotice, EmptyState, PageHeader } from "@/components/ui/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { FilterBar } from "@/components/common/filter-bar";
import { Pagination } from "@/components/common/pagination";
import { CollectionNav } from "@/components/collection/collection-nav";
import { SourceRecordEditor } from "@/components/collection/source-record-editor";
import { prisma } from "@/lib/db";
import { formatDateTime, formatPropertyId, formatYen } from "@/lib/format";
import { DEMO_SOURCE_STATUS, LISTING_STATUS, SOURCE_LABEL } from "@/lib/labels";
import { currentPermissions } from "@/lib/session";
import { cn } from "@/lib/utils";
import { rawSummary, rawRent } from "@/server/demo/simulator";

export const metadata = { title: "取得元シミュレーター" };
const PAGE_SIZE = 25;

const filterSchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  source: z.enum(["ATBB", "ITANDI"]).optional().catch(undefined),
  status: z.enum(["ACTIVE", "ENDED", "CONTRACTED", "DELISTED", "DELETED"]).optional().catch(undefined),
  listed: z.enum(["1"]).optional().catch(undefined),
  record: z.string().uuid().optional().catch(undefined),
  page: z.coerce.number().int().min(1).catch(1).default(1),
});

function rawFee(source: string, raw: unknown): number {
  if (source === "ITANDI") return (raw as { price: { management_fee: number } }).price.management_fee;
  const s = String((raw as { kanrihi?: string }).kanrihi ?? "").normalize("NFKC").replace(/,/g, "");
  return /なし|-/.test(s) ? 0 : Number(s.replace(/[^\d]/g, "")) || 0;
}

export default async function SimulatorPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const raw = await searchParams;
  const f = filterSchema.parse(raw);
  const { canOperate } = await currentPermissions();

  // 物件に紐づく取得元IDを先に絞り込む（投稿済みのみ表示など）
  let externalFilter: Prisma.DemoSourceRecordWhereInput[] = [];
  if (f.q || f.listed) {
    const props = await prisma.property.findMany({
      where: {
        ...(f.q ? { OR: [{ name: { contains: f.q, mode: "insensitive" } }, { sourcePropertyId: { contains: f.q, mode: "insensitive" } }, ...(/^#?\d+$/.test(f.q) ? [{ displayId: Number(f.q.replace("#", "")) }] : [])] } : {}),
        ...(f.listed ? { listing: { status: { in: ["PUBLISHED", "UPDATE_PENDING", "ERROR", "DEACTIVATE_PENDING"] } } } : {}),
      },
      select: { sourceCode: true, sourcePropertyId: true },
    });
    externalFilter = [{ OR: props.map((p) => ({ source: p.sourceCode, externalId: p.sourcePropertyId })) }];
    if (f.q && !f.listed) externalFilter = [{ OR: [...(externalFilter[0].OR ?? []), { externalId: { contains: f.q, mode: "insensitive" } }] }];
  }
  const where: Prisma.DemoSourceRecordWhereInput = {
    released: true,
    ...(f.record ? { id: f.record } : {}),
    ...(f.source ? { source: f.source } : {}),
    ...(f.status ? { status: f.status } : {}),
    AND: externalFilter,
  };
  const [total, records] = await Promise.all([
    prisma.demoSourceRecord.count({ where }),
    prisma.demoSourceRecord.findMany({ where, orderBy: [{ updatedAt: "desc" }], skip: (f.page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
  ]);
  const properties = await prisma.property.findMany({
    where: { OR: records.map((r) => ({ sourceCode: r.source, sourcePropertyId: r.externalId })) },
    select: { id: true, displayId: true, sourceCode: true, sourcePropertyId: true, rent: true, recruitmentStatus: true, listing: { select: { status: true } } },
  });
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <>
      <PageHeader title="取得元シミュレーター" description="デモ用の模擬 ATBB・ITANDI BB 上のデータを変更し、変更検知・募集終了の検知・掲載停止までの流れを確認できます。">
        <CollectionNav active="/collection/simulator" />
      </PageHeader>
      <DemoNotice className="mb-4">
        ここでの変更は模擬データソースにのみ反映されます。賃料・管理費の変更は「物件取得管理」での次回取得時に、掲載状態の変更は「募集状況の監視」の実行時に検知されます。
      </DemoNotice>
      <Card>
        <div className="border-b p-4">
          <FilterBar
            fields={[
              { type: "text", name: "q", placeholder: "物件名・物件ID・取得元ID" },
              { type: "select", name: "source", label: "取得元：すべて", options: [{ value: "ATBB", label: "ATBB" }, { value: "ITANDI", label: "ITANDI BB" }] },
              { type: "select", name: "status", label: "掲載状態：すべて", options: Object.entries(DEMO_SOURCE_STATUS).map(([value, s]) => ({ value, label: s.label })) },
              { type: "select", name: "listed", label: "投稿状況：すべて", options: [{ value: "1", label: "ジモティー掲載中のみ" }] },
            ]}
          />
          {f.record && (
            <p className="mt-2 text-xs text-muted-foreground">
              特定の取得元データを表示しています。<Link href="/collection/simulator" className="text-primary hover:underline">すべて表示</Link>
            </p>
          )}
        </div>
        {records.length ? (
          <Table>
            <THead>
              <TR>
                <TH>取得元</TH>
                <TH>取得元ID</TH>
                <TH>物件名（取得元の表記）</TH>
                <TH className="text-right">取得元の賃料</TH>
                <TH className="text-right">取得元の管理費</TH>
                <TH>取得元の掲載状態</TH>
                <TH>登録物件</TH>
                <TH>取得元の更新日時</TH>
                {canOperate && <TH />}
              </TR>
            </THead>
            <TBody>
              {records.map((r) => {
                const s = rawSummary(r.source, r.raw);
                const rent = rawRent(r.source, r.raw);
                const fee = rawFee(r.source, r.raw);
                const p = properties.find((x) => x.sourceCode === r.source && x.sourcePropertyId === r.externalId);
                const differs = p && p.rent !== rent;
                return (
                  <TR key={r.id} className={cn(f.record === r.id && "bg-primary-soft/40")}>
                    <TD>{SOURCE_LABEL[r.source]}</TD>
                    <TD className="font-mono text-xs">{r.externalId}</TD>
                    <TD className="min-w-48">
                      {s.name} {s.room}
                      <div className="text-xs text-muted-foreground">{s.address}</div>
                    </TD>
                    <TD className="text-right tabular">
                      {formatYen(rent)}
                      {differs && <div className="text-[11px] text-amber-700">登録値 {formatYen(p.rent)}（未取得）</div>}
                    </TD>
                    <TD className="text-right tabular">{formatYen(fee)}</TD>
                    <TD>
                      <StatusBadge status={DEMO_SOURCE_STATUS[r.status]} />
                    </TD>
                    <TD className="whitespace-nowrap">
                      {p ? (
                        <Link href={`/properties/${p.id}`} className="flex flex-col text-primary hover:underline">
                          <span className="font-mono text-xs">{formatPropertyId(p.displayId)}</span>
                          {p.listing ? <StatusBadge status={LISTING_STATUS[p.listing.status]} /> : <Badge>未投稿</Badge>}
                        </Link>
                      ) : (
                        <span className="text-xs text-muted-foreground">未取得</span>
                      )}
                    </TD>
                    <TD className="whitespace-nowrap tabular text-xs">{formatDateTime(r.updatedAt)}</TD>
                    {canOperate && (
                      <TD>
                        <SourceRecordEditor
                          defaultOpen={f.record === r.id}
                          record={{ id: r.id, sourceLabel: SOURCE_LABEL[r.source], externalId: r.externalId, name: `${s.name} ${s.room}`, rent, managementFee: fee, status: r.status }}
                        />
                      </TD>
                    )}
                  </TR>
                );
              })}
            </TBody>
          </Table>
        ) : (
          <EmptyState title="該当する取得元データはありません" />
        )}
        <Pagination page={f.page} pages={pages} total={total} pageSize={PAGE_SIZE} basePath="/collection/simulator" params={raw} />
      </Card>
    </>
  );
}
