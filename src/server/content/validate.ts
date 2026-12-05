import type { GeneratedContent, ListingFacts } from "./types";
import { buildingAge } from "./facts";

/**
 * 生成された文章が検証済みの物件情報と矛盾しないかを確認します。
 * LLM の出力は必ずこのチェックを通し、違反があれば決定的生成にフォールバックします。
 */
export function validateContent(content: Pick<GeneratedContent, "title" | "description" | "highlights">, f: ListingFacts): string[] {
  const text = [content.title, content.description, ...content.highlights].join("\n").normalize("NFKC");
  const violations: string[] = [];
  const age = buildingAge(f);

  const unverifiable: [RegExp, string][] = [
    [/人気|大人気|話題の/, "「人気」等の根拠のない評価表現"],
    [/最安|業界最|No\.?1|ナンバーワン|日本一|地域一番/, "比較・最上級表現"],
    [/絶対|必ず|確実に|間違いなし/, "断定的な表現"],
    [/日当たり(良好|抜群)|陽当たり/, "日当たりに関する表現"],
    [/閑静|治安/, "周辺環境の評価"],
    [/家具付|家電付/, "家具・家電付きの表現"],
  ];
  for (const [re, label] of unverifiable) {
    if (re.test(text)) {
      if (label === "日当たりに関する表現" && f.equipment.includes("南向き")) continue;
      violations.push(`根拠のない表現: ${label}`);
    }
  }
  if (/新築/.test(text) && !(age !== null && age <= 1)) violations.push("新築ではない物件に「新築」と記載");
  if (/築浅/.test(text) && !(age !== null && age <= 5)) violations.push("築5年超の物件に「築浅」と記載");
  if (/駅近|駅チカ|駅スグ/.test(text) && !(f.walkingMinutes !== null && f.walkingMinutes <= 7)) violations.push("徒歩7分超の物件に「駅近」と記載");
  if (/ペット/.test(text) && !f.equipment.includes("ペット相談可")) violations.push("ペット可ではない物件にペットの記載");
  if (/(敷金|礼金)(・礼金)?(なし|ゼロ|0)/.test(text)) {
    if (/礼金(なし|ゼロ|0)/.test(text) && f.keyMoney > 0) violations.push("礼金ありの物件に「礼金なし」と記載");
    if (/敷金(・礼金)?(なし|ゼロ|0)/.test(text) && f.deposit > 0) violations.push("敷金ありの物件に「敷金なし」と記載");
  }

  for (const m of text.matchAll(/徒歩(\d+)分/g)) {
    if (f.walkingMinutes === null || Number(m[1]) !== f.walkingMinutes) violations.push(`徒歩分数が一致しません（${m[0]}）`);
  }
  const knownAmounts = new Set([f.rent, f.managementFee, f.deposit, f.keyMoney, f.rent + f.managementFee].filter((n) => n > 0));
  for (const m of text.matchAll(/([\d,]+(?:\.\d+)?)(万)?円/g)) {
    const value = m[2] ? Math.round(Number(m[1].replace(/,/g, "")) * 10000) : Number(m[1].replace(/,/g, ""));
    if (!knownAmounts.has(value)) violations.push(`物件情報にない金額（${m[0]}）`);
  }
  for (const m of text.matchAll(/(?<![\d.])(\d[SLDK]{1,4}|\dR)(?![A-Z])/g)) {
    if (m[1] !== f.floorPlan) violations.push(`間取りが一致しません（${m[1]}）`);
  }
  for (const m of text.matchAll(/([\d.]+)\s*(㎡|m2|平米)/g)) {
    if (Math.abs(Number(m[1]) - f.area) > 0.05) violations.push(`面積が一致しません（${m[0]}）`);
  }
  if (f.floor !== null) {
    for (const m of text.matchAll(/(\d+)階(?!建)/g)) {
      const n = Number(m[1]);
      if (n !== f.floor && n !== f.buildingFloors) violations.push(`階数が一致しません（${m[0]}）`);
    }
  }
  return [...new Set(violations)];
}
