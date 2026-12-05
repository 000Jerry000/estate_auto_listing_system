import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ArrowLeft } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { TemplateEditor, type TemplateForm } from "@/components/templates/template-editor";
import { prisma } from "@/lib/db";
import { formatPropertyId, formatYen } from "@/lib/format";
import { currentPermissions } from "@/lib/session";
import { normalizeAddress } from "@/server/normalization/normalize";
import { DEFAULT_TEMPLATE } from "@/server/templates/service";
import type { SectionKey } from "@/server/templates/render";

export const metadata = { title: "テンプレート編集" };

export default async function TemplateEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const isNew = id === "new";
  if (!isNew && !z.string().uuid().safeParse(id).success) notFound();
  const [{ canOperate }, template, properties] = await Promise.all([
    currentPermissions(),
    isNew ? null : prisma.listingTemplate.findUnique({ where: { id } }),
    prisma.property.findMany({
      where: { duplicateOfId: null, recruitmentStatus: "AVAILABLE" },
      orderBy: { displayId: "asc" },
      take: 40,
      include: { images: { orderBy: { sortOrder: "asc" }, take: 10, select: { url: true } } },
    }),
  ]);
  if (!isNew && !template) notFound();
  if (isNew && !canOperate) notFound();

  const initial: TemplateForm = template
    ? {
        name: template.name,
        description: template.description ?? "",
        titleTemplate: template.titleTemplate,
        descriptionTemplate: template.descriptionTemplate,
        sectionOrder: template.sectionOrder as SectionKey[],
        contactInfo: template.contactInfo,
        callToAction: template.callToAction,
      }
    : { ...DEFAULT_TEMPLATE, name: "新しいテンプレート", description: "", sectionOrder: DEFAULT_TEMPLATE.sectionOrder as SectionKey[] };

  return (
    <>
      <div className="mb-4 space-y-1">
        <Link href="/templates" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-3.5" />
          投稿テンプレートに戻る
        </Link>
        <h1 className="flex items-center gap-2 text-xl font-bold">
          {isNew ? "テンプレートの新規作成" : template!.name}
          {template?.isDefault && <Badge tone="amber">既定</Badge>}
        </h1>
      </div>
      <TemplateEditor
        id={isNew ? null : id}
        initial={initial}
        canEdit={canOperate}
        properties={properties.map((p) => ({
          id: p.id,
          label: `${formatPropertyId(p.displayId)} ${p.name} ${p.roomNumber ?? ""}（${p.floorPlan}・${formatYen(p.rent)}）`,
          imageUrls: p.images.map((i) => i.url),
          locationText: normalizeAddress(p.street, { prefecture: p.prefecture, city: p.city }).publicArea,
        }))}
      />
    </>
  );
}
