"use client";
import Link from "next/link";
import { useState } from "react";
import { FlaskConical, Pencil, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, NativeSelect, Textarea } from "@/components/ui/input";
import { useAction } from "@/hooks/use-action";
import { FLOOR_PLANS } from "@/lib/labels";

interface EditableProperty {
  id: string;
  name: string;
  rent: number;
  managementFee: number;
  deposit: number;
  keyMoney: number;
  floorPlan: string;
  area: number;
  availableNote: string | null;
  nearestStation: string | null;
  walkingMinutes: number | null;
  equipment: string[];
  description: string | null;
}

export function GenerateContentButton({ propertyId, templates, hasListing, disabled }: { propertyId: string; templates: { id: string; name: string; isDefault: boolean }[]; hasListing: boolean; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [templateId, setTemplateId] = useState(templates.find((t) => t.isDefault)?.id ?? "");
  const { run, isPending } = useAction();
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)} disabled={disabled}>
        <Sparkles />
        {hasListing ? "掲載文を再生成" : "掲載文を生成"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>掲載タイトル・説明文の生成</DialogTitle>
            <DialogDescription>検証済みの物件情報のみを使って、ジモティー向けの日本語タイトルと説明文を生成します。生成後に内容を編集できます。</DialogDescription>
          </DialogHeader>
          <Field label="投稿テンプレート">
            <NativeSelect value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                  {t.isDefault ? "（既定）" : ""}
                </option>
              ))}
            </NativeSelect>
          </Field>
          {hasListing && <p className="text-xs text-amber-700">現在の掲載文は上書きされます。投稿済みの場合は「更新待ち」になります。</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              キャンセル
            </Button>
            <Button
              loading={isPending("generate")}
              onClick={async () => {
                const res = await run("generate", `/api/properties/${propertyId}/generate`, { body: { templateId } });
                if (res) setOpen(false);
              }}
            >
              <Sparkles />
              生成する
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function EditPropertyButton({ property }: { property: EditableProperty }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(() => ({
    ...property,
    availableNote: property.availableNote ?? "",
    nearestStation: property.nearestStation ?? "",
    walkingMinutes: property.walkingMinutes?.toString() ?? "",
    equipment: property.equipment.join("、"),
    description: property.description ?? "",
  }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { run, isPending } = useAction();
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async () => {
    setErrors({});
    const body = {
      name: form.name,
      rent: Number(form.rent),
      managementFee: Number(form.managementFee),
      deposit: Number(form.deposit),
      keyMoney: Number(form.keyMoney),
      floorPlan: form.floorPlan,
      area: Number(form.area),
      availableNote: form.availableNote || null,
      nearestStation: form.nearestStation || null,
      walkingMinutes: form.walkingMinutes === "" ? null : Number(form.walkingMinutes),
      equipment: form.equipment.split(/[、,\n]/).map((s) => s.trim()).filter(Boolean),
      description: form.description || null,
    };
    if (!body.name.trim()) return setErrors({ name: "物件名を入力してください" });
    if (!(body.rent > 0)) return setErrors({ rent: "賃料を入力してください" });
    const res = await run("edit", `/api/properties/${property.id}`, { method: "PATCH", body });
    if (res) setOpen(false);
  };

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Pencil />
        編集
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent wide>
          <DialogHeader>
            <DialogTitle>物件情報の編集</DialogTitle>
            <DialogDescription>変更内容は変更履歴に記録されます。取得元で情報が更新された場合、次回の同期で取得元の内容が反映されます。</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="物件名" error={errors.name} className="sm:col-span-2">
              <Input value={form.name} onChange={(e) => set("name", e.target.value)} />
            </Field>
            <Field label="賃料（円）" error={errors.rent}>
              <Input type="number" value={form.rent} onChange={(e) => set("rent", e.target.value)} />
            </Field>
            <Field label="管理費（円）">
              <Input type="number" value={form.managementFee} onChange={(e) => set("managementFee", e.target.value)} />
            </Field>
            <Field label="敷金（円）">
              <Input type="number" value={form.deposit} onChange={(e) => set("deposit", e.target.value)} />
            </Field>
            <Field label="礼金（円）">
              <Input type="number" value={form.keyMoney} onChange={(e) => set("keyMoney", e.target.value)} />
            </Field>
            <Field label="間取り">
              <NativeSelect value={form.floorPlan} onChange={(e) => set("floorPlan", e.target.value)}>
                {[...new Set([form.floorPlan, ...FLOOR_PLANS])].map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="専有面積（㎡）">
              <Input type="number" step="0.01" value={form.area} onChange={(e) => set("area", e.target.value)} />
            </Field>
            <Field label="最寄駅">
              <Input value={form.nearestStation} onChange={(e) => set("nearestStation", e.target.value)} />
            </Field>
            <Field label="駅徒歩（分）">
              <Input type="number" value={form.walkingMinutes} onChange={(e) => set("walkingMinutes", e.target.value)} />
            </Field>
            <Field label="入居時期" className="sm:col-span-2">
              <Input value={form.availableNote} onChange={(e) => set("availableNote", e.target.value)} placeholder="即入居可 など" />
            </Field>
            <Field label="設備（「、」区切り）" className="sm:col-span-2" hint="表記ゆれは保存時に自動で統一されます（例: BT別 → バス・トイレ別）">
              <Textarea rows={2} value={form.equipment} onChange={(e) => set("equipment", e.target.value)} />
            </Field>
            <Field label="物件説明" className="sm:col-span-2">
              <Textarea rows={3} value={form.description} onChange={(e) => set("description", e.target.value)} />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              キャンセル
            </Button>
            <Button onClick={submit} loading={isPending("edit")}>
              保存する
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function SourceSimulatorLink({ recordId }: { recordId: string }) {
  return (
    <Button asChild variant="ghost" size="sm">
      <Link href={`/collection/simulator?record=${recordId}`}>
        <FlaskConical />
        取得元データを変更（デモ）
      </Link>
    </Button>
  );
}
