"use client";
import { useState } from "react";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/checkbox";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { useAction } from "@/hooks/use-action";

export type SettingField =
  | { key: string; type: "number"; label: string; hint?: string; min: number; max: number; unit?: string }
  | { key: string; type: "switch"; label: string; hint?: string }
  | { key: string; type: "select"; label: string; hint?: string; options: { value: string; label: string; disabled?: boolean }[] };

export function SettingsForm({ settingKey, title, description, fields, initial, anchor }: { settingKey: string; title: string; description: string; fields: SettingField[]; initial: Record<string, unknown>; anchor?: string }) {
  const [values, setValues] = useState<Record<string, unknown>>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { run, isPending } = useAction();
  const dirty = fields.some((f) => String(values[f.key]) !== String(initial[f.key]));

  const save = async () => {
    const e: Record<string, string> = {};
    const body: Record<string, unknown> = {};
    for (const f of fields) {
      const v = values[f.key];
      if (f.type === "number") {
        const n = Number(v);
        if (!Number.isInteger(n) || n < f.min || n > f.max) e[f.key] = `${f.min}〜${f.max}の整数で入力してください`;
        body[f.key] = n;
      } else body[f.key] = v;
    }
    setErrors(e);
    if (Object.keys(e).length) return;
    await run("save", `/api/settings/${settingKey}`, { method: "PATCH", body });
  };

  return (
    <Card id={anchor} className="scroll-mt-4">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {fields.map((f) =>
          f.type === "switch" ? (
            <label key={f.key} className="flex items-start justify-between gap-4 rounded-lg border px-3 py-2.5">
              <span>
                <span className="block text-sm font-medium">{f.label}</span>
                {f.hint && <span className="block text-xs text-muted-foreground">{f.hint}</span>}
              </span>
              <Switch checked={values[f.key] === true} onCheckedChange={(v) => setValues({ ...values, [f.key]: v })} aria-label={f.label} />
            </label>
          ) : f.type === "number" ? (
            <Field key={f.key} label={`${f.label}${f.unit ? `（${f.unit}）` : ""}`} hint={f.hint} error={errors[f.key]}>
              <Input type="number" min={f.min} max={f.max} value={String(values[f.key] ?? "")} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} className="w-40" />
            </Field>
          ) : (
            <Field key={f.key} label={f.label} hint={f.hint} error={errors[f.key]}>
              <NativeSelect value={String(values[f.key])} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} className="w-64">
                {f.options.map((o) => (
                  <option key={o.value} value={o.value} disabled={o.disabled}>
                    {o.label}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          ),
        )}
        <div className="flex justify-end">
          <Button size="sm" onClick={save} disabled={!dirty} loading={isPending("save")}>
            <Save />
            保存する
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
