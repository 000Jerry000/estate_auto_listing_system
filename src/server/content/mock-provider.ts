import type { GeneratedContent, GenerationOptions, ListingContentProvider, ListingFacts } from "./types";
import { buildStructuredParts, buildingAge } from "./facts";

/**
 * 決定的なテンプレート型の掲載文生成（API キー不要）。
 * 入力された検証済み情報のみを使い、根拠のない表現（「人気」「日当たり良好」等）は使用しません。
 */
export class MockContentProvider implements ListingContentProvider {
  readonly name = "mock";

  async generate(f: ListingFacts, options: GenerationOptions): Promise<GeneratedContent> {
    const highlights = buildHighlights(f);
    return {
      title: buildTitle(f, options.maxTitleLength),
      description: buildDescription(f, options.tone),
      highlights,
      ...buildStructuredParts(f),
    };
  }
}

const has = (f: ListingFacts, item: string) => f.equipment.includes(item);

export function buildHighlights(f: ListingFacts): string[] {
  const out: string[] = [];
  if (f.nearestStation && f.walkingMinutes !== null && f.walkingMinutes <= 7) out.push(`「${f.nearestStation}」駅徒歩${f.walkingMinutes}分`);
  if (f.keyMoney === 0 && f.deposit === 0) out.push("敷金・礼金なし");
  else if (f.keyMoney === 0) out.push("礼金なし");
  else if (f.deposit === 0) out.push("敷金なし");
  const age = buildingAge(f);
  if (age !== null && age <= 5) out.push(`築${age === 0 ? "1年未満" : `${age}年`}（${f.builtYear}年築）`);
  if (f.area >= 40) out.push(`専有面積${f.area.toFixed(1)}㎡`);
  if (f.floor !== null && f.floor >= 2) out.push(`${f.floor}階のお部屋`);
  for (const item of ["バス・トイレ別", "オートロック", "宅配ボックス", "独立洗面台", "追い焚き機能", "浴室乾燥機", "インターネット無料", "ペット相談可", "角部屋", "南向き"]) {
    if (has(f, item)) out.push(item);
  }
  if (f.availableNote === "即入居可") out.push("即入居可");
  return out.slice(0, 8);
}

function shortTags(f: ListingFacts): string[] {
  const tags: string[] = [];
  if (f.equipment.length >= 9) tags.push("設備充実");
  if (has(f, "ペット相談可")) tags.push("ペット相談可");
  if (has(f, "オートロック")) tags.push("オートロック");
  if (has(f, "バス・トイレ別")) tags.push("バストイレ別");
  if (f.availableNote === "即入居可") tags.push("即入居可");
  if (has(f, "角部屋")) tags.push("角部屋");
  return tags;
}

export function buildTitle(f: ListingFacts, maxLength: number): string {
  const age = buildingAge(f);
  let prefix: string;
  if (f.walkingMinutes !== null && f.walkingMinutes <= 5 && f.nearestStation) prefix = `【駅徒歩${f.walkingMinutes}分】`;
  else if (f.deposit === 0 && f.keyMoney === 0) prefix = "【敷金・礼金なし】";
  else if (f.keyMoney === 0) prefix = "【礼金なし】";
  else if (age !== null && age <= 5) prefix = `【築${age}年】`;
  else if (f.nearestStation) prefix = `【${f.nearestStation}駅】`;
  else prefix = `【${f.city}】`;

  const place = f.walkingMinutes !== null && f.walkingMinutes <= 5 && f.nearestStation ? `${f.nearestStation}駅近くの` : `${f.city.replace(/^.+?市(?=.+区$)/, "")}の`;
  const typeWord = f.buildingType === "マンション" || f.buildingType === "アパート" ? f.buildingType : "お部屋";
  const core = `${place}${f.floorPlan}${typeWord}！`;
  const tags = shortTags(f);
  for (let n = Math.min(2, tags.length); n >= 0; n--) {
    const title = `${prefix}${core}${tags.slice(0, n).join("・")}`;
    if (title.length <= maxLength) return title;
  }
  const fallback = `${prefix}${f.floorPlan}${typeWord}`;
  return fallback.length <= maxLength ? fallback : fallback.slice(0, maxLength);
}

export function buildDescription(f: ListingFacts, tone: GenerationOptions["tone"]): string {
  const typeWord = f.buildingType === "マンション" || f.buildingType === "アパート" ? f.buildingType : "物件";
  const paragraphs: string[] = [];
  if (f.nearestStation && f.walkingMinutes !== null) {
    const conv = f.walkingMinutes <= 5 ? "便利な立地にある" : "";
    paragraphs.push(`${f.stationLine ? `${f.stationLine}「${f.nearestStation}」駅` : `「${f.nearestStation}」駅`}から徒歩${f.walkingMinutes}分の${conv}${conv ? "、" : ""}${f.floorPlan}（${f.area.toFixed(2)}㎡）の${typeWord}です。`);
  } else {
    paragraphs.push(`${f.publicArea}にある、${f.floorPlan}（${f.area.toFixed(2)}㎡）の${typeWord}です。`);
  }

  const featured = ["バス・トイレ別", "オートロック", "宅配ボックス", "独立洗面台", "追い焚き機能", "浴室乾燥機", "システムキッチン", "インターネット無料", "温水洗浄便座", "室内洗濯機置場"].filter((e) => has(f, e)).slice(0, 4);
  if (featured.length) {
    paragraphs.push(`${featured.join("・")}など、${f.equipment.length >= 9 ? "充実した設備" : "暮らしに便利な設備"}を備えています。`);
  }

  const building: string[] = [];
  if (f.builtYear) building.push(`${f.builtYear}年築`);
  if (f.structure) building.push(f.structure.replace(/（.*）/, ""));
  if (f.buildingFloors) building.push(`${f.buildingFloors}階建て`);
  if (building.length) {
    paragraphs.push(`建物は${building.join("・")}${f.floor !== null ? `、お部屋は${f.floor}階です` : "です"}。`);
  }
  if (has(f, "ペット相談可")) paragraphs.push("ペットとの暮らしもご相談いただけます（条件はお問い合わせください）。");
  if (f.sourceDescription) paragraphs.push(f.sourceDescription);

  const closing =
    tone === "friendly"
      ? "気になった方はお気軽にお問い合わせください。内見のご案内もいたします！"
      : tone === "formal"
        ? "詳細な物件情報および内見のご希望につきましては、お問い合わせくださいますようお願い申し上げます。"
        : "詳細な物件情報や内見についてはお気軽にお問い合わせください。";
  paragraphs.push(closing);
  return paragraphs.join("\n\n");
}
