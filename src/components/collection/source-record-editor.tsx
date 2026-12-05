"use client";
import { useState } from "react";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DemoNotice } from "@/components/ui/misc";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { useAction } from "@/hooks/use-action";
import { DEMO_SOURCE_STATUS } from "@/lib/labels";

export interface EditableRecord {
  id: string;
  sourceLabel: string;
  externalId: string;
  name: string;
  rent: number;
  managementFee: number;
  status: keyof typeof DEMO_SOURCE_STATUS;
}

export function SourceRecordEditor({ record, defaultOpen = false }: { record: EditableRecord; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const [rent, setRent] = useState(String(record.rent));
  const [fee, setFee] = useState(String(record.managementFee));
  const [status, setStatus] = useState(record.status);
  const [error, setError] = useState<string | null>(null);
  const { run, isPending } = useAction();

  const submit = async () => {
    setError(null);
    const body: Record<string, unknown> = {};
    const r = Number(rent);
    const m = Number(fee);
    if (!Number.isInteger(r) || r < 1000) return setError("賃料は1,000円以上の整数で入力してください。");
    if (!Number.isInteger(m) || m < 0) return setError("管理費は0円以上の整数で入力してください。");
    if (r !== record.rent) body.rent = r;
    if (m !== record.managementFee) body.managementFee = m;
    if (status !== record.status) body.status = status;
    if (!Object.keys(body).length) return setError("変更内容がありません。");
    const res = await run("save", `/api/demo/source-records/${record.id}`, { method: "PATCH", body });
    if (res) setOpen(false);
  };

  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <Pencil />
        変更
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>取得元データの変更（デモ）</DialogTitle>
            <DialogDescription>
              {record.sourceLabel}・{record.externalId}・{record.name}
            </DialogDescription>
          </DialogHeader>
          <DemoNotice>模擬{record.sourceLabel}上のデータを変更します。変更は次回の物件取得（賃料・管理費）や募集状況の監視（掲載状態）で検知されます。</DemoNotice>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="賃料（円）">
              <Input type="number" min={1000} step={1000} value={rent} onChange={(e) => setRent(e.target.value)} />
            </Field>
            <Field label="管理費（円）">
              <Input type="number" min={0} step={500} value={fee} onChange={(e) => setFee(e.target.value)} />
            </Field>
            <Field label="取得元での掲載状態" className="sm:col-span-2">
              <NativeSelect value={status} onChange={(e) => setStatus(e.target.value as EditableRecord["status"])}>
                {Object.entries(DEMO_SOURCE_STATUS).map(([v, s]) => (
                  <option key={v} value={v}>
                    {s.label}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              キャンセル
            </Button>
            <Button onClick={submit} loading={isPending("save")}>
              変更を保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
