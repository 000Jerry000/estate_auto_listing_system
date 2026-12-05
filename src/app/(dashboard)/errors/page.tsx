import Link from "next/link";
import { z } from "zod";
import { RotateCw } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import type { OperationType } from "@/generated/prisma/enums";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader, SubNav } from "@/components/ui/misc";
import { FilterBar } from "@/components/common/filter-bar";
import { Pagination } from "@/components/common/pagination";
import { ErrorActions } from "@/components/errors/error-actions";
import { RunJobButton } from "@/components/jobs/run-job-button";
import { prisma } from "@/lib/db";
import { formatDateTime, formatPropertyId } from "@/lib/format";
import { OPERATION_TYPE, RETRY_STATUS, SOURCE_LABEL } from "@/lib/labels";
import { currentPermissions } from "@/lib/session";

export const metadata = { title: "エラー管理" };
const PAGE_SIZE = 20;

const filterSchema = z.object({
  view: z.enum(["open", "resolved", "all"]).catch("open").default("open"),
  op: z.enum(Object.keys(OPERATION_TYPE) as [OperationType, ...OperationType[]]).optional().catch(undefined),
  q: z.string().trim().max(100).optional().catch(undefined),
  page: z.coerce.number().int().min(1).catch(1).default(1),
});

const ERROR_TYPE_LABEL: Record<string, string> = {
  TransientIntegrationError: "一時的な通信エラー",
  IntegrationValidationError: "入力内容の不備",
  ConflictError: "状態の競合",
  NotFoundError: "対象なし",
  Error: "システムエラー",
};

export default async function ErrorsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const raw = await searchParams;
  const f = filterSchema.parse(raw);
  const open: Prisma.ErrorLogWhereInput = { retryStatus: { not: "RESOLVED" } };
  const where: Prisma.ErrorLogWhereInput = {
    ...(f.view === "open" ? open : f.view === "resolved" ? { retryStatus: "RESOLVED" } : {}),
    ...(f.op ? { operation: f.op } : {}),
    ...(f.q ? { OR: [{ message: { contains: f.q, mode: "insensitive" } }, { property: { name: { contains: f.q, mode: "insensitive" } } }] } : {}),
  };
  const [{ canOperate }, total, rows, openCount, resolvedCount, retryable] = await Promise.all([
    currentPermissions(),
    prisma.errorLog.count({ where }),
    prisma.errorLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (f.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { property: { select: { id: true, displayId: true, name: true } }, listing: { select: { id: true, status: true } } },
    }),
    prisma.errorLog.count({ where: open }),
    prisma.errorLog.count({ where: { retryStatus: "RESOLVED" } }),
    prisma.errorLog.count({ where: { recoverable: true, retryStatus: { in: ["PENDING", "FAILED"] } } }),
  ]);

  return (
    <>
      <PageHeader
        title="エラー管理"
        description="処理中に発生したエラーを確認し、再試行または解決済みにします。一時的なエラーは自動再試行の対象です。"
        actions={canOperate && retryable > 0 ? <RunJobButton url="/api/errors/retry-all" label={`再試行可能なエラーを一括再試行（${retryable}件）`} icon={<RotateCw />} variant="default" /> : undefined}
      >
        <SubNav
          active={`/errors?view=${f.view}`}
          items={[
            { href: "/errors?view=open", label: "未解決", count: openCount },
            { href: "/errors?view=resolved", label: "解決済み", count: resolvedCount },
            { href: "/errors?view=all", label: "すべて" },
          ]}
        />
      </PageHeader>
      <Card>
        <div className="border-b p-4">
          <FilterBar
            fields={[
              { type: "text", name: "q", placeholder: "エラー内容・物件名" },
              { type: "select", name: "op", label: "処理：すべて", options: Object.entries(OPERATION_TYPE).map(([value, label]) => ({ value, label })) },
            ]}
          />
        </div>
        {rows.length ? (
          <ul className="divide-y">
            {rows.map((e) => {
              const resolved = e.retryStatus === "RESOLVED";
              const canRetry = e.recoverable && ["PENDING", "FAILED"].includes(e.retryStatus) && !!e.retryPayload;
              return (
                <li key={e.id} className="flex flex-col gap-2 px-4 py-3 lg:flex-row lg:items-start">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="tabular text-muted-foreground">{formatDateTime(e.createdAt)}</span>
                      <Badge tone="blue">{OPERATION_TYPE[e.operation]}</Badge>
                      <Badge>{ERROR_TYPE_LABEL[e.errorType] ?? e.errorType}</Badge>
                      <StatusBadge status={RETRY_STATUS[e.retryStatus]} />
                      {e.recoverable ? <Badge tone="sky">再試行可能</Badge> : <Badge>要対応（自動再試行なし）</Badge>}
                      {e.retryCount > 0 && <span className="text-muted-foreground">再試行 {e.retryCount}回（最終 {formatDateTime(e.lastRetryAt)}）</span>}
                    </div>
                    <p className={resolved ? "text-sm text-muted-foreground" : "text-sm font-medium"}>{e.message}</p>
                    <div className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                      {e.property && (
                        <Link href={`/properties/${e.property.id}`} className="text-primary hover:underline">
                          {formatPropertyId(e.property.displayId)} {e.property.name}
                        </Link>
                      )}
                      {e.listing && (
                        <Link href={`/listings/${e.listing.id}`} className="text-primary hover:underline">
                          掲載を表示
                        </Link>
                      )}
                      {e.source && <span>取得元：{SOURCE_LABEL[e.source]}</span>}
                      {e.resolvedAt && <span>解決：{formatDateTime(e.resolvedAt)}</span>}
                    </div>
                    {e.detail && (
                      <details>
                        <summary className="cursor-pointer text-xs text-primary">詳細</summary>
                        <pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap rounded-md bg-muted/60 p-2 text-[11px]">{e.detail}</pre>
                      </details>
                    )}
                  </div>
                  {canOperate && <ErrorActions id={e.id} canRetry={canRetry} resolved={resolved} />}
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState title={f.view === "open" ? "未解決のエラーはありません" : "該当するエラーはありません"} />
        )}
        <Pagination page={f.page} pages={Math.max(1, Math.ceil(total / PAGE_SIZE))} total={total} pageSize={PAGE_SIZE} basePath="/errors" params={raw} />
      </Card>
    </>
  );
}
