import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, GitMerge, Link2, TriangleAlert } from "lucide-react";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DemoNotice, DescriptionList, EmptyState } from "@/components/ui/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Gallery } from "@/components/properties/gallery";
import { EditPropertyButton, GenerateContentButton, SourceSimulatorLink } from "@/components/properties/property-actions";
import { PublishButton } from "@/components/listings/publish-dialog";
import { ListingActions } from "@/components/listings/listing-actions";
import { JimotyPreview } from "@/components/listings/jimoty-preview";
import { formatArea, formatDateTime, formatFeeOrNone, formatPropertyId, formatYen } from "@/lib/format";
import { CHANGE_UPDATE_STATUS, DEMO_SOURCE_STATUS, DUPLICATE_CONFIDENCE, DUPLICATE_STATUS, HISTORY_EVENT, LISTING_ACTION, LISTING_STATUS, RECRUITMENT_STATUS, SOURCE_LABEL } from "@/lib/labels";
import { currentPermissions } from "@/lib/session";
import { getPropertyDetail } from "@/server/queries/properties";
import { getPublishBlocker } from "@/server/publishing/service";

export const metadata = { title: "物件詳細" };

export default async function PropertyDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [detail, { canOperate }] = await Promise.all([getPropertyDetail(id), currentPermissions()]);
  if (!detail) notFound();
  const { property: p, sourceRecord, templates } = detail;
  const listing = p.listing;
  const blocker = await getPublishBlocker(p.id);
  const priceChanges = p.changes.filter((c) => ["rent", "managementFee", "deposit", "keyMoney"].includes(c.field));
  const candidates = [
    ...p.duplicateCandidatesA.map((c) => ({ ...c, other: c.propertyB })),
    ...p.duplicateCandidatesB.map((c) => ({ ...c, other: c.propertyA })),
  ].sort((a, b) => b.score - a.score);
  const built = p.builtYear ? `${p.builtYear}年${p.builtMonth ? `${p.builtMonth}月` : ""}` : null;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <Link href="/properties" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-3.5" />
            物件一覧に戻る
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold">{p.name}{p.roomNumber ? ` ${p.roomNumber}号室` : ""}</h1>
            <StatusBadge status={RECRUITMENT_STATUS[p.recruitmentStatus]} />
            {listing ? <StatusBadge status={LISTING_STATUS[listing.status]} /> : <Badge>未投稿</Badge>}
            {p.needsUpdate && <Badge tone="amber">更新が必要</Badge>}
          </div>
          <p className="text-sm text-muted-foreground">
            <span className="font-mono">{formatPropertyId(p.displayId)}</span>・{SOURCE_LABEL[p.sourceCode]}（{p.sourcePropertyId}）・{p.address}
          </p>
        </div>
        {canOperate && (
          <div className="flex flex-wrap gap-2">
            <EditPropertyButton
              property={{ id: p.id, name: p.name, rent: p.rent, managementFee: p.managementFee, deposit: p.deposit, keyMoney: p.keyMoney, floorPlan: p.floorPlan, area: p.area, availableNote: p.availableNote, nearestStation: p.nearestStation, walkingMinutes: p.walkingMinutes, equipment: p.equipment, description: p.description }}
            />
            <GenerateContentButton propertyId={p.id} templates={templates} hasListing={!!listing} disabled={!!listing && ["PUBLISHING", "UPDATING", "DEACTIVATE_PENDING"].includes(listing.status)} />
            <PublishButton url={`/api/properties/${p.id}/publish`} disabled={!!blocker} showTrigger={!listing} />
          </div>
        )}
      </div>

      {p.duplicateOf && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-violet-200 bg-violet-50 px-4 py-2.5 text-sm text-violet-900">
          <GitMerge className="size-4" />
          この物件は
          <Link className="font-medium underline" href={`/properties/${p.duplicateOf.id}`}>
            {formatPropertyId(p.duplicateOf.displayId)} {p.duplicateOf.name}
          </Link>
          と同一物件として統合されています（投稿対象外）。
        </div>
      )}
      {!listing && blocker && canOperate && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          <TriangleAlert className="size-4" />
          {blocker}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-2">
          <Card className="p-4">
            <Gallery images={p.images} name={p.name} />
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>取得元情報</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <DescriptionList
                columns={1}
                items={[
                  { label: "取得元", value: SOURCE_LABEL[p.sourceCode] },
                  { label: "取得元物件ID", value: <span className="font-mono">{p.sourcePropertyId}</span> },
                  { label: "管理番号", value: p.managementCode ?? "-" },
                  { label: "初回取得日時", value: formatDateTime(p.createdAt) },
                  { label: "最終取得日時", value: formatDateTime(p.lastCollectedAt) },
                  { label: "最終確認日時", value: formatDateTime(p.lastCheckedAt) },
                  { label: "取得元の最終更新", value: formatDateTime(p.sourceModifiedAt) },
                  { label: "未検出回数（連続）", value: `${p.missingCount}回` },
                  ...(sourceRecord ? [{ label: "取得元での掲載状態（デモ）", value: <StatusBadge status={DEMO_SOURCE_STATUS[sourceRecord.status]} /> }] : []),
                ]}
              />
              {sourceRecord && canOperate && <SourceSimulatorLink recordId={sourceRecord.id} />}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4 lg:col-span-3">
          <Card>
            <CardHeader>
              <CardTitle>物件情報</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { l: "賃料", v: formatYen(p.rent), strong: true },
                  { l: "管理費", v: formatFeeOrNone(p.managementFee) },
                  { l: "敷金", v: formatFeeOrNone(p.deposit) },
                  { l: "礼金", v: formatFeeOrNone(p.keyMoney) },
                ].map((x) => (
                  <div key={x.l} className="rounded-lg bg-muted/60 px-3 py-2">
                    <div className="text-xs text-muted-foreground">{x.l}</div>
                    <div className={x.strong ? "text-lg font-bold text-primary tabular" : "font-medium tabular"}>{x.v}</div>
                  </div>
                ))}
              </div>
              <DescriptionList
                items={[
                  { label: "所在地", value: p.address },
                  { label: "交通", value: p.nearestStation ? `${p.stationLine ? `${p.stationLine} ` : ""}${p.nearestStation}駅 徒歩${p.walkingMinutes ?? "-"}分` : "-" },
                  { label: "間取り", value: p.floorPlan },
                  { label: "専有面積", value: formatArea(p.area) },
                  { label: "建物種別", value: p.buildingType },
                  { label: "構造", value: p.structure ?? "-" },
                  { label: "築年月", value: built ?? "-" },
                  { label: "階数", value: p.floor ? `${p.floor}階${p.buildingFloors ? ` / ${p.buildingFloors}階建` : ""}` : "-" },
                  { label: "入居可能時期", value: p.availableNote ?? "-" },
                  { label: "最終更新", value: formatDateTime(p.updatedAt) },
                ]}
              />
              <div className="mt-4 space-y-1.5">
                <div className="text-xs text-muted-foreground">設備</div>
                <div className="flex flex-wrap gap-1.5">
                  {p.equipment.length ? p.equipment.map((e) => <Badge key={e}>{e}</Badge>) : <span className="text-sm text-muted-foreground">登録なし</span>}
                </div>
              </div>
              {p.description && (
                <div className="mt-4 space-y-1.5">
                  <div className="text-xs text-muted-foreground">物件説明（取得元）</div>
                  <p className="whitespace-pre-wrap text-sm">{p.description}</p>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <CardTitle>ジモティー投稿</CardTitle>
              {listing && (
                <Button asChild variant="ghost" size="sm">
                  <Link href={`/listings/${listing.id}`}>
                    <Link2 />
                    投稿詳細・編集
                  </Link>
                </Button>
              )}
            </CardHeader>
            <CardContent className="space-y-3">
              {!listing ? (
                <EmptyState title="まだ掲載文が作成されていません" description="「掲載文を生成」でタイトルと説明文を作成し、内容を確認してから投稿できます。" />
              ) : (
                <>
                  <DescriptionList
                    columns={3}
                    items={[
                      { label: "投稿ステータス", value: <StatusBadge status={LISTING_STATUS[listing.status]} /> },
                      { label: listing.isSimulated ? "模擬掲載ID" : "掲載ID", value: listing.externalListingId ? <span className="font-mono text-xs">{listing.externalListingId}</span> : "-" },
                      { label: "投稿日時", value: formatDateTime(listing.publishedAt) },
                      { label: "最終同期", value: formatDateTime(listing.lastSyncedAt) },
                      { label: "使用テンプレート", value: listing.template?.name ?? "-" },
                      { label: "生成方法", value: listing.generatorProvider === "anthropic" ? "AI（Claude）" : listing.generatorProvider ? "テンプレート生成" : "-" },
                    ]}
                  />
                  {listing.lastError && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">最終エラー：{listing.lastError}</p>}
                  {listing.isSimulated && listing.externalListingId && <DemoNotice>デモ環境のため、模擬ジモティーに掲載されています。実際のジモティーには掲載されていません。</DemoNotice>}
                  {canOperate && <ListingActions listing={listing} canPublish={!blocker} publishBlockedReason={blocker} />}
                  <details className="group">
                    <summary className="cursor-pointer text-sm text-primary">
                      掲載プレビューを表示
                    </summary>
                    <div className="mt-3">
                      <JimotyPreview data={{ title: listing.title, description: listing.description, imageUrls: listing.imageUrls, locationText: listing.locationText, rent: p.rent }} />
                    </div>
                  </details>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <Card className="mt-4">
        <Tabs defaultValue="history">
          <TabsList>
            <TabsTrigger value="history">取得・更新履歴（{p.histories.length}）</TabsTrigger>
            <TabsTrigger value="price">価格変更履歴（{priceChanges.length}）</TabsTrigger>
            <TabsTrigger value="changes">すべての変更（{p.changes.length}）</TabsTrigger>
            <TabsTrigger value="listing">投稿履歴（{listing?.histories.length ?? 0}）</TabsTrigger>
            <TabsTrigger value="dup">重複候補（{candidates.length + p.duplicates.length}）</TabsTrigger>
          </TabsList>
          <TabsContent value="history">
            {p.histories.length ? (
              <ol className="relative space-y-3 border-l pl-5">
                {p.histories.map((h) => (
                  <li key={h.id} className="relative">
                    <span className="absolute -left-[25px] top-1.5 size-2.5 rounded-full border-2 border-surface bg-primary" />
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span className="tabular">{formatDateTime(h.createdAt)}</span>
                      <Badge tone="blue">{HISTORY_EVENT[h.event]}</Badge>
                      {h.fromStatus && h.toStatus && (
                        <span>
                          {RECRUITMENT_STATUS[h.fromStatus].label} → {RECRUITMENT_STATUS[h.toStatus].label}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-sm">{h.message}</p>
                  </li>
                ))}
              </ol>
            ) : (
              <EmptyState title="履歴はありません" />
            )}
          </TabsContent>
          <TabsContent value="price" className="p-0">
            <ChangeTable rows={priceChanges} empty="価格の変更はありません" />
          </TabsContent>
          <TabsContent value="changes" className="p-0">
            <ChangeTable rows={p.changes} empty="変更はありません" />
          </TabsContent>
          <TabsContent value="listing" className="p-0">
            {listing?.histories.length ? (
              <Table>
                <THead>
                  <TR>
                    <TH>日時</TH>
                    <TH>操作</TH>
                    <TH>ステータス</TH>
                    <TH>内容</TH>
                    <TH>実行者</TH>
                  </TR>
                </THead>
                <TBody>
                  {listing.histories.map((h) => (
                    <TR key={h.id}>
                      <TD className="whitespace-nowrap tabular">{formatDateTime(h.createdAt)}</TD>
                      <TD className="whitespace-nowrap">{LISTING_ACTION[h.action]}</TD>
                      <TD className="whitespace-nowrap text-xs">
                        {h.fromStatus ? LISTING_STATUS[h.fromStatus].label : "-"} → {h.toStatus ? LISTING_STATUS[h.toStatus].label : "-"}
                      </TD>
                      <TD className="min-w-64">
                        {h.message}
                        {h.isSimulated && h.externalListingId && <Badge className="ml-1.5">デモ</Badge>}
                      </TD>
                      <TD className="whitespace-nowrap text-xs text-muted-foreground">{h.actor?.name ?? "自動処理"}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            ) : (
              <EmptyState title="投稿履歴はありません" />
            )}
          </TabsContent>
          <TabsContent value="dup" className="p-0">
            {candidates.length || p.duplicates.length ? (
              <Table>
                <THead>
                  <TR>
                    <TH>物件</TH>
                    <TH>取得元</TH>
                    <TH className="text-right">スコア</TH>
                    <TH>信頼度</TH>
                    <TH>判定理由</TH>
                    <TH>状態</TH>
                  </TR>
                </THead>
                <TBody>
                  {p.duplicates.map((d) => (
                    <TR key={d.id}>
                      <TD>
                        <Link className="text-primary hover:underline" href={`/properties/${d.id}`}>
                          {formatPropertyId(d.displayId)} {d.name}
                        </Link>
                      </TD>
                      <TD>{SOURCE_LABEL[d.sourceCode]}</TD>
                      <TD className="text-right">-</TD>
                      <TD>-</TD>
                      <TD className="text-xs">この物件に統合済み</TD>
                      <TD>
                        <Badge tone="violet">統合済み</Badge>
                      </TD>
                    </TR>
                  ))}
                  {candidates.map((c) => (
                    <TR key={c.id}>
                      <TD>
                        <Link className="text-primary hover:underline" href={`/properties/${c.other.id}`}>
                          {formatPropertyId(c.other.displayId)} {c.other.name}
                        </Link>
                      </TD>
                      <TD>{SOURCE_LABEL[c.other.sourceCode]}</TD>
                      <TD className="text-right font-medium tabular">{c.score}</TD>
                      <TD>
                        <StatusBadge status={DUPLICATE_CONFIDENCE[c.confidence]} />
                      </TD>
                      <TD className="text-xs">{c.reasons.join("・")}</TD>
                      <TD>
                        <StatusBadge status={DUPLICATE_STATUS[c.status]} />
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            ) : (
              <EmptyState title="重複候補はありません" />
            )}
            {candidates.some((c) => c.status === "PENDING") && (
              <div className="border-t p-3 text-right">
                <Button asChild variant="outline" size="sm">
                  <Link href="/collection/duplicates">
                    <ExternalLink />
                    重複候補を確認する
                  </Link>
                </Button>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </Card>
    </>
  );
}

function ChangeTable({ rows, empty }: { rows: { id: string; detectedAt: Date; fieldLabel: string; oldValue: string | null; newValue: string | null; updateStatus: keyof typeof CHANGE_UPDATE_STATUS }[]; empty: string }) {
  if (!rows.length) return <EmptyState title={empty} />;
  return (
    <Table>
      <THead>
        <TR>
          <TH>検知日時</TH>
          <TH>項目</TH>
          <TH>変更前</TH>
          <TH>変更後</TH>
          <TH>掲載への反映</TH>
        </TR>
      </THead>
      <TBody>
        {rows.map((c) => (
          <TR key={c.id}>
            <TD className="whitespace-nowrap tabular">{formatDateTime(c.detectedAt)}</TD>
            <TD className="whitespace-nowrap font-medium">{c.fieldLabel}</TD>
            <TD className="max-w-72 text-muted-foreground line-through decoration-slate-300">{c.oldValue ?? "-"}</TD>
            <TD className="max-w-72">{c.newValue ?? "-"}</TD>
            <TD>
              <StatusBadge status={CHANGE_UPDATE_STATUS[c.updateStatus]} />
            </TD>
          </TR>
        ))}
      </TBody>
    </Table>
  );
}
