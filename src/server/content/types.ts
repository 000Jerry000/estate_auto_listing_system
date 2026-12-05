/** 掲載文生成に使用する「検証済みの物件情報」。ここに含まれない情報は文章に含めません。 */
export interface ListingFacts {
  propertyName: string;
  publicArea: string; // 番地を含まない所在地（例: 東京都渋谷区神南）
  prefecture: string;
  city: string;
  rent: number;
  managementFee: number;
  deposit: number;
  keyMoney: number;
  floorPlan: string;
  area: number;
  buildingType: string;
  structure: string | null;
  builtYear: number | null;
  buildingFloors: number | null;
  floor: number | null;
  equipment: string[];
  nearestStation: string | null;
  stationLine: string | null;
  walkingMinutes: number | null;
  availableNote: string | null;
  availableDate: Date | null;
  sourceDescription: string | null;
  /** 基準年（築年数の計算用） */
  referenceYear: number;
}

export interface GeneratedContent {
  title: string;
  description: string;
  highlights: string[];
  equipmentSummary: string;
  accessInfo: string;
  rentalConditions: string;
}

export interface GenerationOptions {
  tone: "standard" | "friendly" | "formal";
  maxTitleLength: number;
}

/** 掲載文生成プロバイダーの抽象化。実際の LLM API を後から接続できます。 */
export interface ListingContentProvider {
  readonly name: string;
  generate(facts: ListingFacts, options: GenerationOptions): Promise<GeneratedContent>;
}
