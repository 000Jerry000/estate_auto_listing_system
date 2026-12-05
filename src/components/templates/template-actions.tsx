"use client";
import Link from "next/link";
import { Copy, MoreHorizontal, Pencil, Star, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown";
import { useAction } from "@/hooks/use-action";

export function TemplateActions({ id, name, isDefault, canEdit }: { id: string; name: string; isDefault: boolean; canEdit: boolean }) {
  const { run } = useAction();
  const confirm = useConfirm();
  return (
    <div className="flex items-center gap-1">
      <Button asChild size="sm" variant="outline">
        <Link href={`/templates/${id}`}>
          <Pencil />
          {canEdit ? "編集" : "表示"}
        </Link>
      </Button>
      {canEdit && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" variant="ghost" aria-label="その他の操作">
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => run("dup", `/api/templates/${id}/duplicate`)}>
              <Copy />
              複製
            </DropdownMenuItem>
            {!isDefault && (
              <DropdownMenuItem onSelect={() => run("default", `/api/templates/${id}/default`)}>
                <Star />
                既定に設定
              </DropdownMenuItem>
            )}
            {!isDefault && (
              <DropdownMenuItem
                destructive
                onSelect={async () => {
                  if (await confirm({ title: `テンプレート「${name}」を削除しますか？`, description: "このテンプレートを使用している掲載は、次回の生成時に既定のテンプレートを使用します。", confirmLabel: "削除する", destructive: true })) {
                    await run("delete", `/api/templates/${id}`, { method: "DELETE" });
                  }
                }}
              >
                <Trash2 />
                削除
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
