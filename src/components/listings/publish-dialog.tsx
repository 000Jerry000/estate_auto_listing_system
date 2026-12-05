"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, Circle, Loader2, MinusCircle, Send, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DemoNotice, Progress } from "@/components/ui/misc";
import { apiFetch } from "@/lib/client-api";

export interface PublishStep {
  key: string;
  label: string;
  status: "done" | "failed" | "skipped";
  detail?: string;
}

interface PublishResponse {
  ok: boolean;
  message: string;
  steps: PublishStep[];
  externalListingId: string | null;
  simulated?: boolean;
}

const PLANNED = ["物件情報の準備", "掲載タイトルの生成", "説明文の生成", "物件画像の選択", "位置情報の準備", "掲載の実行", "掲載IDの保存", "投稿ステータスの更新"];

/**
 * 投稿ダイアログ。サーバーで実際に実行された各手順の結果のみを表示します（成功の偽装はしません）。
 */
export function PublishButton({
  url,
  label = "投稿する",
  variant = "default",
  size = "default",
  disabled,
  isSimulated = true,
  showTrigger = true,
}: {
  url: string;
  label?: string;
  variant?: "default" | "outline";
  size?: "default" | "sm";
  disabled?: boolean;
  isSimulated?: boolean;
  /** false の場合ボタンは表示しない（投稿後の再描画でも結果ダイアログを閉じないよう、コンポーネント自体は維持する） */
  showTrigger?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<"confirm" | "running" | "done">("confirm");
  const [result, setResult] = useState<PublishResponse | null>(null);

  const start = async () => {
    setState("running");
    try {
      const res = await apiFetch<PublishResponse>(url, { body: {} });
      setResult(res);
      if (res.ok) toast.success(res.message);
      else toast.error(res.message);
    } catch (err) {
      const message = err instanceof Error ? err.message : "投稿に失敗しました。";
      setResult({ ok: false, message, steps: [], externalListingId: null });
      toast.error(message);
    } finally {
      setState("done");
      router.refresh();
    }
  };

  const reset = (o: boolean) => {
    setOpen(o);
    if (!o) {
      setState("confirm");
      setResult(null);
    }
  };

  const steps: { key: string; label: string; status?: PublishStep["status"]; detail?: string }[] = result?.steps.length ? result.steps : PLANNED.map((l) => ({ key: l, label: l }));

  return (
    <>
      {(showTrigger || open) && (
        <Button variant={variant} size={size} onClick={() => setOpen(true)} disabled={disabled} className={showTrigger ? undefined : "hidden"}>
          <Send />
          {label}
        </Button>
      )}
      <Dialog open={open} onOpenChange={(o) => state !== "running" && reset(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{label}</DialogTitle>
            <DialogDescription>
              {state === "confirm" ? "以下の手順でジモティーへの投稿処理を実行します。" : state === "running" ? "投稿処理を実行しています…" : result?.message}
            </DialogDescription>
          </DialogHeader>
          {isSimulated && <DemoNotice>デモ環境では模擬ジモティーに投稿されます。実際のジモティーには掲載されません。</DemoNotice>}
          {state === "running" && <Progress indeterminate />}
          <ol className="space-y-2" aria-live="polite">
            {steps.map((s, i) => (
              <li key={s.key + i} className="flex items-start gap-2.5 text-sm">
                <span className="mt-0.5">
                  {s.status === "done" ? (
                    <CheckCircle2 className="size-4 text-emerald-600" aria-label="完了" />
                  ) : s.status === "failed" ? (
                    <XCircle className="size-4 text-red-600" aria-label="失敗" />
                  ) : s.status === "skipped" ? (
                    <MinusCircle className="size-4 text-slate-400" aria-label="未実行" />
                  ) : state === "running" ? (
                    <Loader2 className="size-4 animate-spin text-muted-foreground" />
                  ) : (
                    <Circle className="size-4 text-slate-300" />
                  )}
                </span>
                <span className="flex-1">
                  <span className={s.status === "failed" ? "text-red-700" : s.status === "skipped" ? "text-muted-foreground" : undefined}>
                    {i + 1}. {s.label}
                  </span>
                  {s.detail && <span className="block break-all text-xs text-muted-foreground">{s.detail}</span>}
                </span>
              </li>
            ))}
          </ol>
          {state === "done" && result?.ok && result.externalListingId && (
            <p className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              {isSimulated ? "模擬掲載ID" : "掲載ID"}：<span className="font-mono">{result.externalListingId}</span>
            </p>
          )}
          <DialogFooter>
            {state === "confirm" ? (
              <>
                <Button variant="outline" onClick={() => reset(false)}>
                  キャンセル
                </Button>
                <Button onClick={start}>
                  <Send />
                  投稿を実行
                </Button>
              </>
            ) : (
              <Button onClick={() => reset(false)} disabled={state === "running"}>
                閉じる
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
