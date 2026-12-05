import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function Pagination({ page, pages, total, pageSize, basePath, params }: { page: number; pages: number; total: number; pageSize: number; basePath: string; params: Record<string, string | undefined> }) {
  const href = (p: number) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v && k !== "page") sp.set(k, v);
    if (p > 1) sp.set("page", String(p));
    const qs = sp.toString();
    return `${basePath}${qs ? `?${qs}` : ""}`;
  };
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const nums: number[] = [];
  for (let p = Math.max(1, page - 2); p <= Math.min(pages, page + 2); p++) nums.push(p);
  const btn = "flex h-8 min-w-8 items-center justify-center rounded-md border px-2 text-xs tabular";
  return (
    <div className="flex flex-col items-center justify-between gap-2 border-t px-4 py-3 text-xs text-muted-foreground sm:flex-row">
      <span className="tabular">
        全{total.toLocaleString("ja-JP")}件中 {from.toLocaleString("ja-JP")}〜{to.toLocaleString("ja-JP")}件を表示
      </span>
      <div className="flex items-center gap-1">
        {page > 1 ? (
          <Link href={href(page - 1)} className={cn(btn, "bg-surface hover:bg-muted")} aria-label="前のページ">
            <ChevronLeft className="size-4" />
          </Link>
        ) : (
          <span className={cn(btn, "opacity-40")}>
            <ChevronLeft className="size-4" />
          </span>
        )}
        {nums.map((p) => (
          <Link key={p} href={href(p)} className={cn(btn, p === page ? "border-primary bg-primary text-white" : "bg-surface text-foreground hover:bg-muted")}>
            {p}
          </Link>
        ))}
        {page < pages ? (
          <Link href={href(page + 1)} className={cn(btn, "bg-surface hover:bg-muted")} aria-label="次のページ">
            <ChevronRight className="size-4" />
          </Link>
        ) : (
          <span className={cn(btn, "opacity-40")}>
            <ChevronRight className="size-4" />
          </span>
        )}
      </div>
    </div>
  );
}
