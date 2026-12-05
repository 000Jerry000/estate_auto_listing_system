import type { PropertySourceAdapter, RawImage, RawPropertyDetail, NormalizedProperty, SourceListItem, AvailabilityResult, AuthResult } from "./types";
import type { AtbbRaw } from "@/server/demo/catalog";
import { mockAvailability, mockDetail, mockList, mockLatency } from "./mock-common";
import * as N from "@/server/normalization/normalize";

/**
 * 模擬 ATBB アダプター。
 * 実際の ATBB には接続せず、デモ用シミュレーター（DemoSourceRecord）からデータを取得します。
 */
export class MockATBBAdapter implements PropertySourceAdapter {
  readonly code = "ATBB" as const;
  readonly displayName = "ATBB（デモ）";
  readonly isSimulated = true;

  async authenticate(): Promise<AuthResult> {
    await mockLatency();
    return { ok: true, simulated: true, message: "模擬 ATBB に接続しました（デモモード）" };
  }

  fetchProperties(): Promise<SourceListItem[]> {
    return mockList("ATBB");
  }

  fetchPropertyDetails(externalId: string): Promise<RawPropertyDetail | null> {
    return mockDetail("ATBB", externalId);
  }

  async fetchPropertyImages(externalId: string): Promise<RawImage[]> {
    const detail = await mockDetail("ATBB", externalId);
    if (!detail) return [];
    return (detail.raw as AtbbRaw).gazo.map((g) => ({ url: g.url, caption: g.setsumei, kind: kindFromCaption(g.setsumei) }));
  }

  checkAvailability(externalId: string): Promise<AvailabilityResult> {
    return mockAvailability("ATBB", externalId);
  }

  normalizePropertyData(detail: RawPropertyDetail, images?: RawImage[]): NormalizedProperty {
    return normalizeAtbb(detail.raw as AtbbRaw, images);
  }
}

function kindFromCaption(caption: string): string {
  if (/外観/.test(caption)) return "exterior";
  if (/キッチン/.test(caption)) return "kitchen";
  if (/バス|浴室/.test(caption)) return "bath";
  if (/洋室|寝室/.test(caption)) return "bedroom";
  if (/眺望/.test(caption)) return "view";
  return "living";
}

export function normalizeAtbb(r: AtbbRaw, images?: RawImage[]): NormalizedProperty {
  const addr = N.normalizeAddress(r.shozaichi);
  const rent = N.normalizeMoney(r.chinryo);
  const built = N.normalizeConstructionDate(r.chikunen);
  const floors = N.normalizeFloors(r.kaisu);
  const available = N.normalizeAvailableDate(r.nyukyo);
  const name = N.cleanBuildingName(r.tatemonoMei);
  const imgs = (images ?? r.gazo.map((g) => ({ url: g.url, caption: g.setsumei, kind: kindFromCaption(g.setsumei) })))
    .filter((i) => N.isSafeImageUrl(i.url))
    .map((i) => ({ url: i.url, caption: i.caption ?? null, kind: i.kind ?? null }));
  const modified = r.koshinbi ? new Date(`${r.koshinbi.replace(/\//g, "-").replace(" ", "T")}+09:00`) : null;
  return {
    sourceCode: "ATBB",
    sourcePropertyId: r.bukkenNo,
    sourceUrl: null,
    managementCode: r.kanriNo ? N.toHalfWidth(r.kanriNo) : null,
    name,
    normalizedName: N.normalizeBuildingName(r.tatemonoMei),
    address: `${addr.prefecture}${addr.city}${addr.street}`,
    normalizedAddress: addr.normalized,
    prefecture: addr.prefecture,
    city: addr.city,
    street: addr.street,
    latitude: r.ido ?? null,
    longitude: r.keido ?? null,
    rent,
    managementFee: N.normalizeMoney(r.kanrihi, rent),
    deposit: N.normalizeMoney(r.shikikin, rent),
    keyMoney: N.normalizeMoney(r.reikin, rent),
    floorPlan: N.normalizeFloorPlan(r.madori),
    buildingType: N.normalizeBuildingType(r.shubetsu),
    structure: N.normalizeStructure(r.kozo),
    builtYear: built.year,
    builtMonth: built.month,
    buildingFloors: floors.buildingFloors,
    floor: floors.floor,
    roomNumber: N.normalizeRoomNumber(r.heyaNo),
    area: N.normalizeArea(r.menseki),
    availableDate: available.date,
    availableNote: available.note,
    equipment: N.normalizeEquipment(r.setsubi),
    nearestStation: N.normalizeStation(r.eki),
    stationLine: r.ensen ? N.toHalfWidth(r.ensen) : null,
    walkingMinutes: N.normalizeWalkingMinutes(r.toho),
    description: r.biko ? N.toHalfWidth(r.biko) : null,
    images: imgs,
    sourceModifiedAt: modified && !Number.isNaN(modified.getTime()) ? modified : null,
    availability: "AVAILABLE",
  };
}
