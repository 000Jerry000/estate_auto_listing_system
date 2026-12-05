import type { PropertySourceAdapter, RawImage, RawPropertyDetail, NormalizedProperty, SourceListItem, AvailabilityResult, AuthResult } from "./types";
import type { ItandiRaw } from "@/server/demo/catalog";
import { mockAvailability, mockDetail, mockList, mockLatency } from "./mock-common";
import * as N from "@/server/normalization/normalize";

/**
 * 模擬 ITANDI BB アダプター。
 * 実際の ITANDI BB には接続せず、デモ用シミュレーター（DemoSourceRecord）からデータを取得します。
 */
export class MockITANDIAdapter implements PropertySourceAdapter {
  readonly code = "ITANDI" as const;
  readonly displayName = "ITANDI BB（デモ）";
  readonly isSimulated = true;

  async authenticate(): Promise<AuthResult> {
    await mockLatency();
    return { ok: true, simulated: true, message: "模擬 ITANDI BB に接続しました（デモモード）" };
  }

  fetchProperties(): Promise<SourceListItem[]> {
    return mockList("ITANDI");
  }

  fetchPropertyDetails(externalId: string): Promise<RawPropertyDetail | null> {
    return mockDetail("ITANDI", externalId);
  }

  async fetchPropertyImages(externalId: string): Promise<RawImage[]> {
    const detail = await mockDetail("ITANDI", externalId);
    if (!detail) return [];
    return (detail.raw as ItandiRaw).photos.map((p) => ({ url: p.src, caption: p.label, kind: null }));
  }

  checkAvailability(externalId: string): Promise<AvailabilityResult> {
    return mockAvailability("ITANDI", externalId);
  }

  normalizePropertyData(detail: RawPropertyDetail, images?: RawImage[]): NormalizedProperty {
    return normalizeItandi(detail.raw as ItandiRaw, images);
  }
}

const PHOTO_KIND: Record<string, string> = { 外観: "exterior", 居室: "living", キッチン: "kitchen", バスルーム: "bath", 洋室: "bedroom", 眺望: "view" };

export function normalizeItandi(r: ItandiRaw, images?: RawImage[]): NormalizedProperty {
  const addr = N.normalizeAddress(r.address.line, { prefecture: r.address.prefecture, city: r.address.city });
  const built = N.normalizeConstructionDate(r.building.built_at);
  const available = N.normalizeAvailableDate(r.move_in);
  const access = r.access[0];
  const imgs = (images ?? r.photos.map((p) => ({ url: p.src, caption: p.label, kind: null })))
    .filter((i) => N.isSafeImageUrl(i.url))
    .map((i) => ({ url: i.url, caption: i.caption ?? null, kind: i.kind ?? PHOTO_KIND[i.caption ?? ""] ?? null }));
  return {
    sourceCode: "ITANDI",
    sourcePropertyId: r.id,
    sourceUrl: null,
    managementCode: r.management_code,
    name: N.cleanBuildingName(r.building.name).replace(/\s+/g, ""),
    normalizedName: N.normalizeBuildingName(r.building.name),
    address: `${addr.prefecture}${addr.city}${addr.street}`,
    normalizedAddress: addr.normalized,
    prefecture: addr.prefecture,
    city: addr.city,
    street: addr.street,
    latitude: r.location?.lat ?? null,
    longitude: r.location?.lng ?? null,
    rent: N.normalizeMoney(r.price.rent),
    managementFee: N.normalizeMoney(r.price.management_fee),
    deposit: N.normalizeMoney(r.price.deposit),
    keyMoney: N.normalizeMoney(r.price.key_money),
    floorPlan: N.normalizeFloorPlan(r.room.layout),
    buildingType: N.normalizeBuildingType(r.building.type),
    structure: N.normalizeStructure(r.building.structure),
    builtYear: built.year,
    builtMonth: built.month,
    buildingFloors: r.building.floors ?? null,
    floor: r.room.floor ?? null,
    roomNumber: N.normalizeRoomNumber(r.room.number),
    area: N.normalizeArea(r.room.area_m2),
    availableDate: available.date,
    availableNote: available.note,
    equipment: N.normalizeEquipment(r.features),
    nearestStation: N.normalizeStation(access?.station),
    stationLine: access?.line ?? null,
    walkingMinutes: access?.walk_min ?? null,
    description: r.comment ? N.toHalfWidth(r.comment) : null,
    images: imgs,
    sourceModifiedAt: r.updated_at ? new Date(r.updated_at) : null,
    availability: "AVAILABLE",
  };
}
