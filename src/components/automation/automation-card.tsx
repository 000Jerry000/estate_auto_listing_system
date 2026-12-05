"use client";
import { useState } from "react";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/checkbox";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { RunJobButton } from "@/components/jobs/run-job-button";
import { useAction } from "@/hooks/use-action";
import { formatDateTime, formatInterval } from "@/lib/format";
import { JOB_STATUS } from "@/lib/labels";

export interface AutomationView {
  jobType: string;
  name: string;
  description: string | null;
  enabled: boolean;
  triggerMode: "INTERVAL" | "AFTER_COLLECTION";
  intervalMinutes: number;
  batchSize: number;
  maxRetries: number;
  retryDelaySeconds: number;
  lastRunAt: string | null;
  nextRunAt: string | null;
  lastStatus: keyof typeof JOB_STATUS | null;
  lastMessage: string | null;
  running: boolean;
}

const INTERVALS = [15, 30, 60, 120, 180, 360, 720, 1440];

export function AutomationCard({ s, isAdmin, canOperate }: { s: AutomationView; isAdmin: boolean; canOperate: boolean }) {
  const [form, setForm] = useState({ triggerMode: s.triggerMode, intervalMinutes: s.intervalMinutes, batchSize: String(s.batchSize), maxRetries: String(s.maxRetries), retryDelaySeconds: String(s.retryDelaySeconds) });
  const [error, setError] = useState<string | null>(null);
  const { run, isPending } = useAction();
  const supportsAfterCollection = s.jobType === "DETECT_CHANGES";
  const dirty =
    form.triggerMode !== s.triggerMode || form.intervalMinutes !== s.intervalMinutes || Number(form.batchSize) !== s.batchSize || Number(form.maxRetries) !== s.maxRetries || Number(form.retryDelaySeconds) !== s.retryDelaySeconds;

  const save = async () => {
    setError(null);
    const batchSize = Number(form.batchSize);
    const maxRetries = Number(form.maxRetries);
    const retryDelaySeconds = Number(form.retryDelaySeconds);
    if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 500) return setError("処理件数は1〜500で入力してください。");
    if (!Number.isInteger(maxRetries) || maxRetries < 0 || maxRetries > 10) return setError("再試行回数は0〜10で入力してください。");
    if (!Number.isInteger(retryDelaySeconds) || retryDelaySeconds < 5 || retryDelaySeconds > 3600) return setError("再試行の間隔は5〜3600秒で入力してください。");
    await run("save", `/api/automation/${s.jobType}`, { method: "PATCH", body: { triggerMode: form.triggerMode, intervalMinutes: form.intervalMinutes, batchSize, maxRetries, retryDelaySeconds } });
  };

  const schedule = s.triggerMode === "AFTER_COLLECTION" ? "物件収集の後に実行" : formatInterval(s.intervalMinutes);

  return (
    <Card className="flex flex-col p-4">
      <div className="flex items-start gap-3">
        <div className="flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold">{s.name}</h3>
            {s.running ? <StatusBadge status={JOB_STATUS.RUNNING} /> : s.lastStatus ? <StatusBadge status={JOB_STATUS[s.lastStatus]} /> : null}
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">{s.description}</p>
        </div>
        <label className="flex items-center gap-2 text-xs">
          <span className={s.enabled ? "font-medium text-primary" : "text-muted-foreground"}>{s.enabled ? "自動実行 ON" : "自動実行 OFF"}</span>
          <Switch
            checked={s.enabled}
            disabled={!isAdmin || isPending("toggle")}
            onCheckedChange={(v) => run("toggle", `/api/automation/${s.jobType}`, { method: "PATCH", body: { enabled: v } })}
            aria-label={`${s.name}の自動実行`}
          />
        </label>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 rounded-lg bg-muted/50 p-2.5 text-xs">
        <dt className="text-muted-foreground">実行タイミング</dt>
        <dd>{s.enabled ? schedule : "自動実行しない（手動のみ）"}</dd>
        <dt className="text-muted-foreground">前回実行</dt>
        <dd className="tabular">{formatDateTime(s.lastRunAt)}</dd>
        <dt className="text-muted-foreground">次回実行予定</dt>
        <dd className="tabular">{s.enabled && s.triggerMode === "INTERVAL" ? formatDateTime(s.nextRunAt) : "-"}</dd>
        {s.lastMessage && (
          <>
            <dt className="text-muted-foreground">前回の結果</dt>
            <dd className="line-clamp-2">{s.lastMessage}</dd>
          </>
        )}
      </dl>

      {isAdmin && (
        <details className="mt-3">
          <summary className="cursor-pointer text-xs text-primary">スケジュール・再試行の設定</summary>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {supportsAfterCollection && (
              <Field label="実行タイミング" className="col-span-2">
                <NativeSelect value={form.triggerMode} onChange={(e) => setForm({ ...form, triggerMode: e.target.value as AutomationView["triggerMode"] })}>
                  <option value="AFTER_COLLECTION">物件収集の後に実行</option>
                  <option value="INTERVAL">一定間隔で実行</option>
                </NativeSelect>
              </Field>
            )}
            {form.triggerMode === "INTERVAL" && (
              <Field label="実行間隔" className="col-span-2">
                <NativeSelect value={form.intervalMinutes} onChange={(e) => setForm({ ...form, intervalMinutes: Number(e.target.value) })}>
                  {[...new Set([...INTERVALS, s.intervalMinutes])].sort((a, b) => a - b).map((m) => (
                    <option key={m} value={m}>
                      {formatInterval(m)}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            )}
            <Field label="1回の処理件数">
              <Input type="number" min={1} max={500} value={form.batchSize} onChange={(e) => setForm({ ...form, batchSize: e.target.value })} />
            </Field>
            <Field label="失敗時の再試行回数">
              <Input type="number" min={0} max={10} value={form.maxRetries} onChange={(e) => setForm({ ...form, maxRetries: e.target.value })} />
            </Field>
            <Field label="再試行の間隔（秒）" hint="再試行のたびに2倍に延長" className="col-span-2">
              <Input type="number" min={5} max={3600} value={form.retryDelaySeconds} onChange={(e) => setForm({ ...form, retryDelaySeconds: e.target.value })} />
            </Field>
          </div>
          {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
          <div className="mt-2 flex justify-end">
            <Button size="sm" onClick={save} disabled={!dirty} loading={isPending("save")}>
              <Save />
              設定を保存
            </Button>
          </div>
        </details>
      )}

      {canOperate && (
        <div className="mt-auto pt-3">
          <RunJobButton url={`/api/automation/${s.jobType}/run`} label="今すぐ実行" size="sm" />
        </div>
      )}
    </Card>
  );
}
