"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building } from "lucide-react";
import { cn } from "@/lib/utils";
import { NAV_ITEMS } from "./nav";

export function SidebarNav({ badges, onNavigate }: { badges: { errors: number }; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="flex flex-col gap-0.5 px-3">
      {NAV_ITEMS.map((item) => {
        const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        const Icon = item.icon;
        const badge = item.badgeKey ? badges[item.badgeKey] : 0;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              "group flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors",
              active ? "bg-primary-soft font-semibold text-primary" : "text-slate-600 hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon className={cn("size-[18px]", active ? "text-primary" : "text-slate-400 group-hover:text-slate-600")} />
            <span className="flex-1">{item.label}</span>
            {badge > 0 && <span className="rounded-full bg-red-500 px-1.5 text-[11px] font-semibold text-white tabular">{badge > 99 ? "99+" : badge}</span>}
          </Link>
        );
      })}
    </nav>
  );
}

export function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2.5 px-5">
      <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-white shadow-sm">
        <Building className="size-[18px]" />
      </span>
      <span className="leading-tight">
        <span className="block text-[15px] font-bold tracking-tight">タダヘヤ</span>
        <span className="block text-[10px] text-muted-foreground">物件自動掲載管理</span>
      </span>
    </Link>
  );
}
