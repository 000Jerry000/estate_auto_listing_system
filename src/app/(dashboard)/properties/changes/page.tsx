import Link from "next/link";
import { z } from "zod";
import { Upload } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { EmptyState, PageHeader, SubNav } from "@/components/ui/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { FilterBar } from "@/components/common/filter-bar";
import { Pagination } from "@/components/common/pagination";
import { RunJobButton } from "@/components/jobs/run-job-button";
import { prisma } from "@/lib/db";
import { formatDateTime, formatPropertyId } from "@/lib/format";
import { CHANGE_UPDATE_STATUS, LISTING_STATUS, SOURCE_LABEL } from "@/lib/labels";
import { currentPermissions } from "@/lib/session";
import { CHANGE_FIELD_LABELS } from "@/server/changes/compare";

export const metadata = { title: "変更履歴" };

const PAGE_SIZE = 30;
const filterSchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  field: z.string().max(30).optional().catch(undefined),
  status: z.enum(["PENDING", "UPDATING", "APPLIED", "NOT_PUBLISHED", "FAILED"]).optional().catch(undefined),
  page: z.coerce.number().int().min(1).catch(1).default(1),
});

export default async function ChangesPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const raw = await searchParams;
  const f = filterSchema.parse(raw);
  const where: Prisma.PropertyChangeWhereInput = {
    ...(f.field ? { field: f.field } : {}),
    ...(f.status ? { updateStatus: f.status } : {}),
    ...(f.q
      ? { property: { OR: [{ name: { contains: f.q, mode: "insensitive" } }, { sourcePropertyId: { contains: f.q } }, ...(/^#?\d+$/.test(f.q) ? [{ displayId: Number(f.q.replace("#", "")) }] : [])] } }
      : {}),
  };
  const [{ canOperate }, total, rows, pending, updateWaiting] = await Promise.all([
    currentPermissions(),
    prisma.propertyChange.count({ where }),
    prisma.propertyChange.findMany({
      where,
      orderBy: { detectedAt: "desc" },
      skip: (f.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { property: { select: { id: true, displayId: true, name: true, roomNumber: true, sourceCode: true, listing: { select: { status: true } } } } },
    }),
    prisma.propertyChange.count({ where: { updateStatus: "PENDING" } }),
    prisma.listing.count({ where: { status: "UPDATE_PENDING" } }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <>
      <PageHeader
        title="変更履歴"
        description="取得元で検知した物件情報の変更と、ジモティー掲載への反映状況です。"
        actions={canOperate && updateWaiting > 0 ? <RunJobButton url="/api/automation/UPDATE_LISTINGS/run" label={`更新待ちの掲載をジモティーに反映（${updateWaiting}件）`} icon={<Upload />} variant="default" /> : undefined}
      >
        <SubNav
          active="/properties/changes"
          items={[
            { href: "/properties", label: "物件一覧" },
            { href: "/properties/changes", label: "変更履歴", count: pending },
          ]}
        />
      </PageHeader>
      <Card>
        <div className="border-b p-4">
          <FilterBar
            fields={[
              { type: "text", name: "q", placeholder: "物件名・物件ID" },
              { type: "select", name: "field", label: "項目：すべて", options: Object.entries(CHANGE_FIELD_LABELS).map(([value, label]) => ({ value, label })) },
              { type: "select", name: "status", label: "反映状況：すべて", options: Object.entries(CHANGE_UPDATE_STATUS).map(([value, s]) => ({ value, label: s.label })) },
            ]}
          />
        </div>
        {rows.length ? (
          <Table>
            <THead>
              <TR>
                <TH>検知日時</TH>
                <TH>物件</TH>
                <TH>項目</TH>
                <TH>変更前</TH>
                <TH>変更後</TH>
                <TH>掲載状態</TH>
                <TH>反映状況</TH>
              </TR>
            </THead>
            <TBody>
              {rows.map((c) => (
                <TR key={c.id}>
                  <TD className="whitespace-nowrap tabular">{formatDateTime(c.detectedAt)}</TD>
                  <TD className="min-w-48">
                    <Link href={`/properties/${c.property.id}`} className="text-primary hover:underline">
                      <span className="font-mono text-xs">{formatPropertyId(c.property.displayId)}</span> {c.property.name}
                      {c.property.roomNumber ? ` ${c.property.roomNumber}` : ""}
                    </Link>
                    <div className="text-xs text-muted-foreground">{SOURCE_LABEL[c.property.sourceCode]}</div>
                  </TD>
                  <TD className="whitespace-nowrap font-medium">{c.fieldLabel}</TD>
                  <TD className="max-w-56 text-muted-foreground line-through decoration-slate-300">{c.oldValue ?? "-"}</TD>
                  <TD className="max-w-56">{c.newValue ?? "-"}</TD>
                  <TD>{c.property.listing ? <StatusBadge status={LISTING_STATUS[c.property.listing.status]} /> : <span className="text-xs text-muted-foreground">未投稿</span>}</TD>
                  <TD>
                    <StatusBadge status={CHANGE_UPDATE_STATUS[c.updateStatus]} />
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        ) : (
          <EmptyState title="該当する変更はありません" description="取得元で賃料・設備などの変更を検知すると、ここに表示されます。" />
        )}
        <Pagination page={f.page} pages={pages} total={total} pageSize={PAGE_SIZE} basePath="/properties/changes" params={raw} />
      </Card>
    </>
  );
}
