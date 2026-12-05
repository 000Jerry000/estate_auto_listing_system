import { LayoutDashboard, Building2, DownloadCloud, Send, Workflow, FileText, ScrollText, AlertOctagon, Settings } from "lucide-react";

export const NAV_ITEMS = [
  { href: "/", label: "ダッシュボード", icon: LayoutDashboard },
  { href: "/properties", label: "物件一覧", icon: Building2 },
  { href: "/collection", label: "物件取得管理", icon: DownloadCloud },
  { href: "/listings", label: "投稿管理", icon: Send },
  { href: "/automation", label: "自動化設定", icon: Workflow },
  { href: "/templates", label: "投稿テンプレート", icon: FileText },
  { href: "/logs", label: "処理履歴・ログ", icon: ScrollText },
  { href: "/errors", label: "エラー管理", icon: AlertOctagon, badgeKey: "errors" as const },
  { href: "/settings", label: "システム設定", icon: Settings },
];
