import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function StatCard({ label, value, icon: Icon, href, hint, emphasis }: { label: string; value: number; icon: LucideIcon; href?: string; hint?: string; emphasis?: "warning" | "danger" }) {
  const body = (
    <div className={cn("group h-full rounded-xl border bg-surface p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-colors", href && "hover:border-primary/40")}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        <span
          className={cn(
            "flex size-7 items-center justify-center rounded-lg",
            emphasis === "danger" && value > 0 ? "bg-red-50 text-red-600" : emphasis === "warning" && value > 0 ? "bg-amber-50 text-amber-600" : "bg-primary-soft text-primary",
          )}
        >
          <Icon className="size-4" />
        </span>
      </div>
      <div className="mt-2 flex items-baseline gap-1">
        <span className="text-2xl font-bold tabular">{value.toLocaleString("ja-JP")}</span>
        <span className="text-xs text-muted-foreground">件</span>
      </div>
      {hint && <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}
