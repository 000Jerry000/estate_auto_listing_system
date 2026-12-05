import type { ListingTemplate, Property } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { formatMan, formatYen } from "@/lib/format";
import { buildFacts, availabilityText, monthsText } from "@/server/content/facts";
import type { GeneratedContent } from "@/server/content/types";
import { renderTemplate, SECTION_LABELS, SECTION_KEYS, type SectionKey } from "./render";

export const DEFAULT_TEMPLATE = {
  name: "標準テンプレート",
  description: "生成タイトルと紹介文に、物件情報ブロックと問い合わせ先を付けた標準の構成です。",
  titleTemplate: "{{title}}",
  descriptionTemplate: "{{description}}\n\n{{property_details}}\n\n━━━━━━━━━━━━━━\n{{contact}}\n\n{{cta}}",
  sectionOrder: ["highlights", "conditions", "access", "equipment", "overview"],
  contactInfo: "【お問い合わせ】タダヘヤ\nジモティーのメッセージ機能からお気軽にご連絡ください。\n営業時間 10:00〜19:00（水曜定休）",
  callToAction: "内見のご予約・ご質問はお気軽にどうぞ。条件のご相談も承ります。",
};

export async function getDefaultTemplate(): Promise<ListingTemplate> {
  const t = await prisma.listingTemplate.findFirst({ where: { isDefault: true } });
  if (t) return t;
  const any = await prisma.listingTemplate.findFirst({ orderBy: { createdAt: "asc" } });
  if (any) return any;
  return prisma.listingTemplate.create({ data: { ...DEFAULT_TEMPLATE, isDefault: true } });
}

export async function getTemplateOrDefault(id?: string | null): Promise<ListingTemplate> {
  if (id) {
    const t = await prisma.listingTemplate.findUnique({ where: { id } });
    if (!t) throw new NotFoundError("テンプレートが見つかりません。");
    return t;
  }
  return getDefaultTemplate();
}

type TemplateLike = Pick<ListingTemplate, "titleTemplate" | "descriptionTemplate" | "sectionOrder" | "contactInfo" | "callToAction">;

export function buildTemplateVariables(property: Property, content: GeneratedContent, template: TemplateLike): Record<string, string> {
  const f = buildFacts(property);
  const sections: Record<SectionKey, string> = {
    highlights: content.highlights.length ? content.highlights.map((h) => `・${h}`).join("\n") : "",
    conditions: content.rentalConditions,
    access: content.accessInfo,
    equipment: content.equipmentSummary,
    overview: [
      `間取り：${f.floorPlan}（${f.area.toFixed(2)}㎡）`,
      `所在地：${f.publicArea}`,
      `建物：${f.buildingType}${f.structure ? `／${f.structure}` : ""}${f.buildingFloors ? `／${f.buildingFloors}階建` : ""}`,
      f.builtYear ? `築年：${f.builtYear}年` : null,
      f.floor !== null ? `所在階：${f.floor}階` : null,
    ].filter(Boolean).join("\n"),
  };
  const order = template.sectionOrder.filter((k): k is SectionKey => (SECTION_KEYS as readonly string[]).includes(k));
  const details = order
    .filter((k) => sections[k])
    .map((k) => `■${SECTION_LABELS[k]}\n${sections[k]}`)
    .join("\n\n");
  return {
    title: content.title,
    description: content.description,
    property_name: property.name,
    rent: formatYen(f.rent),
    rent_man: formatMan(f.rent),
    management_fee: f.managementFee > 0 ? formatYen(f.managementFee) : "なし",
    deposit: monthsText(f.deposit, f.rent),
    key_money: monthsText(f.keyMoney, f.rent),
    address: f.publicArea,
    floor_plan: f.floorPlan,
    area: `${f.area.toFixed(2)}㎡`,
    nearest_station: f.nearestStation ?? "",
    station_line: f.stationLine ?? "",
    walking_minutes: f.walkingMinutes !== null ? String(f.walkingMinutes) : "",
    equipment: f.equipment.join("、"),
    built_year: f.builtYear ? `${f.builtYear}年` : "",
    building_type: f.buildingType,
    available: availabilityText(f),
    highlights: sections.highlights,
    access: content.accessInfo,
    conditions: content.rentalConditions,
    property_details: details,
    contact: template.contactInfo,
    cta: template.callToAction,
  };
}

export function composeListing(property: Property, content: GeneratedContent, template: TemplateLike) {
  const vars = buildTemplateVariables(property, content, template);
  const title = renderTemplate(template.titleTemplate, vars);
  const body = renderTemplate(template.descriptionTemplate, vars);
  return {
    title: title.text.replace(/\s+/g, " ").trim(),
    description: body.text,
    unknownVariables: [...new Set([...title.unknownVariables, ...body.unknownVariables])],
  };
}

export async function setDefaultTemplate(id: string) {
  const exists = await prisma.listingTemplate.findUnique({ where: { id } });
  if (!exists) throw new NotFoundError("テンプレートが見つかりません。");
  await prisma.$transaction([
    prisma.listingTemplate.updateMany({ where: { isDefault: true }, data: { isDefault: false } }),
    prisma.listingTemplate.update({ where: { id }, data: { isDefault: true } }),
  ]);
}

export async function deleteTemplate(id: string) {
  const t = await prisma.listingTemplate.findUnique({ where: { id } });
  if (!t) throw new NotFoundError("テンプレートが見つかりません。");
  if (t.isDefault) throw new ConflictError("既定のテンプレートは削除できません。先に別のテンプレートを既定に設定してください。");
  await prisma.listingTemplate.delete({ where: { id } });
}

/** テンプレートの適用結果をプレビュー（AI は呼ばず、決定的なテンプレート生成を使用） */
export async function previewTemplate(template: TemplateLike, propertyId?: string | null) {
  const property = propertyId
    ? await prisma.property.findUnique({ where: { id: propertyId } })
    : await prisma.property.findFirst({ where: { recruitmentStatus: "AVAILABLE", duplicateOfId: null }, orderBy: { displayId: "asc" } });
  if (!property) throw new NotFoundError("プレビューに使用する物件がありません。");
  const { MockContentProvider } = await import("@/server/content/mock-provider");
  const content = await new MockContentProvider().generate(buildFacts(property), { tone: "standard", maxTitleLength: 40 });
  const composed = composeListing(property, content, template);
  return { ...composed, property: { id: property.id, displayId: property.displayId, name: property.name, rent: property.rent } };
}
