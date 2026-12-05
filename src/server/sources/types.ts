import type { SourceCode } from "@/generated/prisma/enums";

/** 取得元プラットフォームを問わない共通の物件データ形式 */
export interface NormalizedProperty {
  sourceCode: SourceCode;
  sourcePropertyId: string;
  sourceUrl: string | null;
  managementCode: string | null;

  name: string;
  normalizedName: string;
  address: string;
  normalizedAddress: string;
  prefecture: string;
  city: string;
  street: string;
  latitude: number | null;
  longitude: number | null;

  rent: number;
  managementFee: number;
  deposit: number;
  keyMoney: number;

  floorPlan: string;
  buildingType: string;
  structure: string | null;
  builtYear: number | null;
  builtMonth: number | null;
  buildingFloors: number | null;
  floor: number | null;
  roomNumber: string | null;
  area: number;
  availableDate: Date | null;
  availableNote: string | null;
  equipment: string[];
  nearestStation: string | null;
  stationLine: string | null;
  walkingMinutes: number | null;
  description: string | null;

  images: NormalizedImage[];
  sourceModifiedAt: Date | null;
  /** 取得元上の掲載状態 */
  availability: AvailabilityState;
}

export interface NormalizedImage {
  url: string;
  caption: string | null;
  kind: string | null;
}

/** 一覧取得の結果（差分取得のため更新日時を含む） */
export interface SourceListItem {
  externalId: string;
  modifiedAt: Date | null;
}

export interface RawPropertyDetail {
  externalId: string;
  raw: unknown;
}

export interface RawImage {
  url: string;
  caption?: string | null;
  kind?: string | null;
}

export type AvailabilityState =
  | "AVAILABLE" // 募集中
  | "ENDED" // 募集終了
  | "CONTRACTED" // 成約済み
  | "DELISTED" // 掲載終了
  | "NOT_FOUND" // 物件情報が見つからない（削除の可能性）
  | "UNKNOWN"; // 判定不能（通信エラー等）

export interface AvailabilityResult {
  state: AvailabilityState;
  /** 判定根拠（ログ・履歴に保存） */
  evidence: string;
}

export interface AuthResult {
  ok: boolean;
  simulated: boolean;
  message: string;
}

/**
 * 取得元アダプターの共通インターフェース。
 * 実連携は、各プラットフォームから正式に許諾された API・データ提供手段を用いて実装してください。
 * （認証情報の回避、CAPTCHA の回避、利用規約に反する自動取得は実装しません）
 */
export interface PropertySourceAdapter {
  readonly code: SourceCode;
  readonly displayName: string;
  /** 模擬アダプターの場合 true（画面・ログに「デモ」と表示されます） */
  readonly isSimulated: boolean;

  authenticate(): Promise<AuthResult>;
  /** 現在募集中の物件一覧（ID と更新日時） */
  fetchProperties(): Promise<SourceListItem[]>;
  /** 物件詳細（プラットフォーム固有の生データ）。存在しない場合は null */
  fetchPropertyDetails(externalId: string): Promise<RawPropertyDetail | null>;
  fetchPropertyImages(externalId: string): Promise<RawImage[]>;
  checkAvailability(externalId: string): Promise<AvailabilityResult>;
  /** 生データを共通形式に変換 */
  normalizePropertyData(detail: RawPropertyDetail, images?: RawImage[]): NormalizedProperty;
}
