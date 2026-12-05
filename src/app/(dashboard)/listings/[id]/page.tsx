import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ArrowLeft, CheckCircle2, MinusCircle, XCircle } from "lucide-react";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DemoNotice, DescriptionList, EmptyState } from "@/components/ui/misc";
import { ListingActions } from "@/components/listings/listing-actions";
import { ListingEditor } from "@/components/listings/listing-editor";
import { prisma } from "@/lib/db";
import { formatDateTime, formatPropertyId } from "@/lib/format";
import { LISTING_ACTION, LISTING_STATUS, RECRUITMENT_STATUS } from "@/lib/labels";
import { currentPermissions } from "@/lib/session";
import { getPublishBlocker } from "@/server/publishing/service";
import { getSetting } from "@/server/settings/system-settings";

export const metadata = { title: "投稿詳細" };

interface Step {
  key: string;
  label: string;
  status: "done" | "failed" | "skipped";
  detail?: string;
}

export default async function ListingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const [listing, { canOperate }, publishing] = await Promise.all([
    prisma.listing.findUnique({
      where: { id },
      include: {
        property: { include: { images: { orderBy: { sortOrder: "asc" } } } },
        template: { select: { name: true } },
        histories: { orderBy: { createdAt: "desc" }, take: 50, include: { actor: { select: { name: true } } } },
      },
    }),
    currentPermissions(),
    getSetting("publishing"),
  ]);
  if (!listing) notFound();
  const p = listing.property;
  const blocker = canOperate ? await getPublishBlocker(p.id) : null;
  const locked = ["PUBLISHING", "UPDATING", "DEACTIVATE_PENDING", "DEACTIVATED"].includes(listing.status);

  return (
    <>
      <div className="mb-4 space-y-1">
        <Link href="/listings" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-3.5" />
          投稿管理に戻る
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-bold">{listing.title}</h1>
          <StatusBadge status={LISTING_STATUS[listing.status]} />
        </div>
        <p className="text-sm text-muted-foreground">
          <Link href={`/properties/${p.id}`} className="text-primary hover:underline">
            {formatPropertyId(p.displayId)} {p.name} {p.roomNumber ?? ""}
          </Link>
          ・募集状況 {RECRUITMENT_STATUS[p.recruitmentStatus].label}
        </p>
      </div>

      <Card className="mb-4">
        <CardContent className="space-y-3 pt-5">
          <DescriptionList
            columns={3}
            items={[
              { label: listing.isSimulated ? "模擬掲載ID" : "掲載ID", value: listing.externalListingId ? <span className="font-mono text-xs">{listing.externalListingId}</span> : "未投稿" },
              { label: "投稿日時", value: formatDateTime(listing.publishedAt) },
              { label: "最終同期", value: formatDateTime(listing.lastSyncedAt) },
              { label: "停止日時", value: formatDateTime(listing.deactivatedAt) },
              { label: "掲載文の生成", value: `${formatDateTime(listing.contentGeneratedAt)}（${listing.generatorProvider === "anthropic" ? "AI" : "テンプレート生成"}・${listing.template?.name ?? "既定"}）` },
              { label: "手動編集", value: formatDateTime(listing.contentEditedAt) },
            ]}
          />
          {listing.lastError && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">最終エラー：{listing.lastError}</p>}
          {listing.isSimulated && <DemoNotice>デモ環境のため、投稿・更新・停止は模擬ジモティーに対して行われます。実際のジモティーには掲載されません。</DemoNotice>}
          {canOperate && <ListingActions listing={listing} canPublish={!blocker} publishBlockedReason={blocker} />}
        </CardContent>
      </Card>

      <ListingEditor
        listingId={listing.id}
        initial={{ title: listing.title, description: listing.description, imageUrls: listing.imageUrls }}
        images={p.images.map((i) => ({ url: i.url, caption: i.caption }))}
        rent={p.rent}
        locationText={listing.locationText}
        maxImages={publishing.maxImages}
        editable={canOperate && !locked}
        lockedReason={!canOperate ? "閲覧権限のため編集できません。" : locked ? `「${LISTING_STATUS[listing.status].label}」の掲載は編集できません。` : null}
      />

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>投稿履歴</CardTitle>
        </CardHeader>
        <CardContent>
          {listing.histories.length ? (
            <ol className="relative space-y-4 border-l pl-5">
              {listing.histories.map((h) => {
                const steps = Array.isArray(h.steps) ? (h.steps as unknown as Step[]) : [];
                return (
                  <li key={h.id} className="relative">
                    <span className="absolute -left-[25px] top-1.5 size-2.5 rounded-full border-2 border-surface bg-primary" />
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span className="tabular">{formatDateTime(h.createdAt)}</span>
                      <Badge tone={h.action === "ERROR" ? "red" : "blue"}>{LISTING_ACTION[h.action]}</Badge>
                      {h.fromStatus && h.toStatus && h.fromStatus !== h.toStatus && (
                        <span>
                          {LISTING_STATUS[h.fromStatus].label} → {LISTING_STATUS[h.toStatus].label}
                        </span>
                      )}
                      <span>・{h.actor?.name ?? "自動処理"}</span>
                    </div>
                    <p className="mt-0.5 text-sm">{h.message}</p>
                    {steps.length > 0 && (
                      <details className="mt-1">
                        <summary className="cursor-pointer text-xs text-primary">処理手順を表示（{steps.length}件）</summary>
                        <ol className="mt-1.5 space-y-1 rounded-md bg-muted/50 p-2.5">
                          {steps.map((s, i) => (
                            <li key={s.key + i} className="flex items-start gap-1.5 text-xs">
                              {s.status === "done" ? <CheckCircle2 className="mt-px size-3.5 text-emerald-600" /> : s.status === "failed" ? <XCircle className="mt-px size-3.5 text-red-600" /> : <MinusCircle className="mt-px size-3.5 text-slate-400" />}
                              <span>
                                {s.label}
                                {s.detail && <span className="ml-1 text-muted-foreground">— {s.detail}</span>}
                              </span>
                            </li>
                          ))}
                        </ol>
                      </details>
                    )}
                  </li>
                );
              })}
            </ol>
          ) : (
            <EmptyState title="履歴はありません" />
          )}
        </CardContent>
      </Card>
    </>
  );
}
