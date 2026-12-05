/** ジモティーへ送信する掲載データ */
export interface JimotyListingPayload {
  title: string;
  body: string;
  price: number;
  /** 公開用の所在地（番地を含まない） */
  area: string;
  latitude: number | null;
  longitude: number | null;
  imageUrls: string[];
  category: "rent";
}

export interface JimotyListingResult {
  externalId: string;
  url: string | null;
  status: "active" | "closed" | "deleted";
  simulated: boolean;
}

/**
 * ジモティー掲載連携の共通インターフェース。
 * 実連携は、ジモティーが公式に提供・許諾する方法でのみ実装してください。
 * 模擬実装（MockJimotyPublisher）の結果を「実際に掲載された」と表示してはいけません。
 */
export interface JimotyPublisher {
  readonly name: string;
  readonly isSimulated: boolean;
  authenticate(): Promise<{ ok: boolean; message: string }>;
  /** idempotencyKey が同じ場合は同じ掲載を返す（重複投稿防止） */
  createListing(payload: JimotyListingPayload, idempotencyKey: string): Promise<JimotyListingResult>;
  updateListing(externalId: string, payload: JimotyListingPayload): Promise<JimotyListingResult>;
  deactivateListing(externalId: string): Promise<JimotyListingResult>;
  deleteListing(externalId: string): Promise<JimotyListingResult>;
  getListingStatus(externalId: string): Promise<JimotyListingResult>;
}
