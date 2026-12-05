/**
 * 投稿テンプレートの描画エンジン。
 *   {{variable}}                    変数の差し込み
 *   {{#if variable}}...{{/if}}      変数が空でない場合のみ出力
 */
export const TEMPLATE_VARIABLES: { key: string; label: string }[] = [
  { key: "title", label: "生成タイトル" },
  { key: "description", label: "生成紹介文" },
  { key: "property_name", label: "物件名" },
  { key: "rent", label: "賃料（例: 85,000円）" },
  { key: "rent_man", label: "賃料（例: 8.5万円）" },
  { key: "management_fee", label: "管理費" },
  { key: "deposit", label: "敷金" },
  { key: "key_money", label: "礼金" },
  { key: "address", label: "所在地（番地なし）" },
  { key: "floor_plan", label: "間取り" },
  { key: "area", label: "専有面積" },
  { key: "nearest_station", label: "最寄駅" },
  { key: "station_line", label: "路線" },
  { key: "walking_minutes", label: "駅徒歩（分）" },
  { key: "equipment", label: "設備一覧" },
  { key: "built_year", label: "築年" },
  { key: "building_type", label: "建物種別" },
  { key: "available", label: "入居時期" },
  { key: "highlights", label: "おすすめポイント（箇条書き）" },
  { key: "access", label: "交通アクセス" },
  { key: "conditions", label: "賃料・初期費用" },
  { key: "property_details", label: "物件情報ブロック（表示順設定に従う）" },
  { key: "contact", label: "問い合わせ先" },
  { key: "cta", label: "行動喚起文" },
];

export const SECTION_KEYS = ["highlights", "conditions", "access", "equipment", "overview"] as const;
export type SectionKey = (typeof SECTION_KEYS)[number];
export const SECTION_LABELS: Record<SectionKey, string> = {
  highlights: "おすすめポイント",
  conditions: "賃料・初期費用",
  access: "交通アクセス",
  equipment: "設備・仕様",
  overview: "物件概要",
};

export interface RenderResult {
  text: string;
  unknownVariables: string[];
}

export function renderTemplate(template: string, vars: Record<string, string>): RenderResult {
  const unknown = new Set<string>();
  const known = (key: string) => {
    if (!(key in vars)) unknown.add(key);
    return vars[key] ?? "";
  };
  let out = template.replace(/\{\{#if\s+([a-z_]+)\s*\}\}([\s\S]*?)\{\{\/if\}\}/g, (_m, key: string, body: string) =>
    known(key).trim() ? body : "",
  );
  out = out.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (_m, key: string) => known(key));
  out = out.replace(/\n{3,}/g, "\n\n").trim();
  return { text: out, unknownVariables: [...unknown] };
}
