/**
 * ジョブ実行ドライバー。
 *  - BullMQ ドライバー: REDIS_URL が設定されている場合。ワーカープロセス（npm run worker）が実行します。
 *  - サーバーレス ドライバー: Vercel 上（VERCEL=1）。レスポンス送信後に同じ関数内で実行します（next/server の after）。
 *    関数の最大実行時間（Hobby: 300秒）を超える処理はできません。長い待機を伴う再試行は定期実行（/api/cron/tick）で再投入されます。
 *  - インライン ドライバー: Redis 未設定時。Web プロセス内で非同期に実行します（デモ・開発用）。
 * いずれの場合もジョブの状態・結果は AutomationJob テーブルに保存されます。
 */
import { consoleLog } from "@/server/logging/logger";

export type JobDriverName = "bullmq" | "inline" | "serverless";

export interface JobDriver {
  readonly name: JobDriverName;
  dispatch(jobId: string, opts?: { delayMs?: number }): Promise<void>;
}

export const QUEUE_NAME = "tadaheya-jobs";

type Runner = (jobId: string) => Promise<{ retryDelayMs?: number } | void>;
let runner: Runner | null = null;

/** ジョブ実行関数の登録（循環参照を避けるため runner 側から登録） */
export function registerJobRunner(fn: Runner) {
  runner = fn;
}

class InlineDriver implements JobDriver {
  readonly name = "inline" as const;
  async dispatch(jobId: string, opts: { delayMs?: number } = {}) {
    const run = async () => {
      if (!runner) {
        consoleLog("error", "job runner is not registered");
        return;
      }
      try {
        const res = await runner(jobId);
        if (res && res.retryDelayMs !== undefined) await this.dispatch(jobId, { delayMs: res.retryDelayMs });
      } catch (err) {
        consoleLog("error", "inline job crashed", { jobId, err: String(err) });
      }
    };
    setTimeout(run, opts.delayMs ?? 0);
  }
}

/** サーバーレス環境で、同じ関数内で待機してから再試行する最大の待ち時間（これより長い場合は定期実行で再投入） */
const SERVERLESS_MAX_INLINE_DELAY_MS = 120_000;

class ServerlessDriver implements JobDriver {
  readonly name = "serverless" as const;
  async dispatch(jobId: string, opts: { delayMs?: number } = {}) {
    if ((opts.delayMs ?? 0) > SERVERLESS_MAX_INLINE_DELAY_MS) return; // スケジューラーが後で再投入
    const task = async () => {
      let wait = opts.delayMs ?? 0;
      for (let i = 0; i < 5; i++) {
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
        if (!runner) {
          consoleLog("error", "job runner is not registered");
          return;
        }
        try {
          const res = await runner(jobId);
          if (!res || res.retryDelayMs === undefined || res.retryDelayMs > SERVERLESS_MAX_INLINE_DELAY_MS) return;
          wait = res.retryDelayMs;
        } catch (err) {
          consoleLog("error", "serverless job crashed", { jobId, err: String(err) });
          return;
        }
      }
    };
    try {
      // レスポンス送信後も関数を維持してジョブを実行（maxDuration まで）
      const { after } = await import("next/server");
      after(task);
    } catch {
      // リクエスト外（スクリプト等）から呼ばれた場合
      void task();
    }
  }
}

class BullMQDriver implements JobDriver {
  readonly name = "bullmq" as const;
  private queuePromise: Promise<import("bullmq").Queue> | null = null;

  private async queue() {
    if (!this.queuePromise) {
      this.queuePromise = (async () => {
        const { Queue } = await import("bullmq");
        return new Queue(QUEUE_NAME, { connection: { url: process.env.REDIS_URL! } as never });
      })();
    }
    return this.queuePromise;
  }

  async dispatch(jobId: string, opts: { delayMs?: number } = {}) {
    const q = await this.queue();
    // BullMQ の jobId を AutomationJob.id + 試行回数にすることで同一試行の二重投入を防止
    await q.add("run", { jobId }, { jobId: `${jobId}-${Date.now()}`, delay: opts.delayMs ?? 0, removeOnComplete: 1000, removeOnFail: 5000, attempts: 1 });
  }
}

const globalForDriver = globalThis as unknown as { __jobDriver?: JobDriver };

export function getJobDriver(): JobDriver {
  if (!globalForDriver.__jobDriver) {
    globalForDriver.__jobDriver = createDriver();
  }
  return globalForDriver.__jobDriver;
}

function createDriver(): JobDriver {
  const forced = process.env.JOB_DRIVER;
  if (forced === "bullmq") return new BullMQDriver();
  if (forced === "serverless") return new ServerlessDriver();
  if (forced === "inline") return new InlineDriver();
  // Vercel では常駐ワーカーを動かせないため、REDIS_URL があってもサーバーレス実行にする
  if (process.env.VERCEL) return new ServerlessDriver();
  return process.env.REDIS_URL ? new BullMQDriver() : new InlineDriver();
}

export function setJobDriver(driver: JobDriver | null) {
  globalForDriver.__jobDriver = driver ?? undefined;
}
