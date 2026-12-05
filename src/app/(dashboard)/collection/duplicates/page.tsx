import Link from "next/link";
import { z } from "zod";
import { ScanSearch } from "lucide-react";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader, SubNav } from "@/components/ui/misc";
import { Thumb } from "@/components/common/thumb";
import { Pagination } from "@/components/common/pagination";
import { CollectionNav } from "@/components/collection/collection-nav";
import { DuplicateActions } from "@/components/collection/duplicate-actions";
import { RunJobButton } from "@/components/jobs/run-job-button";
import { prisma } from "@/lib/db";
import { formatArea, formatDateTime, formatPropertyId, formatYen } from "@/lib/format";
import { DUPLICATE_CONFIDENCE, DUPLICATE_STATUS, LISTING_STATUS, RECRUITMENT_STATUS, SOURCE_LABEL } from "@/lib/labels";
import { currentPermissions } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata = { title: "重複候補" };
const PAGE_SIZE = 10;

const propertySelect = {
  id: true,
  displayId: true,
  name: true,
  roomNumber: true,
  address: true,
  sourceCode: true,
  sourcePropertyId: true,
  managementCode: true,
  rent: true,
  managementFee: true,
  floorPlan: true,
  area: true,
  floor: true,
  builtYear: true,
  nearestStation: true,
  walkingMinutes: true,
  recruitmentStatus: true,
  createdAt: true,
  images: { select: { url: true }, take: 1, orderBy: { sortOrder: "asc" as const } },
  listing: { select: { status: true } },
};

const filterSchema = z.object({
  status: z.enum(["PENDING", "MERGED", "NOT_DUPLICATE"]).catch("PENDING").default("PENDING"),
  page: z.coerce.number().int().min(1).catch(1).default(1),
});

