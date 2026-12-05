"use client";
import { useState } from "react";
import { Menu, X, LogOut, UserCircle2 } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Brand, SidebarNav } from "./sidebar";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown";
import { Badge } from "@/components/ui/badge";

interface ShellProps {
  user: { name: string; email: string; roleLabel: string };
  badges: { errors: number };
  integrationMode: string;
  queueMode: string;
  signOutAction: () => Promise<void>;
  children: React.ReactNode;
}

export function AppShell({ user, badges, integrationMode, queueMode, signOutAction, children }: ShellProps) {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r bg-surface py-4 lg:flex">
        <Brand />
        <div className="mt-6 flex-1 overflow-y-auto">
          <SidebarNav badges={badges} />
        </div>
        <div className="mx-3 mt-3 rounded-lg bg-muted px-3 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
          <div className="flex items-center justify-between">
            <span>連携モード</span>
            <Badge tone={integrationMode === "demo" ? "amber" : "green"}>{integrationMode === "demo" ? "デモ（模擬連携）" : "本番"}</Badge>
          </div>
          <div className="mt-1.5 flex items-center justify-between">
            <span>ジョブ実行</span>
            <span className="font-medium text-foreground/70">{queueMode === "bullmq" ? "BullMQ / Redis" : queueMode === "serverless" ? "サーバーレス実行" : "アプリ内実行"}</span>
          </div>
        </div>
      </aside>

      <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden" />
          <DialogPrimitive.Content className="fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-surface py-4 shadow-xl lg:hidden">
            <DialogPrimitive.Title className="sr-only">メニュー</DialogPrimitive.Title>
            <div className="flex items-center justify-between pr-3">
              <Brand />
              <DialogPrimitive.Close className="rounded p-1 hover:bg-muted" aria-label="閉じる">
                <X className="size-5" />
              </DialogPrimitive.Close>
            </div>
            <div className="mt-6">
              <SidebarNav badges={badges} onNavigate={() => setOpen(false)} />
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-surface/90 px-4 backdrop-blur sm:px-6">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setOpen(true)} aria-label="メニューを開く">
            <Menu className="size-5" />
          </Button>
          <div className="flex-1" />
          {integrationMode === "demo" && (
            <Badge tone="amber" className="hidden sm:inline-flex">
              デモ環境：外部サービスへの実際の取得・投稿は行われません
            </Badge>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted cursor-pointer">
                <UserCircle2 className="size-6 text-slate-400" />
                <span className="hidden text-left leading-tight sm:block">
                  <span className="block font-medium">{user.name}</span>
                  <span className="block text-[11px] text-muted-foreground">{user.roleLabel}</span>
                </span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuLabel>{user.email}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => void signOutAction()}>
                <LogOut />
                ログアウト
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>
        <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6">{children}</main>
      </div>
    </div>
  );
}
