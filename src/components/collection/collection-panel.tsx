"use client";
import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { CheckCircle2, CloudDownload, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/misc";
import { apiFetch } from "@/lib/client-api";
import { useJobs, type JobView } from "@/hooks/use-job";

type Source = "ATBB" | "ITANDI" | "BOTH";

const RESULT_ITEMS: { key: string; label: string; href?: string }[] = [
  { key: "fetched", label: "取得件数" },
  { key: "created", label: "新規物件", href: "/properties?sort=created" },
  { key: "modified", label: "取得元で更新" },
  { key: "unchanged", label: "変更なし" },
  { key: "duplicateCandidates", label: "重複候補", href: "/collection/duplicates" },
  { key: "missing", label: "要確認", href: "/collection/monitoring" },
  { key: "errors", label: "エラー", href: "/errors" },
];

function JobResult({ job }: { job: JobView }) {
  const r = job.result ?? {};
  const changes = r.changes && typeof r.changes === "object" ? Number((r.changes as Record<string, unknown>).changed ?? 0) : null;
  return (
    <div className="rounded-lg border bg-surface p-3" data-testid={`job-${job.type}`} data-status={job.status}>
      <div className="mb-2 flex items-center gap-2 text-sm font-medium">
        {job.status === "SUCCEEDED" ? <CheckCircle2 className="size-4 text-emerald-600" /> : job.status === "FAILED" ? <XCircle className="size-4 text-red-600" /> : <Loader2 className="size-4 animate-spin text-primary" />}
        {job.typeLabel}
        <span className="ml-auto text-xs font-normal text-muted-foreground">{job.status === "SUCCEEDED" ? "完了" : job.status === "FAILED" ? "失敗" : job.status === "CANCELLED" ? "スキップ" : `${job.progress}%`}</span>
      </div>
      {["QUEUED", "RUNNING"].includes(job.status) && (
        <div className="space-y-1">
          <Progress value={job.progress} indeterminate={job.status === "QUEUED"} />
          <p className="text-xs text-muted-foreground">{job.progressMessage ?? "待機中"}</p>
        </div>
      )}
      {job.status === "SUCCEEDED" && (
        <dl className="grid grid-cols-4 gap-2 sm:grid-cols-8">
          {RESULT_ITEMS.map((item) => {
            const v = typeof r[item.key] === "number" ? (r[item.key] as number) : 0;
            const body = (
              <>
                <dt className="text-[11px] text-muted-foreground">{item.label}</dt>
                <dd className="text-base font-semibold tabular">{v}</dd>
              </>
            );
            return item.href && v > 0 ? (
              <Link key={item.key} href={item.href} className="rounded-md bg-primary-soft/60 px-2 py-1 hover:bg-primary-soft">
                {body}
              </Link>
            ) : (
              <div key={item.key} className="rounded-md bg-muted/60 px-2 py-1">
                {body}
              </div>
            );
          })}
          {changes !== null && (
            <Link href="/properties/changes" className="rounded-md bg-primary-soft/60 px-2 py-1 hover:bg-primary-soft">
              <dt className="text-[11px] text-muted-foreground">内容の変更</dt>
              <dd className="text-base font-semibold tabular">{changes}</dd>
            </Link>
          )}
        </dl>
      )}
      {job.status !== "SUCCEEDED" && job.error && <p className="text-xs text-red-700">{job.error}</p>}
      {job.status === "SUCCEEDED" && typeof r.message === "string" && <p className="mt-2 text-xs text-muted-foreground">{r.message}</p>}
    </div>
  );
}

export function CollectionPanel({ canOperate, enabled }: { canOperate: boolean; enabled: Record<"ATBB" | "ITANDI", boolean> }) {
  const { jobs, track, running } = useJobs();
  const [sending, setSending] = useState<Source | null>(null);

  const start = async (source: Source) => {
    setSending(source);
    try {
      const res = await apiFetch<{ jobIds: string[]; message: string }>("/api/collection/run", { body: { source } });
      track(res.jobIds);
      toast.info(res.message);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "取得を開始できませんでした。");
    } finally {
      setSending(null);
    }
  };
  const busy = !!sending || (jobs.length > 0 && running);
  const collectJobs = jobs.filter((j) => j.type === "COLLECT_ATBB" || j.type === "COLLECT_ITANDI");

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => start("ATBB")} loading={sending === "ATBB"} disabled={!canOperate || busy || !enabled.ATBB}>
          {sending !== "ATBB" && <CloudDownload />}
          ATBBから取得
        </Button>
        <Button onClick={() => start("ITANDI")} loading={sending === "ITANDI"} disabled={!canOperate || busy || !enabled.ITANDI}>
          {sending !== "ITANDI" && <CloudDownload />}
          ITANDI BBから取得
        </Button>
        <Button variant="outline" onClick={() => start("BOTH")} loading={sending === "BOTH"} disabled={!canOperate || busy || !enabled.ATBB || !enabled.ITANDI}>
          {sending !== "BOTH" && <CloudDownload />}
          両方から取得
        </Button>
      </div>
      {!canOperate && <p className="text-xs text-muted-foreground">閲覧権限のため、取得を実行できません。</p>}
      {collectJobs.length > 0 && (
        <div className="space-y-2">
          {collectJobs.map((j) => (
            <JobResult key={j.id} job={j} />
          ))}
        </div>
      )}
    </div>
  );
}
