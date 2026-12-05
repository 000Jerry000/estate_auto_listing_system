import type { Property } from "@/generated/prisma/client";
import { normalizeAddress } from "@/server/normalization/normalize";
import { now } from "@/server/clock";
import { formatMan, formatYen } from "@/lib/format";
import type { GeneratedContent, ListingFacts } from "./types";

export function buildFacts(p: Property): ListingFacts {
  const addr = normalizeAddress(p.street, { prefecture: p.prefecture, city: p.city });
  return {
    propertyName: p.name,
    publicArea: addr.publicArea,
    prefecture: p.prefecture,
    city: p.city,
    rent: p.rent,
    managementFee: p.managementFee,
    deposit: p.deposit,
    keyMoney: p.keyMoney,
    floorPlan: p.floorPlan,
    area: p.area,
    buildingType: p.buildingType,
    structure: p.structure,
    builtYear: p.builtYear,
    buildingFloors: p.buildingFloors,
    floor: p.floor,
    equipment: p.equipment,
    nearestStation: p.nearestStation,
    stationLine: p.stationLine,
    walkingMinutes: p.walkingMinutes,
    availableNote: p.availableNote,
    availableDate: p.availableDate,
    sourceDescription: p.description,
    referenceYear: Number(new Intl.DateTimeFormat("en", { timeZone: "Asia/Tokyo", year: "numeric" }).format(now())),
  };
}

export function monthsText(amount: number, rent: number): string {
  if (amount <= 0) return "なし";
  const months = amount / rent;
  if (Number.isInteger(months * 2)) return `${months}ヶ月（${formatYen(amount)}）`;
  return formatYen(amount);
}

export function availabilityText(f: Pick<ListingFacts, "availableNote" | "availableDate">): string {
  if (f.availableNote) return f.availableNote;
  if (f.availableDate) {
    const d = new Date(f.availableDate.getTime() + 9 * 3600_000);
    return `${d.getUTCFullYear()}年${d.getUTCMonth() + 1}月${d.getUTCDate()}日以降`;
  }
  return "相談";
}

/** 金額・条件などの定型部分（LLM に任せず事実から決定的に生成） */
export function buildStructuredParts(f: ListingFacts): Pick<GeneratedContent, "equipmentSummary" | "accessInfo" | "rentalConditions"> {
  const access = f.nearestStation
    ? `${f.stationLine ? `${f.stationLine}「` : "「"}${f.nearestStation}」駅${f.walkingMinutes !== null ? ` 徒歩${f.walkingMinutes}分` : ""}`
    : "最寄駅情報なし";
  const conditions = [
    `賃料：${formatYen(f.rent)}（${formatMan(f.rent)}）`,
    `管理費・共益費：${f.managementFee > 0 ? formatYen(f.managementFee) : "なし"}`,
    `敷金：${monthsText(f.deposit, f.rent)}`,
    `礼金：${monthsText(f.keyMoney, f.rent)}`,
    `入居時期：${availabilityText(f)}`,
  ].join("\n");
  return {
    equipmentSummary: f.equipment.length ? f.equipment.join("／") : "設備情報なし",
    accessInfo: access,
    rentalConditions: conditions,
  };
}

export function buildingAge(f: ListingFacts): number | null {
  return f.builtYear ? Math.max(0, f.referenceYear - f.builtYear) : null;
}
