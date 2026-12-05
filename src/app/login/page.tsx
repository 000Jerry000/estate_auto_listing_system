import { Building } from "lucide-react";
import { LoginForm } from "./login-form";

export const metadata = { title: "ログイン" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ callbackUrl?: string; reason?: string }> }) {
  const { callbackUrl, reason } = await searchParams;
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-blue-50 via-background to-slate-100 px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="mb-3 flex size-12 items-center justify-center rounded-xl bg-primary text-white shadow-md">
            <Building className="size-6" />
          </span>
          <h1 className="text-xl font-bold">タダヘヤ 物件自動掲載管理</h1>
          <p className="mt-1 text-sm text-muted-foreground">管理者アカウントでログインしてください</p>
        </div>
        {reason === "inactive" && (
          <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">このアカウントは無効化されているか、存在しません。管理者にお問い合わせください。</p>
        )}
        <div className="rounded-xl border bg-surface p-6 shadow-sm">
          <LoginForm callbackUrl={callbackUrl ?? "/"} />
        </div>
        {(process.env.INTEGRATION_MODE ?? "demo") === "demo" && (
          <p className="mt-4 text-center text-xs text-muted-foreground">
            デモ環境の初期アカウントは README をご確認ください。
          </p>
        )}
      </div>
    </div>
  );
}
