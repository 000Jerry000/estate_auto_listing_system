"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Play } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Progress } from "@/components/ui/misc";
import { apiFetch } from "@/lib/client-api";
import { useJobs } from "@/hooks/use-job";

/**
 * ジョブを登録して進捗を表示するボタン。
 * API は { jobId, message } を返す必要があります。
 */
export function RunJobButton({ url, body, label, icon, variant = "outline", size, showProgress = true, disabled }: { url: string; body?: unknown; label: string; icon?: React.ReactNode; variant?: ButtonProps["variant"]; size?: ButtonProps["size"]; showProgress?: boolean; disabled?: boolean }) {
  const { jobs, track, running } = useJobs();
  const [sending, setSending] = useState(false);
  const job = jobs[jobs.length - 1];
  const start = async () => {
    setSending(true);
    try {
      const res = await apiFetch<{ jobId: string; message?: string }>(url, { body: body ?? {} });
      track([res.jobId]);
      if (res.message) toast.info(res.message);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "ジョブを登録できませんでした。");
    } finally {
      setSending(false);
    }
  };
  const busy = sending || (jobs.length > 0 && running);
  return (
    <div className="flex flex-col gap-1.5" data-job-status={job?.status ?? (sending ? "SENDING" : "IDLE")}>
      <Button variant={variant} size={size} onClick={start} loading={busy} disabled={disabled}>
        {!busy && (icon ?? <Play />)}
        {label}
      </Button>
      {showProgress && job && ["QUEUED", "RUNNING"].includes(job.status) && (
        <div className="w-full min-w-40 space-y-1">
          <Progress value={job.progress} />
          <p className="truncate text-[11px] text-muted-foreground">{job.progressMessage ?? "待機中"}</p>
        </div>
      )}
    </div>
  );
}
