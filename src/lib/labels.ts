import type {
  ChangeUpdateStatus,
  ConnectionStatus,
  DuplicateConfidence,
  DuplicateStatus,
  JobStatus,
  JobTrigger,
  JobType,
  ListingAction,
  ListingStatus,
  LogStatus,
  OperationType,
  RecruitmentStatus,
  RetryStatus,
  SourceCode,
  UserRole,
  DemoSourceStatus,
  PropertyHistoryEvent,
} from "@/generated/prisma/enums";

export type Tone = "gray" | "blue" | "green" | "amber" | "red" | "violet" | "sky";

export const SOURCE_LABEL: Record<SourceCode, string> = { ATBB: "ATBB", ITANDI: "ITANDI BB" };

export const RECRUITMENT_STATUS: Record<RecruitmentStatus, { label: string; tone: Tone }> = {
  AVAILABLE: { label: "募集中", tone: "green" },
  UNDER_REVIEW: { label: "要確認", tone: "amber" },
  ENDED: { label: "募集終了", tone: "gray" },
  CONTRACTED: { label: "成約済み", tone: "violet" },
  DELISTED: { label: "掲載終了", tone: "gray" },
  DELETED: { label: "情報削除", tone: "red" },
};

export const UNAVAILABLE_STATUSES: RecruitmentStatus[] = ["ENDED", "CONTRACTED", "DELISTED", "DELETED"];

export const LISTING_STATUS: Record<ListingStatus, { label: string; tone: Tone }> = {
  DRAFT: { label: "未投稿", tone: "gray" },
  PREPARING: { label: "投稿準備中", tone: "sky" },
  PUBLISHING: { label: "投稿中", tone: "blue" },
  PUBLISHED: { label: "投稿済み", tone: "green" },
  UPDATE_PENDING: { label: "更新待ち", tone: "amber" },
  UPDATING: { label: "更新中", tone: "blue" },
  DEACTIVATE_PENDING: { label: "停止待ち", tone: "amber" },
  DEACTIVATED: { label: "停止済み", tone: "gray" },
  ERROR: { label: "エラー", tone: "red" },
};

/** 掲載中（ジモティー上に表示されている）とみなす状態 */
export const ACTIVE_LISTING_STATUSES: ListingStatus[] = [
  "PUBLISHED",
  "UPDATE_PENDING",
  "UPDATING",
  "DEACTIVATE_PENDING",
];

export const CONNECTION_STATUS: Record<ConnectionStatus, { label: string; tone: Tone }> = {
  CONNECTED: { label: "接続済み", tone: "green" },
  DISCONNECTED: { label: "未接続", tone: "gray" },
  ERROR: { label: "接続エラー", tone: "red" },
};

export const DUPLICATE_CONFIDENCE: Record<DuplicateConfidence, { label: string; tone: Tone }> = {
  EXACT: { label: "完全一致", tone: "red" },
  HIGH: { label: "信頼度：高", tone: "red" },
  MEDIUM: { label: "信頼度：中", tone: "amber" },
  LOW: { label: "信頼度：低", tone: "gray" },
};

export const DUPLICATE_STATUS: Record<DuplicateStatus, { label: string; tone: Tone }> = {
  PENDING: { label: "確認待ち", tone: "amber" },
  MERGED: { label: "統合済み", tone: "blue" },
  NOT_DUPLICATE: { label: "別物件", tone: "gray" },
};

export const CHANGE_UPDATE_STATUS: Record<ChangeUpdateStatus, { label: string; tone: Tone }> = {
  PENDING: { label: "更新待ち", tone: "amber" },
  UPDATING: { label: "更新中", tone: "blue" },
  APPLIED: { label: "反映済み", tone: "green" },
  NOT_PUBLISHED: { label: "未掲載（反映不要）", tone: "gray" },
  FAILED: { label: "反映失敗", tone: "red" },
};

