import Link from "next/link";
import { Plus, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { TemplateActions } from "@/components/templates/template-actions";
import { prisma } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { currentPermissions } from "@/lib/session";
import { SECTION_LABELS, type SectionKey } from "@/server/templates/render";

export const metadata = { title: "投稿テンプレート" };

export default async function TemplatesPage() {
  const [{ canOperate }, templates] = await Promise.all([
    currentPermissions(),
    prisma.listingTemplate.findMany({ orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }], include: { _count: { select: { listings: true } } } }),
  ]);
  return (
    <>
      <PageHeader
        title="投稿テンプレート"
        description="ジモティー掲載文の構成（タイトル・説明文・物件情報ブロックの順番・問い合わせ先）を管理します。"
        actions={
          canOperate ? (
            <Button asChild>
              <Link href="/templates/new">
                <Plus />
                新規作成
              </Link>
            </Button>
          ) : undefined
        }
      />
      {templates.length ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {templates.map((t) => (
            <Card key={t.id} className="flex flex-col p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-1.5 font-semibold">
                    {t.isDefault && <Star className="size-4 fill-amber-400 text-amber-400" aria-label="既定" />}
                    {t.name}
                  </h3>
                  {t.description && <p className="mt-0.5 text-xs text-muted-foreground">{t.description}</p>}
                </div>
                {t.isDefault && <Badge tone="amber">既定</Badge>}
              </div>
              <div className="mt-3 space-y-2 text-xs">
                <div>
                  <div className="text-muted-foreground">タイトル</div>
                  <code className="mt-0.5 block truncate rounded bg-muted/60 px-2 py-1">{t.titleTemplate}</code>
                </div>
                <div>
                  <div className="text-muted-foreground">物件情報ブロック</div>
                  <div className="mt-0.5 flex flex-wrap gap-1">
                    {t.sectionOrder.map((k, i) => (
                      <Badge key={k}>
                        {i + 1}. {SECTION_LABELS[k as SectionKey] ?? k}
                      </Badge>
                    ))}
                  </div>
                </div>
              </div>
              <div className="mt-auto flex items-center justify-between gap-2 pt-4 text-xs text-muted-foreground">
                <span>
                  使用中 {t._count.listings}件・更新 {formatDateTime(t.updatedAt)}
                </span>
                <TemplateActions id={t.id} name={t.name} isDefault={t.isDefault} canEdit={canOperate} />
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState title="テンプレートがありません" description="「新規作成」からテンプレートを作成してください。" />
        </Card>
      )}
    </>
  );
}