export default async function DuplicatesPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const raw = await searchParams;
  const f = filterSchema.parse(raw);
  const [{ canOperate }, total, rows, counts] = await Promise.all([
    currentPermissions(),
    prisma.duplicateCandidate.count({ where: { status: f.status } }),
    prisma.duplicateCandidate.findMany({
      where: { status: f.status },
      orderBy: f.status === "PENDING" ? [{ score: "desc" }, { createdAt: "desc" }] : [{ resolvedAt: "desc" }],
      skip: (f.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { propertyA: { select: propertySelect }, propertyB: { select: propertySelect }, resolvedBy: { select: { name: true } } },
    }),
    prisma.duplicateCandidate.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  const countOf = (s: string) => counts.find((c) => c.status === s)?._count._all ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <>
      <PageHeader
        title="重複候補"
        description="異なる取得元・取得元IDで登録された同一物件の可能性がある組み合わせです。確実ではない候補は自動統合せず、ここで判定します。"
        actions={canOperate ? <RunJobButton url="/api/automation/DETECT_DUPLICATES/run" body={{ full: true }} label="重複チェックを再実行" icon={<ScanSearch />} /> : undefined}
      >
        <CollectionNav active="/collection/duplicates" />
      </PageHeader>
      <div className="mb-3">
        <SubNav
          active={`/collection/duplicates?status=${f.status}`}
          items={[
            { href: "/collection/duplicates?status=PENDING", label: "確認待ち", count: countOf("PENDING") },
            { href: "/collection/duplicates?status=MERGED", label: "統合済み", count: countOf("MERGED") },
            { href: "/collection/duplicates?status=NOT_DUPLICATE", label: "別物件", count: countOf("NOT_DUPLICATE") },
          ]}
        />
      </div>
      {rows.length === 0 ? (
        <Card>
          <EmptyState title={f.status === "PENDING" ? "確認待ちの重複候補はありません" : "該当する候補はありません"} description="物件の取得時に、住所・部屋番号・建物名・間取り・面積などから重複の可能性を自動判定します。" />
        </Card>
      ) : (
        <div className="space-y-3">
          {rows.map((c) => {
            const fields: { label: string; a: string; b: string }[] = [
              { label: "取得元", a: `${SOURCE_LABEL[c.propertyA.sourceCode]}（${c.propertyA.sourcePropertyId}）`, b: `${SOURCE_LABEL[c.propertyB.sourceCode]}（${c.propertyB.sourcePropertyId}）` },
              { label: "物件名", a: `${c.propertyA.name} ${c.propertyA.roomNumber ?? ""}`, b: `${c.propertyB.name} ${c.propertyB.roomNumber ?? ""}` },
              { label: "所在地", a: c.propertyA.address, b: c.propertyB.address },
              { label: "賃料", a: formatYen(c.propertyA.rent), b: formatYen(c.propertyB.rent) },
              { label: "間取り・面積", a: `${c.propertyA.floorPlan}・${formatArea(c.propertyA.area)}`, b: `${c.propertyB.floorPlan}・${formatArea(c.propertyB.area)}` },
              { label: "階数", a: c.propertyA.floor ? `${c.propertyA.floor}階` : "-", b: c.propertyB.floor ? `${c.propertyB.floor}階` : "-" },
              { label: "築年", a: c.propertyA.builtYear ? `${c.propertyA.builtYear}年` : "-", b: c.propertyB.builtYear ? `${c.propertyB.builtYear}年` : "-" },
              { label: "管理番号", a: c.propertyA.managementCode ?? "-", b: c.propertyB.managementCode ?? "-" },
            ];
            return (
              <Card key={c.id} className="overflow-hidden">
                <div className="flex flex-wrap items-center gap-2 border-b bg-muted/40 px-4 py-2.5">
                  <span className="text-sm font-semibold">一致スコア <span className="text-lg tabular">{c.score}</span></span>
                  <StatusBadge status={DUPLICATE_CONFIDENCE[c.confidence]} />
                  <StatusBadge status={DUPLICATE_STATUS[c.status]} />
                  <div className="flex flex-wrap gap-1">
                    {c.reasons.map((r) => (
                      <Badge key={r} tone="blue">
                        {r}
                      </Badge>
                    ))}
                  </div>
                  <span className="ml-auto text-xs text-muted-foreground">
                    検出 {formatDateTime(c.createdAt)}
                    {c.resolvedAt && `・判定 ${formatDateTime(c.resolvedAt)}（${c.resolvedBy?.name ?? "自動"}）`}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b">
                        <th className="w-28 px-4 py-2 text-left text-xs font-normal text-muted-foreground">項目</th>
                        {[c.propertyA, c.propertyB].map((p) => (
                          <th key={p.id} className="px-4 py-2 text-left font-normal">
                            <div className="flex items-center gap-3">
                              <Thumb src={p.images[0]?.url} alt={p.name} className="size-12" />
                              <div>
                                <Link href={`/properties/${p.id}`} className="font-medium text-primary hover:underline">
                                  {formatPropertyId(p.displayId)} {p.name}
                                </Link>
                                <div className="mt-0.5 flex gap-1">
                                  <StatusBadge status={RECRUITMENT_STATUS[p.recruitmentStatus]} />
                                  {p.listing ? <StatusBadge status={LISTING_STATUS[p.listing.status]} /> : <Badge>未投稿</Badge>}
                                </div>
                              </div>
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {fields.map((row) => {
                        const same = row.a.replace(/\s/g, "") === row.b.replace(/\s/g, "");
                        return (
                          <tr key={row.label} className="border-b last:border-0">
                            <td className="px-4 py-1.5 text-xs text-muted-foreground">{row.label}</td>
                            <td className={cn("px-4 py-1.5", !same && "bg-amber-50/70")}>{row.a}</td>
                            <td className={cn("px-4 py-1.5", !same && "bg-amber-50/70")}>{row.b}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {c.status === "PENDING" && canOperate && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-3">
                    <span className="text-xs text-muted-foreground">色付きの行は値が異なる項目です。</span>
                    <DuplicateActions candidateId={c.id} a={{ id: c.propertyA.id, label: formatPropertyId(c.propertyA.displayId) }} b={{ id: c.propertyB.id, label: formatPropertyId(c.propertyB.displayId) }} />
                  </div>
                )}
              </Card>
            );
          })}
          <Card>
            <Pagination page={f.page} pages={pages} total={total} pageSize={PAGE_SIZE} basePath="/collection/duplicates" params={raw} />
          </Card>
        </div>
      )}
    </>
  );
}
