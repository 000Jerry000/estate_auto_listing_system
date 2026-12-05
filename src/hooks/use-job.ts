"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { apiFetch } from "@/lib/client-api";

export interface JobView {
  id: string;
  type: string;
  typeLabel: string;
  status: "QUEUED" | "RUNNING" | "SUCCEEDED" | "FAILED" | "CANCELLED";
  progress: number;
  progressMessage: string | null;
  result: Record<string, unknown> | null;
  error: string | null;
}

/** バックグラウンドジョブを監視し、進捗と結果を返します */
export function useJobs(initialIds: string[] = []) {
  const router = useRouter();
  const [jobs, setJobs] = useState<Record<string, JobView>>({});
  const [ids, setIds] = useState<string[]>(initialIds);
  const notified = useRef(new Set<string>());

  const track = useCallback((newIds: string[]) => {
    setIds((prev) => [...new Set([...prev, ...newIds])]);
  }, []);

  useEffect(() => {
    const active = ids.filter((id) => !jobs[id] || ["QUEUED", "RUNNING"].includes(jobs[id].status));
    if (!active.length) return;
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch<{ jobs: JobView[] }>(`/api/jobs?ids=${active.join(",")}`);
        let finished = false;
        setJobs((prev) => {
          const next = { ...prev };
          for (const j of res.jobs) next[j.id] = j;
          return next;
        });
        for (const j of res.jobs) {
          if (["SUCCEEDED", "FAILED", "CANCELLED"].includes(j.status) && !notified.current.has(j.id)) {
            notified.current.add(j.id);
            finished = true;
            const msg = (j.result?.message as string | undefined) ?? "";
            if (j.status === "SUCCEEDED") toast.success(`${j.typeLabel}が完了しました`, { description: msg });
            else if (j.status === "CANCELLED") toast.info(`${j.typeLabel}をスキップしました`, { description: j.error ?? undefined });
            else toast.error(`${j.typeLabel}に失敗しました`, { description: j.error ?? undefined });
          }
        }
        if (finished) router.refresh();
      } catch {
        // 次回のポーリングで再試行
      }
    }, 700);
    return () => clearTimeout(timer);
  }, [ids, jobs, router]);

  const list = ids.map((id) => jobs[id]).filter(Boolean);
  const running = ids.some((id) => !jobs[id] || ["QUEUED", "RUNNING"].includes(jobs[id].status));
  return { jobs: list, byId: jobs, track, running };
}
