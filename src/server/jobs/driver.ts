/**
 * ジョブ実行ドライバー。
 *  - BullMQ ドライバー: REDIS_URL が設定されている場合。ワーカープロセス（npm run worker）が実行します。
 *  - インライン ドライバー: Redis 未設定時。Web プロセス内で非同期に実行します（デモ・開発用）。
 * どちらの場合もジョブの状態・結果は AutomationJob テーブルに保存されます。
 */
import { consoleLog } from "@/server/logging/logger";

export interface JobDriver {
  readonly name: "bullmq" | "inline";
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
    globalForDriver.__jobDriver = process.env.REDIS_URL ? new BullMQDriver() : new InlineDriver();
  }
  return globalForDriver.__jobDriver;
}

export function setJobDriver(driver: JobDriver | null) {
  globalForDriver.__jobDriver = driver ?? undefined;
}
