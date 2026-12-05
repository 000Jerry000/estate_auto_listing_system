"use client";
import { CircleStop, RefreshCw, RotateCcw, Upload } from "lucide-react";
import type { ListingStatus } from "@/generated/prisma/enums";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/dialog";
import { useAction } from "@/hooks/use-action";
import { PublishButton } from "./publish-dialog";

/** 掲載の状態に応じて実行可能な操作のみを表示します */
export function ListingActions({
  listing,
  canPublish,
  publishBlockedReason,
  size = "default",
  compact = false,
}: {
  listing: { id: string; status: ListingStatus; externalListingId: string | null; isSimulated: boolean; publishedAt?: Date | string | null };
  canPublish: boolean;
  publishBlockedReason?: string | null;
  size?: "default" | "sm";
  /** 一覧表示用: 主要な操作のみ表示 */
  compact?: boolean;
}) {
  const { run, isPending } = useAction();
  const confirm = useConfirm();
  const s = listing.status;
  const hasExternal = !!listing.externalListingId;
  const canShowPublish = ["DRAFT", "PREPARING", "ERROR", "DEACTIVATED"].includes(s) && !(s === "ERROR" && hasExternal);

  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* 投稿ボタンは状態に関わらずマウントを維持（投稿完了後も結果ダイアログを表示し続けるため） */}
      <span title={!canPublish && publishBlockedReason ? publishBlockedReason : undefined} className={canShowPublish ? undefined : "contents"}>
        <PublishButton
          url={`/api/listings/${listing.id}/publish`}
          label={s === "DEACTIVATED" || (s === "ERROR" && listing.publishedAt) ? "再投稿する" : "投稿する"}
          size={size}
          disabled={!canPublish}
          isSimulated={listing.isSimulated}
          showTrigger={canShowPublish}
        />
      </span>
      {(s === "UPDATE_PENDING" || (s === "ERROR" && hasExternal) || (s === "PUBLISHED" && !compact)) && (
        <Button
          size={size}
          variant={s === "PUBLISHED" ? "outline" : "default"}
          loading={isPending("update")}
          onClick={() => run("update", `/api/listings/${listing.id}/update`)}
        >
          <Upload />
          {s === "PUBLISHED" ? "掲載内容を再送信" : "掲載を更新する"}
        </Button>
      )}
      {(compact ? s === "PUBLISHED" : ["PUBLISHED", "UPDATE_PENDING", "ERROR", "DRAFT", "PREPARING"].includes(s)) && (
        <Button
          size={size}
          variant="outline"
          loading={isPending("deactivate")}
          onClick={async () => {
            const ok = await confirm({
              title: hasExternal ? "掲載停止タスクを作成しますか？" : "下書きを停止しますか？",
              description: hasExternal ? "「停止待ち」になり、停止処理の実行時にジモティー上の掲載が停止されます。" : "まだ投稿されていないため、外部への停止処理は行われません。",
              confirmLabel: "停止する",
              destructive: true,
            });
            if (ok) await run("deactivate", `/api/listings/${listing.id}/deactivate`, { body: { reason: "管理画面から手動で停止" } });
          }}
        >
          <CircleStop />
          掲載停止
        </Button>
      )}
      {s === "DEACTIVATE_PENDING" && (
        <Button size={size} variant="destructive" loading={isPending("exec")} onClick={() => run("exec", `/api/listings/${listing.id}/execute-deactivation`)}>
          <CircleStop />
          停止処理を実行
        </Button>
      )}
      {hasExternal && !compact && (
        <Button size={size} variant="ghost" loading={isPending("sync")} onClick={() => run("sync", `/api/listings/${listing.id}/sync`)}>
          <RefreshCw />
          状態を確認
        </Button>
      )}
      {!compact && !canPublish && publishBlockedReason && ["DRAFT", "PREPARING", "ERROR", "DEACTIVATED"].includes(s) && (
        <span className="flex items-center gap-1 text-xs text-amber-700">
          <RotateCcw className="size-3" />
          {publishBlockedReason}
        </span>
      )}
    </div>
  );
}
