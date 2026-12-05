import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { GeneratedContent, GenerationOptions, ListingContentProvider, ListingFacts } from "./types";
import { availabilityText, buildStructuredParts } from "./facts";

const OutputSchema = z.object({
  title: z.string(),
  description: z.string(),
  highlights: z.array(z.string()),
});

const SYSTEM_PROMPT = `あなたは賃貸物件の掲載文を作成する日本語コピーライターです。
与えられた「検証済み物件情報」に含まれる事実だけを使い、ジモティー向けの掲載タイトル・紹介文・おすすめポイントを作成してください。

守るべきルール:
- 物件情報にない事実（周辺施設、日当たり、眺望、人気、リフォーム状況など）は書かない。
- 金額・面積・間取り・徒歩分数・階数は、物件情報の数値をそのまま使う。
- 「最安」「No.1」「絶対」などの比較・断定表現、「人気」などの根拠のない評価は使わない。
- 正確な番地・部屋番号は書かない（所在地は公開用の地域名まで）。
- 紹介文は3〜5段落、各段落は1〜2文。最後に問い合わせを促す一文を入れる。
- おすすめポイントは物件情報から言える短い項目を3〜8個。`;

/**
 * Claude API による掲載文生成（AI_PROVIDER=anthropic）。
 * 出力は呼び出し元で validateContent により検証され、違反があれば決定的生成にフォールバックします。
 */
export class AnthropicContentProvider implements ListingContentProvider {
  readonly name = "anthropic";
  private client = new Anthropic();
  private model = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";

  async generate(f: ListingFacts, options: GenerationOptions): Promise<GeneratedContent> {
    const facts = {
      物件名: f.propertyName,
      所在地: f.publicArea,
      賃料: `${f.rent}円`,
      管理費: f.managementFee ? `${f.managementFee}円` : "なし",
      敷金: f.deposit ? `${f.deposit}円` : "なし",
      礼金: f.keyMoney ? `${f.keyMoney}円` : "なし",
      間取り: f.floorPlan,
      専有面積: `${f.area}㎡`,
      建物種別: f.buildingType,
      構造: f.structure,
      築年: f.builtYear ? `${f.builtYear}年` : null,
      階建: f.buildingFloors,
      所在階: f.floor,
      設備: f.equipment,
      最寄駅: f.nearestStation ? `${f.stationLine ?? ""} ${f.nearestStation}駅 徒歩${f.walkingMinutes}分` : null,
      入居時期: availabilityText(f),
      取得元のコメント: f.sourceDescription,
    };
    const toneText = { standard: "親しみやすく丁寧", friendly: "明るくカジュアル", formal: "フォーマルで落ち着いた" }[options.tone];

    const response = await this.client.beta.messages.parse({
      model: this.model,
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM_PROMPT,
      output_config: { effort: "low", format: betaZodOutputFormat(OutputSchema) },
      messages: [
        {
          role: "user",
          content: `文体: ${toneText}\nタイトルは${options.maxTitleLength}文字以内で、先頭に【】で最大の特徴を入れてください。\n\n検証済み物件情報(JSON):\n${JSON.stringify(facts, null, 2)}`,
        },
      ],
    });

    if (response.stop_reason === "refusal") throw new Error("AI プロバイダーが生成を拒否しました。");
    const parsed = response.parsed_output;
    if (!parsed) throw new Error("AI プロバイダーの応答を解析できませんでした。");
    return {
      title: parsed.title.slice(0, options.maxTitleLength),
      description: parsed.description,
      highlights: parsed.highlights.slice(0, 8),
      ...buildStructuredParts(f),
    };
  }
}
