"use client";
import { useActionState } from "react";
import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { loginAction } from "./actions";

export function LoginForm({ callbackUrl }: { callbackUrl: string }) {
  const [state, action, pending] = useActionState(loginAction, {});
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="callbackUrl" value={callbackUrl} />
      <Field label="メールアドレス">
        <Input name="email" type="email" autoComplete="username" required placeholder="admin@tadaheya.jp" />
      </Field>
      <Field label="パスワード">
        <Input name="password" type="password" autoComplete="current-password" required />
      </Field>
      {state?.error && (
        <p className="flex items-center gap-1.5 rounded-md bg-red-50 px-3 py-2 text-xs text-red-700" role="alert">
          <AlertCircle className="size-4" />
          {state.error}
        </p>
      )}
      <Button type="submit" className="w-full" loading={pending}>
        ログイン
      </Button>
    </form>
  );
}
