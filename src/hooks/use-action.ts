"use client";
import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { apiFetch } from "@/lib/client-api";

/**
 * API を呼び出し、成功時はトースト表示と画面の再読込、失敗時はエラートーストを表示します。
 * 成功メッセージは API の応答（message）を優先します。
 */
export function useAction() {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);

  const run = useCallback(
    async <T extends { message?: string; ok?: boolean }>(key: string, url: string, init: { method?: string; body?: unknown } = {}, opts: { success?: string; refresh?: boolean; silent?: boolean } = {}) => {
      setPending(key);
      try {
        const res = await apiFetch<T>(url, { method: init.method ?? "POST", body: init.body ?? {} });
        if (res && res.ok === false) {
          toast.error(res.message ?? "処理に失敗しました。");
        } else if (!opts.silent) {
          toast.success(res?.message ?? opts.success ?? "処理が完了しました。");
        }
        if (opts.refresh !== false) router.refresh();
        return res;
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "処理に失敗しました。");
        return null;
      } finally {
        setPending(null);
      }
    },
    [router],
  );

  return { run, pending, isPending: (key: string) => pending === key };
}
