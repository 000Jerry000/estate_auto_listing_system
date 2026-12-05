import { normalizeAddress } from "@/server/normalization/normalize";
import type { ListingFacts } from "@/server/content/types";
import type { NormalizedProperty } from "@/server/sources/types";

/** 正規化済みデータから掲載文生成用の事実情報を作成（buildFacts と同じ対応付け） */
export function factsFromNormalized(n: NormalizedProperty, referenceYear = 2026): ListingFacts {
  return {
    propertyName: n.name,
    publicArea: normalizeAddress(n.street, { prefecture: n.prefecture, city: n.city }).publicArea,
    prefecture: n.prefecture,
    city: n.city,
    rent: n.rent,
    managementFee: n.managementFee,
    deposit: n.deposit,
    keyMoney: n.keyMoney,
    floorPlan: n.floorPlan,
    area: n.area,
    buildingType: n.buildingType,
    structure: n.structure,
    builtYear: n.builtYear,
    buildingFloors: n.buildingFloors,
    floor: n.floor,
    equipment: n.equipment,
    nearestStation: n.nearestStation,
    stationLine: n.stationLine,
    walkingMinutes: n.walkingMinutes,
    availableNote: n.availableNote,
    availableDate: n.availableDate,
    sourceDescription: n.description,
    referenceYear,
  };
}

export const SAMPLE_FACTS: ListingFacts = {
  propertyName: "メゾン高田馬場",
  publicArea: "東京都新宿区高田馬場",
  prefecture: "東京都",
  city: "新宿区",
  rent: 85000,
  managementFee: 5000,
  deposit: 85000,
  keyMoney: 0,
  floorPlan: "1K",
  area: 25.5,
  buildingType: "マンション",
  structure: "鉄筋コンクリート造（RC）",
  builtYear: 2012,
  buildingFloors: 8,
  floor: 6,
  equipment: ["エアコン", "バス・トイレ別", "オートロック"],
  nearestStation: "高田馬場",
  stationLine: "JR山手線",
  walkingMinutes: 6,
  availableNote: "即入居可",
  availableDate: null,
  sourceDescription: null,
  referenceYear: 2026,
};