export const JOB_TYPE: Record<JobType, string> = {
  COLLECT_ATBB: "ATBB 物件収集",
  COLLECT_ITANDI: "ITANDI BB 物件収集",
  DETECT_DUPLICATES: "重複検知",
  MONITOR_AVAILABILITY: "募集状況の監視",
  DETECT_CHANGES: "物件変更の検知",
  GENERATE_CONTENT: "掲載文の生成",
  PUBLISH_LISTINGS: "ジモティー投稿",
  UPDATE_LISTINGS: "掲載内容の更新",
  DEACTIVATE_LISTINGS: "掲載の停止",
  RETRY_ERRORS: "エラーの再試行",
};

export const JOB_STATUS: Record<JobStatus, { label: string; tone: Tone }> = {
  QUEUED: { label: "待機中", tone: "sky" },
  RUNNING: { label: "実行中", tone: "blue" },
  SUCCEEDED: { label: "成功", tone: "green" },
  FAILED: { label: "失敗", tone: "red" },
  CANCELLED: { label: "スキップ", tone: "gray" },
};

export const JOB_TRIGGER: Record<JobTrigger, string> = {
  MANUAL: "手動",
  SCHEDULE: "スケジュール",
  CHAIN: "連携実行",
  RETRY: "再試行",
  SYSTEM: "システム",
};

export const OPERATION_TYPE: Record<OperationType, string> = {
  COLLECTION: "物件収集",
  NORMALIZATION: "データ正規化",
  DUPLICATE_DETECTION: "重複検知",
  AI_GENERATION: "掲載文生成",
  PUBLISHING: "投稿",
  MONITORING: "募集状況監視",
  PROPERTY_UPDATE: "物件更新",
  DEACTIVATION: "掲載停止",
  JOB: "バックグラウンドジョブ",
  AUTH: "認証",
  SETTINGS: "設定変更",
};

export const LOG_STATUS: Record<LogStatus, { label: string; tone: Tone }> = {
  SUCCESS: { label: "成功", tone: "green" },
  FAILURE: { label: "失敗", tone: "red" },
  WARNING: { label: "警告", tone: "amber" },
  INFO: { label: "情報", tone: "sky" },
};

export const RETRY_STATUS: Record<RetryStatus, { label: string; tone: Tone }> = {
  PENDING: { label: "再試行待ち", tone: "amber" },
  RETRYING: { label: "再試行中", tone: "blue" },
  RESOLVED: { label: "解決済み", tone: "green" },
  FAILED: { label: "再試行失敗", tone: "red" },
  NOT_RETRYABLE: { label: "再試行不可", tone: "gray" },
};

export const LISTING_ACTION: Record<ListingAction, string> = {
  GENERATE: "掲載文生成",
  EDIT: "内容編集",
  PUBLISH: "投稿",
  UPDATE: "掲載更新",
  DEACTIVATE: "掲載停止",
  DELETE: "掲載削除",
  REPUBLISH: "再投稿",
  STATUS_SYNC: "状態確認",
  ERROR: "エラー",
};

export const HISTORY_EVENT: Record<PropertyHistoryEvent, string> = {
  CREATED: "新規登録",
  COLLECTED: "取得",
  UPDATED: "情報更新",
  STATUS_CHANGED: "募集状況変更",
  EDITED: "手動編集",
  MERGED: "重複統合",
  AVAILABILITY_CHECKED: "募集状況確認",
};

export const USER_ROLE: Record<UserRole, string> = {
  ADMIN: "管理者",
  OPERATOR: "運用担当",
  VIEWER: "閲覧のみ",
};

export const DEMO_SOURCE_STATUS: Record<DemoSourceStatus, { label: string; tone: Tone }> = {
  ACTIVE: { label: "募集中", tone: "green" },
  ENDED: { label: "募集終了", tone: "gray" },
  CONTRACTED: { label: "成約済み", tone: "violet" },
  DELISTED: { label: "掲載終了", tone: "gray" },
  DELETED: { label: "削除（404）", tone: "red" },
};

export const FLOOR_PLANS = ["1R", "1K", "1DK", "1LDK", "2K", "2DK", "2LDK", "3DK", "3LDK", "4LDK"];
