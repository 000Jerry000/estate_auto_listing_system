"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Save, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/misc";
import { JimotyPreview } from "@/components/listings/jimoty-preview";
import { apiFetch } from "@/lib/client-api";
import { SECTION_KEYS, SECTION_LABELS, TEMPLATE_VARIABLES, type SectionKey } from "@/server/templates/render";

export interface TemplateForm {
  name: string;
  description: string;
  titleTemplate: string;
  descriptionTemplate: string;
  sectionOrder: SectionKey[];
  contactInfo: string;
  callToAction: string;
}

interface PreviewResult {
  title: string;
  description: string;
  unknownVariables: string[];
  property: { id: string; displayId: number; name: string; rent: number };
}

export function TemplateEditor({ id, initial, properties, canEdit }: { id: string | null; initial: TemplateForm; properties: { id: string; label: string; imageUrls: string[]; locationText: string }[]; canEdit: boolean }) {
  const router = useRouter();
  const [form, setForm] = useState<TemplateForm>(initial);
  const [propertyId, setPropertyId] = useState(properties[0]?.id ?? "");
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const focused = useRef<{ field: "titleTemplate" | "descriptionTemplate"; el: HTMLInputElement | HTMLTextAreaElement } | null>(null);

  const set = <K extends keyof TemplateForm>(k: K, v: TemplateForm[K]) => setForm((f) => ({ ...f, [k]: v }));

  // プレビュー（入力が止まってから取得）
  useEffect(() => {
    const t = setTimeout(async () => {
      try {
        const res = await apiFetch<PreviewResult>("/api/templates/preview", {
          body: { titleTemplate: form.titleTemplate || " ", descriptionTemplate: form.descriptionTemplate || " ", sectionOrder: form.sectionOrder, contactInfo: form.contactInfo, callToAction: form.callToAction, propertyId: propertyId || null },
        });
        setPreview(res);
        setPreviewError(null);
      } catch (err) {
        setPreviewError(err instanceof Error ? err.message : "プレビューを生成できませんでした。");
      }
    }, 400);
    return () => clearTimeout(t);
  }, [form.titleTemplate, form.descriptionTemplate, form.sectionOrder, form.contactInfo, form.callToAction, propertyId]);

  const insertVariable = (key: string) => {
    const target = focused.current ?? null;
    const token = `{{${key}}}`;
    if (!target) {
      set("descriptionTemplate", `${form.descriptionTemplate}${token}`);
      return;
    }
    const { field, el } = target;
    const start = el.selectionStart ?? form[field].length;
    const end = el.selectionEnd ?? start;
    const next = form[field].slice(0, start) + token + form[field].slice(end);
    set(field, next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const moveSection = (key: SectionKey, dir: -1 | 1) => {
    const list = [...form.sectionOrder];
    const i = list.indexOf(key);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    set("sectionOrder", list);
  };
  const toggleSection = (key: SectionKey, on: boolean) => set("sectionOrder", on ? [...form.sectionOrder, key] : form.sectionOrder.filter((k) => k !== key));
  const orderedSections: SectionKey[] = [...form.sectionOrder, ...SECTION_KEYS.filter((k) => !form.sectionOrder.includes(k))];

  const save = async () => {
    const e: Record<string, string> = {};
    if (!form.name.trim()) e.name = "テンプレート名を入力してください";
    if (!form.titleTemplate.trim()) e.titleTemplate = "タイトルのテンプレートを入力してください";
    if (!form.descriptionTemplate.trim()) e.descriptionTemplate = "説明文のテンプレートを入力してください";
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ template: { id: string }; message: string }>(id ? `/api/templates/${id}` : "/api/templates", { method: id ? "PATCH" : "POST", body: form });
      toast.success(res.message);
      if (!id) router.push(`/templates/${res.template.id}`);
      else router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存できませんでした。");
    } finally {
      setSaving(false);
    }
  };

  const selectedProperty = properties.find((p) => p.id === propertyId);
  const titleLength = preview ? [...preview.title].length : 0;

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>基本情報</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            <Field label="テンプレート名" error={errors.name}>
              <Input value={form.name} onChange={(e) => set("name", e.target.value)} disabled={!canEdit} maxLength={50} />
            </Field>
            <Field label="説明（任意）">
              <Input value={form.description} onChange={(e) => set("description", e.target.value)} disabled={!canEdit} maxLength={200} />
            </Field>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>タイトル・説明文</CardTitle>
            <CardDescription>{"{{変数名}} で物件情報を差し込みます。{{#if 変数名}}…{{/if}} で値がある場合のみ表示できます。"}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Field label="タイトル" error={errors.titleTemplate}>
              <Input value={form.titleTemplate} onChange={(e) => set("titleTemplate", e.target.value)} onFocus={(e) => (focused.current = { field: "titleTemplate", el: e.currentTarget })} disabled={!canEdit} className="font-mono text-xs" />
            </Field>
            <Field label="説明文" error={errors.descriptionTemplate}>
              <Textarea rows={10} value={form.descriptionTemplate} onChange={(e) => set("descriptionTemplate", e.target.value)} onFocus={(e) => (focused.current = { field: "descriptionTemplate", el: e.currentTarget })} disabled={!canEdit} className="font-mono text-xs" />
            </Field>
            {canEdit && (
              <div>
                <div className="mb-1 text-xs text-muted-foreground">変数を挿入（カーソル位置に挿入されます）</div>
                <div className="flex flex-wrap gap-1">
                  {TEMPLATE_VARIABLES.map((v) => (
                    <button key={v.key} type="button" onClick={() => insertVariable(v.key)} title={v.label} className="cursor-pointer rounded border bg-muted/50 px-1.5 py-0.5 text-[11px] hover:border-primary hover:text-primary">
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>物件情報ブロックの表示順</CardTitle>
            <CardDescription>{"{{property_details}} に出力される項目と順番です。"}</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y rounded-lg border">
              {orderedSections.map((key) => {
                const on = form.sectionOrder.includes(key);
                const idx = form.sectionOrder.indexOf(key);
                return (
                  <li key={key} className="flex items-center gap-3 px-3 py-2">
                    <Checkbox checked={on} onCheckedChange={(v) => toggleSection(key, v === true)} disabled={!canEdit} aria-label={SECTION_LABELS[key]} />
                    <span className={on ? "flex-1 text-sm" : "flex-1 text-sm text-muted-foreground line-through"}>{SECTION_LABELS[key]}</span>
                    {on && canEdit && (
                      <span className="flex gap-1">
                        <Button size="sm" variant="ghost" onClick={() => moveSection(key, -1)} disabled={idx === 0} aria-label="上へ">
                          <ArrowUp />
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => moveSection(key, 1)} disabled={idx === form.sectionOrder.length - 1} aria-label="下へ">
                          <ArrowDown />
                        </Button>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>問い合わせ先・行動喚起</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            <Field label="問い合わせ先（{{contact}}）">
              <Textarea rows={4} value={form.contactInfo} onChange={(e) => set("contactInfo", e.target.value)} disabled={!canEdit} />
            </Field>
            <Field label="行動喚起文（{{cta}}）">
              <Textarea rows={2} value={form.callToAction} onChange={(e) => set("callToAction", e.target.value)} disabled={!canEdit} />
            </Field>
          </CardContent>
        </Card>
        {canEdit && (
          <div className="flex justify-end">
            <Button onClick={save} loading={saving}>
              <Save />
              {id ? "テンプレートを保存" : "テンプレートを作成"}
            </Button>
          </div>
        )}
      </div>

      <div className="space-y-2 xl:sticky xl:top-4 xl:self-start">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium">プレビュー</span>
          <NativeSelect value={propertyId} onChange={(e) => setPropertyId(e.target.value)} className="h-8 flex-1 text-xs">
            {properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </NativeSelect>
        </div>
        <p className="text-xs text-muted-foreground">プレビューでは「生成タイトル」「生成紹介文」に決定的なテンプレート生成の結果を使用します（AIは呼び出しません）。</p>
        {preview?.unknownVariables.length ? (
          <p className="flex items-center gap-1.5 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
            <TriangleAlert className="size-3.5" />
            不明な変数があります：{preview.unknownVariables.map((v) => `{{${v}}}`).join("、")}（空欄として出力されます）
          </p>
        ) : null}
        {preview && titleLength > 60 && <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">タイトルが{titleLength}文字です。ジモティーの上限（60文字）を超えるため投稿できません。</p>}
        {previewError && <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{previewError}</p>}
        {preview ? (
          <JimotyPreview data={{ title: preview.title, description: preview.description, imageUrls: selectedProperty?.imageUrls ?? [], locationText: selectedProperty?.locationText ?? null, rent: preview.property.rent }} />
        ) : (
          <Skeleton className="h-96 w-full" />
        )}
      </div>
    </div>
  );
}
