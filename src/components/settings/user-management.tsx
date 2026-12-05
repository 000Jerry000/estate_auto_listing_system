"use client";
import { useState } from "react";
import { KeyRound, UserPlus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { useAction } from "@/hooks/use-action";
import { formatDateTime } from "@/lib/format";
import { USER_ROLE } from "@/lib/labels";

type Role = keyof typeof USER_ROLE;
interface UserRow {
  id: string;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
  lastLoginAt: string | null;
}

const ROLE_HINT: Record<Role, string> = {
  ADMIN: "すべての操作・設定変更・ユーザー管理",
  OPERATOR: "物件取得・投稿・停止などの運用操作",
  VIEWER: "閲覧のみ",
};

function validPassword(p: string) {
  return p.length >= 10 && /[a-zA-Z]/.test(p) && /\d/.test(p);
}

export function UserManagement({ users, currentUserId }: { users: UserRow[]; currentUserId: string }) {
  const { run, isPending } = useAction();
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", role: "OPERATOR" as Role, password: "" });
  const [pwTarget, setPwTarget] = useState<UserRow | null>(null);
  const [newPw, setNewPw] = useState("");
  const [error, setError] = useState<string | null>(null);

  const create = async () => {
    setError(null);
    if (!form.name.trim()) return setError("氏名を入力してください。");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) return setError("メールアドレスの形式が正しくありません。");
    if (!validPassword(form.password)) return setError("パスワードは英字と数字を含む10文字以上にしてください。");
    const res = await run("create", "/api/users", { body: form });
    if (res) {
      setCreateOpen(false);
      setForm({ name: "", email: "", role: "OPERATOR", password: "" });
    }
  };

  const changePw = async () => {
    setError(null);
    if (!pwTarget) return;
    if (!validPassword(newPw)) return setError("パスワードは英字と数字を含む10文字以上にしてください。");
    const res = await run("pw", `/api/users/${pwTarget.id}`, { method: "PATCH", body: { password: newPw } });
    if (res) {
      setPwTarget(null);
      setNewPw("");
    }
  };

  return (
    <Card id="users" className="scroll-mt-4">
      <CardHeader className="flex flex-row items-start justify-between gap-2">
        <div>
          <CardTitle>ユーザー管理</CardTitle>
          <CardDescription>管理画面にログインできるユーザーと権限を管理します。パスワードはハッシュ化して保存されます。</CardDescription>
        </div>
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <UserPlus />
          ユーザーを追加
        </Button>
      </CardHeader>
      <Table>
        <THead>
          <TR>
            <TH>氏名</TH>
            <TH>メールアドレス</TH>
            <TH>権限</TH>
            <TH>最終ログイン</TH>
            <TH>有効</TH>
            <TH />
          </TR>
        </THead>
        <TBody>
          {users.map((u) => {
            const self = u.id === currentUserId;
            return (
              <TR key={u.id}>
                <TD className="whitespace-nowrap">
                  {u.name}
                  {self && <Badge className="ml-1.5" tone="blue">自分</Badge>}
                </TD>
                <TD className="text-xs">{u.email}</TD>
                <TD>
                  <NativeSelect
                    value={u.role}
                    disabled={self}
                    className="h-8 w-28 text-xs"
                    aria-label={`${u.name}の権限`}
                    onChange={(e) => run(`role-${u.id}`, `/api/users/${u.id}`, { method: "PATCH", body: { role: e.target.value } })}
                  >
                    {Object.entries(USER_ROLE).map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </NativeSelect>
                </TD>
                <TD className="whitespace-nowrap tabular text-xs">{formatDateTime(u.lastLoginAt)}</TD>
                <TD>
                  <Switch checked={u.isActive} disabled={self} onCheckedChange={(v) => run(`active-${u.id}`, `/api/users/${u.id}`, { method: "PATCH", body: { isActive: v } })} aria-label={`${u.name}を有効化`} />
                </TD>
                <TD>
                  <Button size="sm" variant="ghost" onClick={() => { setPwTarget(u); setNewPw(""); setError(null); }}>
                    <KeyRound />
                    パスワード変更
                  </Button>
                </TD>
              </TR>
            );
          })}
        </TBody>
      </Table>

      <Dialog open={createOpen} onOpenChange={(o) => { setCreateOpen(o); setError(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>ユーザーを追加</DialogTitle>
            <DialogDescription>追加したユーザーには、設定したパスワードを安全な方法で伝えてください。</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <Field label="氏名">
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label="メールアドレス">
              <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="off" />
            </Field>
            <Field label="権限" hint={ROLE_HINT[form.role]}>
              <NativeSelect value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
                {Object.entries(USER_ROLE).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="初期パスワード" hint="英字と数字を含む10文字以上">
              <Input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" />
            </Field>
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              キャンセル
            </Button>
            <Button onClick={create} loading={isPending("create")}>
              追加する
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!pwTarget} onOpenChange={(o) => !o && setPwTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>パスワード変更</DialogTitle>
            <DialogDescription>{pwTarget?.name}（{pwTarget?.email}）</DialogDescription>
          </DialogHeader>
          <Field label="新しいパスワード" hint="英字と数字を含む10文字以上">
            <Input type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} autoComplete="new-password" />
          </Field>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPwTarget(null)}>
              キャンセル
            </Button>
            <Button onClick={changePw} loading={isPending("pw")}>
              変更する
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
