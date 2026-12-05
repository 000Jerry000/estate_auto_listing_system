import { Card } from "@/components/ui/card";
import { PageHeader, SubNav } from "@/components/ui/misc";
import { FilterBar } from "@/components/common/filter-bar";
import { Pagination } from "@/components/common/pagination";
import { PropertyTable } from "@/components/properties/property-table";
import { FLOOR_PLANS, LISTING_STATUS, RECRUITMENT_STATUS } from "@/lib/labels";
import { currentPermissions } from "@/lib/session";
import { listProperties, propertyFilterSchema } from "@/server/queries/properties";
import { prisma } from "@/lib/db";

export const metadata = { title: "物件一覧" };

export default async function PropertiesPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const raw = await searchParams;
  const filters = propertyFilterSchema.parse(raw);
  const [{ canOperate }, result, pendingChanges] = await Promise.all([
    currentPermissions(),
    listProperties(filters),
    prisma.propertyChange.count({ where: { updateStatus: "PENDING" } }),
  ]);
  return (
    <>
      <PageHeader title="物件一覧" description="取得・正規化された物件情報を検索・絞り込みし、投稿や停止を行います。">
        <SubNav
          active="/properties"
          items={[
            { href: "/properties", label: "物件一覧" },
            { href: "/properties/changes", label: "変更履歴", count: pendingChanges },
          ]}
        />
      </PageHeader>
      <Card>
        <div className="border-b p-4">
          <FilterBar
            fields={[
              { type: "text", name: "q", placeholder: "物件名・物件ID・取得元ID" },
              { type: "text", name: "addr", placeholder: "住所で検索" },
              { type: "select", name: "source", label: "取得元：すべて", options: [{ value: "ATBB", label: "ATBB" }, { value: "ITANDI", label: "ITANDI BB" }] },
              { type: "number", name: "rentMin", placeholder: "賃料（下限）", className: "w-32" },
              { type: "number", name: "rentMax", placeholder: "賃料（上限）", className: "w-32" },
              { type: "select", name: "plan", label: "間取り：すべて", options: FLOOR_PLANS.map((p) => ({ value: p, label: p })) },
              {
                type: "select",
                name: "status",
                label: "募集状況：すべて",
                options: [...Object.entries(RECRUITMENT_STATUS).map(([value, s]) => ({ value, label: s.label })), { value: "ENDED_ALL", label: "募集終了（すべて）" }],
              },
              {
                type: "select",
                name: "pub",
                label: "投稿状況：すべて",
                options: [{ value: "unpublished", label: "未投稿" }, ...Object.entries(LISTING_STATUS).filter(([v]) => v !== "DRAFT").map(([value, s]) => ({ value, label: s.label }))],
              },
              {
                type: "select",
                name: "sort",
                label: "並び順：最新の取得日",
                options: [
                  { value: "created", label: "並び順：新規登録順" },
                  { value: "updated", label: "並び順：最終更新日" },
                  { value: "rent_asc", label: "並び順：賃料の安い順" },
                  { value: "rent_desc", label: "並び順：賃料の高い順" },
                ],
              },
            ]}
          />
        </div>
        <PropertyTable rows={result.rows} canOperate={canOperate} />
        <Pagination page={result.page} pages={result.pages} total={result.total} pageSize={result.pageSize} basePath="/properties" params={raw} />
      </Card>
    </>
  );
}
