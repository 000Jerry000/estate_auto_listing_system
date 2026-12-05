"use client";
import { CheckCheck, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";

export function ErrorActions({ id, canRetry, resolved }: { id: string; canRetry: boolean; resolved: boolean }) {
  const { run, isPending, pending } = useAction();
  if (resolved) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {canRetry && (
        <Button size="sm" onClick={() => run("retry", `/api/errors/${id}/retry`)} loading={isPending("retry")} disabled={!!pending}>
          <RotateCw />
          再試行
        </Button>
      )}
      <Button size="sm" variant="outline" onClick={() => run("resolve", `/api/errors/${id}/resolve`)} loading={isPending("resolve")} disabled={!!pending}>
        <CheckCheck />
        解決済みにする
      </Button>
    </div>
  );
}
