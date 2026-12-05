"use client";
import { GitMerge, Split } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/dialog";
import { useAction } from "@/hooks/use-action";

export function DuplicateActions({ candidateId, a, b }: { candidateId: string; a: { id: string; label: string }; b: { id: string; label: string } }) {
  const { run, isPending, pending } = useAction();
  const confirm = useConfirm();
  const merge = async (primary: { id: string; label: string }, secondary: { id: string; label: string }) => {
    const ok = await confirm({
      title: `${secondary.label} を ${primary.label} に統合しますか？`,
      description: (
        <>
          <p>{secondary.label} は投稿対象外になります。</p>
          <p className="mt-1">{secondary.label} が掲載中の場合は、掲載停止タスク（停止待ち）が作成されます。</p>
        </>
      ),
      confirmLabel: "統合する",
    });
    if (ok) await run(`merge-${primary.id}`, `/api/duplicates/${candidateId}/resolve`, { body: { decision: "merge", primaryId: primary.id } });
  };
  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" onClick={() => merge(a, b)} loading={isPending(`merge-${a.id}`)} disabled={!!pending}>
        <GitMerge />
        {a.label} を残して統合
      </Button>
      <Button size="sm" variant="outline" onClick={() => merge(b, a)} loading={isPending(`merge-${b.id}`)} disabled={!!pending}>
        <GitMerge />
        {b.label} を残して統合
      </Button>
      <Button size="sm" variant="ghost" onClick={() => run("not", `/api/duplicates/${candidateId}/resolve`, { body: { decision: "not_duplicate" } })} loading={isPending("not")} disabled={!!pending}>
        <Split />
        別物件として登録
      </Button>
    </div>
  );
}
