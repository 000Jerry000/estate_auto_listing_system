import type { JobType, TriggerMode } from "@/generated/prisma/enums";

export interface AutomationDefault {
  jobType: JobType;
  name: string;
  description: string;
  enabled: boolean;
  triggerMode: TriggerMode;
  intervalMinutes: number;
  batchSize: number;
  maxRetries: number;
  retryDelaySeconds: number;
}

/** 自動化の既定スケジュール */
export const AUTOMATION_DEFAULTS: AutomationDefault[] = [
  { jobType: "COLLECT_ATBB", name: "ATBB 物件収集", description: "ATBB から募集中の物件一覧を取得し、新着物件を登録します。", enabled: true, triggerMode: "INTERVAL", intervalMinutes: 180, batchSize: 500, maxRetries: 3, retryDelaySeconds: 120 },
  { jobType: "COLLECT_ITANDI", name: "ITANDI BB 物件収集", description: "ITANDI BB から募集中の物件一覧を取得し、新着物件を登録します。", enabled: true, triggerMode: "INTERVAL", intervalMinutes: 180, batchSize: 500, maxRetries: 3, retryDelaySeconds: 120 },
  { jobType: "DETECT_CHANGES", name: "物件変更の検知", description: "物件収集の後に、更新された物件の詳細を再取得して賃料・設備などの変更を検知します。", enabled: true, triggerMode: "AFTER_COLLECTION", intervalMinutes: 180, batchSize: 500, maxRetries: 2, retryDelaySeconds: 60 },
  { jobType: "DETECT_DUPLICATES", name: "重複検知", description: "全物件を対象に重複候補を再スキャンします（新着物件は登録時に自動で判定されます）。", enabled: true, triggerMode: "INTERVAL", intervalMinutes: 1440, batchSize: 1000, maxRetries: 1, retryDelaySeconds: 300 },
  { jobType: "MONITOR_AVAILABILITY", name: "募集状況の監視", description: "募集中・要確認の物件について取得元の掲載状態を確認し、募集終了を検知します。", enabled: true, triggerMode: "INTERVAL", intervalMinutes: 360, batchSize: 1000, maxRetries: 2, retryDelaySeconds: 300 },
  { jobType: "GENERATE_CONTENT", name: "掲載文の生成", description: "募集中で掲載文が未作成の物件について、タイトルと説明文を生成します。", enabled: false, triggerMode: "INTERVAL", intervalMinutes: 60, batchSize: 30, maxRetries: 2, retryDelaySeconds: 60 },
  { jobType: "PUBLISH_LISTINGS", name: "ジモティー投稿", description: "投稿予約（投稿準備中）の掲載をジモティーに投稿します。", enabled: true, triggerMode: "INTERVAL", intervalMinutes: 30, batchSize: 20, maxRetries: 3, retryDelaySeconds: 120 },
  { jobType: "UPDATE_LISTINGS", name: "掲載内容の更新", description: "更新待ちの掲載をジモティーに反映します。", enabled: false, triggerMode: "INTERVAL", intervalMinutes: 30, batchSize: 20, maxRetries: 3, retryDelaySeconds: 120 },
  { jobType: "DEACTIVATE_LISTINGS", name: "掲載の停止", description: "停止待ちの掲載をジモティー上で停止します。", enabled: false, triggerMode: "INTERVAL", intervalMinutes: 30, batchSize: 50, maxRetries: 3, retryDelaySeconds: 120 },
  { jobType: "RETRY_ERRORS", name: "エラーの再試行", description: "再試行可能なエラーを自動で再試行します。", enabled: true, triggerMode: "INTERVAL", intervalMinutes: 60, batchSize: 20, maxRetries: 1, retryDelaySeconds: 300 },
];

/** 同時に1つしか実行しないジョブ種別（ロック対象） */
export const EXCLUSIVE_JOB_TYPES: JobType[] = [
  "COLLECT_ATBB",
  "COLLECT_ITANDI",
  "DETECT_DUPLICATES",
  "MONITOR_AVAILABILITY",
  "DETECT_CHANGES",
  "GENERATE_CONTENT",
  "PUBLISH_LISTINGS",
  "UPDATE_LISTINGS",
  "DEACTIVATE_LISTINGS",
  "RETRY_ERRORS",
];
