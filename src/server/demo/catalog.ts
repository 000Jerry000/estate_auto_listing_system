/**
 * デモ用の建物カタログと模擬物件データ生成器。
 * 建物名はすべて架空です。住所は実在の町域に架空の番地を組み合わせています。
 */
import { EQUIPMENT_SYNONYMS } from "@/server/normalization/normalize";

export interface DemoBuilding {
  key: string;
  name: string;
  prefecture: string;
  city: string;
  town: string; // 町域（漢字表記）
  /** 町域以降の番地（例: "1-12-5"）。ATBB ではこれを「1丁目12番5号」形式で表記 */
  block: string;
  station: string;
  line: string;
  walk: number;
  lat: number;
  lng: number;
  type: "マンション" | "アパート";
  structure: "RC" | "SRC" | "S" | "W";
  builtYear: number;
  builtMonth: number;
  floors: number;
  priceFactor: number;
  /** 条丁目形式（札幌）など特殊表記の場合 */
  kanjiTown?: string;
}

export const BUILDINGS: DemoBuilding[] = [
  { key: "jinnan", name: "パークサイド神南", prefecture: "東京都", city: "渋谷区", town: "神南", block: "1-12-5", station: "渋谷", line: "JR山手線", walk: 6, lat: 35.6627, lng: 139.6995, type: "マンション", structure: "RC", builtYear: 2016, builtMonth: 3, floors: 10, priceFactor: 1.6 },
  { key: "sancha", name: "グランエステート三軒茶屋", prefecture: "東京都", city: "世田谷区", town: "三軒茶屋", block: "2-14-8", station: "三軒茶屋", line: "東急田園都市線", walk: 4, lat: 35.6437, lng: 139.6703, type: "マンション", structure: "RC", builtYear: 2019, builtMonth: 9, floors: 8, priceFactor: 1.35 },
  { key: "baba", name: "メゾン高田馬場", prefecture: "東京都", city: "新宿区", town: "高田馬場", block: "3-8-21", station: "高田馬場", line: "JR山手線", walk: 7, lat: 35.7128, lng: 139.7038, type: "マンション", structure: "RC", builtYear: 2008, builtMonth: 2, floors: 6, priceFactor: 1.15 },
  { key: "nakano", name: "中野サンハイツ", prefecture: "東京都", city: "中野区", town: "中野", block: "5-30-2", station: "中野", line: "JR中央線", walk: 8, lat: 35.709, lng: 139.665, type: "アパート", structure: "S", builtYear: 1998, builtMonth: 4, floors: 3, priceFactor: 0.9 },
  { key: "toyosu", name: "ベイフロント豊洲", prefecture: "東京都", city: "江東区", town: "豊洲", block: "4-6-1", station: "豊洲", line: "東京メトロ有楽町線", walk: 3, lat: 35.655, lng: 139.796, type: "マンション", structure: "SRC", builtYear: 2021, builtMonth: 11, floors: 15, priceFactor: 1.55 },
  { key: "koenji", name: "高円寺コーポラス", prefecture: "東京都", city: "杉並区", town: "高円寺南", block: "3-45-11", station: "高円寺", line: "JR中央線", walk: 5, lat: 35.704, lng: 139.65, type: "アパート", structure: "W", builtYear: 1992, builtMonth: 7, floors: 2, priceFactor: 0.75 },
  { key: "oimachi", name: "リバーサイド大井町", prefecture: "東京都", city: "品川区", town: "大井", block: "1-22-4", station: "大井町", line: "JR京浜東北線", walk: 4, lat: 35.6065, lng: 139.73, type: "マンション", structure: "RC", builtYear: 2012, builtMonth: 5, floors: 9, priceFactor: 1.2 },
  { key: "nerima", name: "ルミエール練馬", prefecture: "東京都", city: "練馬区", town: "豊玉北", block: "5-18-3", station: "練馬", line: "西武池袋線", walk: 6, lat: 35.7375, lng: 139.654, type: "マンション", structure: "S", builtYear: 2005, builtMonth: 10, floors: 5, priceFactor: 0.85 },
  { key: "asakusa", name: "浅草リバーテラス", prefecture: "東京都", city: "台東区", town: "浅草", block: "2-9-15", station: "浅草", line: "東京メトロ銀座線", walk: 5, lat: 35.7135, lng: 139.796, type: "マンション", structure: "RC", builtYear: 2018, builtMonth: 2, floors: 11, priceFactor: 1.15 },
  { key: "tsuruya", name: "ヨコハマ鶴屋レジデンス", prefecture: "神奈川県", city: "横浜市神奈川区", town: "鶴屋町", block: "2-21-4", station: "横浜", line: "JR東海道線", walk: 6, lat: 35.469, lng: 139.62, type: "マンション", structure: "RC", builtYear: 2017, builtMonth: 8, floors: 12, priceFactor: 1.2 },
  { key: "kosugi", name: "武蔵小杉テラスコート", prefecture: "神奈川県", city: "川崎市中原区", town: "小杉町", block: "3-26-4", station: "武蔵小杉", line: "東急東横線", walk: 7, lat: 35.5765, lng: 139.6595, type: "マンション", structure: "RC", builtYear: 2014, builtMonth: 3, floors: 7, priceFactor: 1.15 },
  { key: "fujisawa", name: "湘南シーブリーズ藤沢", prefecture: "神奈川県", city: "藤沢市", town: "鵠沼石上", block: "1-6-9", station: "藤沢", line: "JR東海道線", walk: 9, lat: 35.3365, lng: 139.486, type: "アパート", structure: "S", builtYear: 2001, builtMonth: 6, floors: 3, priceFactor: 0.75 },
  { key: "omiya", name: "大宮セントラルヒルズ", prefecture: "埼玉県", city: "さいたま市大宮区", town: "桜木町", block: "2-3-7", station: "大宮", line: "JR京浜東北線", walk: 8, lat: 35.904, lng: 139.621, type: "マンション", structure: "RC", builtYear: 2010, builtMonth: 1, floors: 10, priceFactor: 0.9 },
  { key: "kawaguchi", name: "川口アーバンハイム", prefecture: "埼玉県", city: "川口市", town: "栄町", block: "3-11-2", station: "川口", line: "JR京浜東北線", walk: 5, lat: 35.803, lng: 139.721, type: "マンション", structure: "RC", builtYear: 2003, builtMonth: 9, floors: 8, priceFactor: 0.85 },
  { key: "chiba", name: "千葉富士見レジデンス", prefecture: "千葉県", city: "千葉市中央区", town: "富士見", block: "2-14-1", station: "千葉", line: "JR総武線", walk: 6, lat: 35.6115, lng: 140.115, type: "マンション", structure: "RC", builtYear: 2009, builtMonth: 12, floors: 9, priceFactor: 0.8 },
  { key: "funabashi", name: "ソレイユ船橋", prefecture: "千葉県", city: "船橋市", town: "本町", block: "4-31-6", station: "船橋", line: "JR総武線", walk: 7, lat: 35.699, lng: 139.986, type: "アパート", structure: "S", builtYear: 2013, builtMonth: 4, floors: 3, priceFactor: 0.8 },
  { key: "tenjin", name: "天神橋プレミアム", prefecture: "大阪府", city: "大阪市北区", town: "天神橋", block: "5-7-12", station: "天神橋筋六丁目", line: "大阪メトロ堺筋線", walk: 3, lat: 34.7095, lng: 135.5115, type: "マンション", structure: "RC", builtYear: 2015, builtMonth: 2, floors: 13, priceFactor: 1.0 },
  { key: "senba", name: "南船場アーバンライフ", prefecture: "大阪府", city: "大阪市中央区", town: "南船場", block: "3-10-19", station: "心斎橋", line: "大阪メトロ御堂筋線", walk: 5, lat: 34.6765, lng: 135.5005, type: "マンション", structure: "RC", builtYear: 2019, builtMonth: 6, floors: 14, priceFactor: 1.15 },
  { key: "esaka", name: "江坂グリーンコート", prefecture: "大阪府", city: "吹田市", town: "江坂町", block: "1-16-10", station: "江坂", line: "北大阪急行", walk: 4, lat: 34.759, lng: 135.497, type: "マンション", structure: "RC", builtYear: 2006, builtMonth: 3, floors: 8, priceFactor: 0.85 },
  { key: "sakae", name: "栄パークフロント", prefecture: "愛知県", city: "名古屋市中区", town: "栄", block: "5-18-1", station: "矢場町", line: "名古屋市営地下鉄名城線", walk: 5, lat: 35.164, lng: 136.908, type: "マンション", structure: "RC", builtYear: 2016, builtMonth: 10, floors: 11, priceFactor: 0.95 },
  { key: "imaike", name: "今池スクエア", prefecture: "愛知県", city: "名古屋市千種区", town: "今池", block: "1-8-8", station: "今池", line: "名古屋市営地下鉄東山線", walk: 3, lat: 35.169, lng: 136.933, type: "マンション", structure: "S", builtYear: 2000, builtMonth: 8, floors: 5, priceFactor: 0.7 },
  { key: "daimyo", name: "大名ガーデンテラス", prefecture: "福岡県", city: "福岡市中央区", town: "大名", block: "2-6-11", station: "赤坂", line: "福岡市地下鉄空港線", walk: 6, lat: 33.5895, lng: 130.393, type: "マンション", structure: "RC", builtYear: 2018, builtMonth: 3, floors: 10, priceFactor: 0.85 },
  { key: "hakata", name: "博多ステーションレジデンス", prefecture: "福岡県", city: "福岡市博多区", town: "博多駅南", block: "3-5-20", station: "博多", line: "JR鹿児島本線", walk: 9, lat: 33.583, lng: 130.423, type: "マンション", structure: "RC", builtYear: 2011, builtMonth: 7, floors: 12, priceFactor: 0.8 },
  { key: "sapporo", name: "ノースプレイス札幌", prefecture: "北海道", city: "札幌市北区", town: "北18条西", kanjiTown: "北十八条西", block: "4-1-5", station: "北18条", line: "札幌市営地下鉄南北線", walk: 2, lat: 43.087, lng: 141.345, type: "マンション", structure: "RC", builtYear: 2007, builtMonth: 11, floors: 7, priceFactor: 0.6 },
  { key: "sendai", name: "一番町ガーデン仙台", prefecture: "宮城県", city: "仙台市青葉区", town: "一番町", block: "2-5-3", station: "青葉通一番町", line: "仙台市地下鉄東西線", walk: 3, lat: 38.259, lng: 140.874, type: "マンション", structure: "RC", builtYear: 2017, builtMonth: 4, floors: 12, priceFactor: 0.75 },
];

const PLAN_BASE: Record<string, { rent: number; area: number }> = {
  "1R": { rent: 64000, area: 19.5 },
  "1K": { rent: 72000, area: 23.2 },
  "1DK": { rent: 76000, area: 29.8 },
  "1LDK": { rent: 102000, area: 38.4 },
  "2DK": { rent: 92000, area: 42.1 },
  "2LDK": { rent: 138000, area: 55.6 },
  "3LDK": { rent: 172000, area: 68.3 },
};

const PLAN_KEYS = Object.keys(PLAN_BASE);

/** 決定的な疑似乱数（mulberry32） */
export function createRng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min: number, max: number) => Math.floor(next() * (max - min + 1)) + min,
    pick: <T>(items: readonly T[]) => items[Math.floor(next() * items.length)],
    chance: (p: number) => next() < p,
    shuffle: <T>(items: T[]) => {
      const arr = [...items];
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    },
  };
}
export type Rng = ReturnType<typeof createRng>;

/** 物件（部屋）の真のデータ。ここから各プラットフォーム形式の生データを生成します */
export interface DemoRoom {
  building: DemoBuilding;
  roomNumber: string;
  floor: number;
  floorPlan: string;
  area: number;
  rent: number;
  managementFee: number;
  depositMonths: number;
  keyMoneyMonths: number;
  equipment: string[];
  availableNote: string | null;
  availableDate: string | null; // YYYY-MM-DD
  imageSet: { url: string; caption: string; kind: string }[];
  comment: string;
  managementCode: string;
}

const EQUIPMENT_POOL = [
  "エアコン", "バス・トイレ別", "室内洗濯機置場", "オートロック", "宅配ボックス", "TVモニター付インターホン",
  "独立洗面台", "追い焚き機能", "浴室乾燥機", "温水洗浄便座", "システムキッチン", "2口コンロ", "フローリング",
  "インターネット無料", "ペット相談可", "駐輪場", "エレベーター", "角部屋", "南向き", "24時間ゴミ出し可",
  "ウォークインクローゼット", "床暖房",
];

const COMMENTS = [
  "日当たりと通風に配慮した間取りです。周辺にはスーパーやコンビニがあり生活に便利です。",
  "落ち着いた住宅街に位置しています。収納スペースが充実しています。",
  "駅からのアクセスが良好で、通勤・通学に便利な立地です。",
  "室内はリフォーム済みです。内見のご予約を受け付けております。",
  "周辺に公園や商店街があり、暮らしやすい環境です。",
  "管理体制が整った建物で、共用部も清潔に保たれています。",
];

const IMAGE_KINDS: { kind: string; caption: string; count: number }[] = [
  { kind: "exterior", caption: "外観", count: 6 },
  { kind: "living", caption: "居室", count: 4 },
  { kind: "kitchen", caption: "キッチン", count: 3 },
  { kind: "bath", caption: "バスルーム", count: 2 },
  { kind: "bedroom", caption: "洋室", count: 2 },
  { kind: "view", caption: "眺望", count: 2 },
];

function roundTo(value: number, step: number) {
  return Math.round(value / step) * step;
}

export function generateRoom(building: DemoBuilding, rng: Rng, opts: { floorPlan?: string; floor?: number; roomIndex?: number; imageCount?: number } = {}): DemoRoom {
  const plan = opts.floorPlan ?? (building.type === "アパート" ? rng.pick(["1R", "1K", "1K", "1DK", "2DK"]) : rng.pick(PLAN_KEYS));
  const base = PLAN_BASE[plan];
  const floor = opts.floor ?? rng.int(1, Math.max(1, building.floors));
  const roomIdx = opts.roomIndex ?? rng.int(1, 6);
  const roomNumber = `${floor}${String(roomIdx).padStart(2, "0")}`;
  const age = 2026 - building.builtYear;
  const ageFactor = Math.max(0.85, 1 - age * 0.005);
  const floorFactor = 1 + Math.min(floor, 12) * 0.006;
  const rent = roundTo(base.rent * building.priceFactor * ageFactor * floorFactor * (0.95 + rng.next() * 0.1), 1000);
  const area = Math.round((base.area * (0.9 + rng.next() * 0.2)) * 100) / 100;
  const mgmt = roundTo(rent * (0.04 + rng.next() * 0.06), 1000);

  const eq = new Set<string>(["エアコン", "フローリング"]);
  if (building.type === "マンション") {
    eq.add("バス・トイレ別").add("室内洗濯機置場");
    if (building.builtYear >= 2005) eq.add("オートロック").add("TVモニター付インターホン");
    if (building.builtYear >= 2012) eq.add("宅配ボックス").add("独立洗面台").add("温水洗浄便座");
    if (building.floors >= 6) eq.add("エレベーター");
  }
  for (const item of rng.shuffle(EQUIPMENT_POOL).slice(0, rng.int(2, 5))) eq.add(item);
  if (floor < 2) eq.delete("2階以上");

  const imageCount = opts.imageCount ?? rng.int(3, 6);
  const imageSet: DemoRoom["imageSet"] = [];
  const kinds = ["exterior", "living", "kitchen", "bath", "bedroom", "view"];
  for (let i = 0; i < imageCount; i++) {
    const kind = IMAGE_KINDS.find((k) => k.kind === kinds[i % kinds.length])!;
    const variant = (Math.abs(hash(building.key)) + i + roomIdx) % kind.count + 1;
    imageSet.push({ url: `/demo-images/${kind.kind}-${variant}.svg`, caption: kind.caption, kind: kind.kind });
  }

  const immediate = rng.chance(0.55);
  const month = rng.int(1, 3);
  return {
    building,
    roomNumber,
    floor,
    floorPlan: plan,
    area,
    rent,
    managementFee: mgmt,
    depositMonths: rng.pick([0, 1, 1, 1, 2]),
    keyMoneyMonths: rng.pick([0, 0, 1, 1]),
    equipment: [...eq],
    availableNote: immediate ? "即入居可" : null,
    availableDate: immediate ? null : `2027-${String(month).padStart(2, "0")}-${rng.pick(["01", "10", "20"])}`,
    imageSet,
    comment: rng.pick(COMMENTS),
    managementCode: `KM-${building.key.slice(0, 3).toUpperCase()}-${roomNumber}`,
  };
}

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return h;
}

// ---------------------------------------------------------------------
// プラットフォーム固有の生データ形式
// ---------------------------------------------------------------------

const ZEN_DIGITS = "０１２３４５６７８９";
function toZenkaku(s: string) {
  return s.replace(/[0-9]/g, (d) => ZEN_DIGITS[Number(d)]).replace(/-/g, "－");
}

const STRUCTURE_ATBB: Record<DemoBuilding["structure"], string> = { RC: "RC造", SRC: "SRC造", S: "鉄骨造", W: "木造" };
const STRUCTURE_ITANDI: Record<DemoBuilding["structure"], string> = { RC: "reinforced_concrete", SRC: "steel_reinforced_concrete", S: "steel", W: "wood" };

/** ATBB 形式（日本語項目名・文字列表記・全角混在） */
export interface AtbbRaw {
  bukkenNo: string;
  kanriNo: string | null;
  tatemonoMei: string;
  heyaNo: string;
  shozaichi: string;
  ensen: string;
  eki: string;
  toho: string;
  chinryo: string;
  kanrihi: string;
  shikikin: string;
  reikin: string;
  madori: string;
  menseki: string;
  shubetsu: string;
  kozo: string;
  chikunen: string;
  kaisu: string;
  nyukyo: string;
  setsubi: string;
  biko: string;
  gazo: { url: string; setsumei: string }[];
  ido: number;
  keido: number;
  koshinbi: string;
}

export function toAtbbRaw(room: DemoRoom, externalId: string, rng: Rng): AtbbRaw {
  const b = room.building;
  const [c, ban, go] = b.block.split("-");
  const town = b.kanjiTown ?? b.town;
  const useZenkaku = rng.chance(0.6);
  const blockText = b.kanjiTown ? `${c}丁目${ban}-${go}` : `${c}丁目${ban}番${go}号`;
  const address = `${b.prefecture}${b.city}${town}${useZenkaku ? toZenkaku(blockText) : blockText}`;
  const man = room.rent / 10000;
  const eqText = room.equipment
    .map((e) => (EQUIPMENT_SYNONYMS[e] ? EQUIPMENT_SYNONYMS[e][Math.min(1, EQUIPMENT_SYNONYMS[e].length - 2)] ?? e : e))
    .join("／");
  return {
    bukkenNo: externalId,
    kanriNo: rng.chance(0.8) ? room.managementCode : null,
    tatemonoMei: rng.chance(0.3) && b.builtYear >= 2021 ? `${b.name}（築浅）` : b.name,
    heyaNo: `${useZenkaku ? toZenkaku(room.roomNumber) : room.roomNumber}号室`,
    shozaichi: address,
    ensen: b.line,
    eki: `${b.station}駅`,
    toho: `徒歩${b.walk}分`,
    chinryo: `${Number.isInteger(man) ? man : man.toFixed(1)}万円`,
    kanrihi: room.managementFee > 0 ? `${room.managementFee.toLocaleString("ja-JP")}円` : "なし",
    shikikin: room.depositMonths > 0 ? `${room.depositMonths}ヶ月` : "なし",
    reikin: room.keyMoneyMonths > 0 ? `${room.keyMoneyMonths}ヶ月` : "なし",
    madori: useZenkaku ? room.floorPlan.replace(/[0-9]/g, (d) => ZEN_DIGITS[Number(d)]).replace(/[A-Z]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) + 0xfee0)) : room.floorPlan,
    menseki: `${room.area.toFixed(2)}㎡`,
    shubetsu: b.type,
    kozo: STRUCTURE_ATBB[b.structure],
    chikunen: `${b.builtYear}年${b.builtMonth}月`,
    kaisu: `${room.floor}階/${b.floors}階建`,
    nyukyo: room.availableNote ?? `${room.availableDate!.slice(0, 4)}年${Number(room.availableDate!.slice(5, 7))}月${Number(room.availableDate!.slice(8, 10)) <= 10 ? "上旬" : Number(room.availableDate!.slice(8, 10)) <= 20 ? "中旬" : "下旬"}`,
    setsubi: eqText,
    biko: room.comment,
    gazo: room.imageSet.map((i) => ({ url: i.url, setsumei: i.caption })),
    ido: b.lat + rng.next() * 0.0004,
    keido: b.lng + rng.next() * 0.0004,
    koshinbi: "",
  };
}

/** ITANDI BB 形式（JSON API 風・数値型・英語コード） */
export interface ItandiRaw {
  id: string;
  management_code: string | null;
  building: { name: string; type: "mansion" | "apartment"; structure: string; built_at: string; floors: number };
  room: { number: string; floor: number; layout: string; area_m2: number };
  address: { prefecture: string; city: string; line: string };
  location: { lat: number; lng: number };
  access: { line: string; station: string; walk_min: number }[];
  price: { rent: number; management_fee: number; deposit: number; key_money: number };
  move_in: string;
  features: string[];
  comment: string;
  photos: { src: string; label: string }[];
  updated_at: string;
}

export function toItandiRaw(room: DemoRoom, externalId: string, rng: Rng): ItandiRaw {
  const b = room.building;
  const features = room.equipment.map((e) => {
    const aliases = EQUIPMENT_SYNONYMS[e];
    return aliases ? aliases[aliases.length - 1] : e;
  });
  return {
    id: externalId,
    management_code: rng.chance(0.8) ? room.managementCode : null,
    building: {
      name: rng.chance(0.4) ? b.name.replace(/([ァ-ヶー]+)(?=[一-龥])/, "$1 ") : b.name,
      type: b.type === "マンション" ? "mansion" : "apartment",
      structure: STRUCTURE_ITANDI[b.structure],
      built_at: `${b.builtYear}-${String(b.builtMonth).padStart(2, "0")}`,
      floors: b.floors,
    },
    room: { number: room.roomNumber, floor: room.floor, layout: room.floorPlan, area_m2: room.area },
    address: { prefecture: b.prefecture, city: b.city, line: `${b.town}${b.block}` },
    location: { lat: b.lat + rng.next() * 0.0004, lng: b.lng + rng.next() * 0.0004 },
    access: [{ line: b.line, station: b.station, walk_min: b.walk }],
    price: {
      rent: room.rent,
      management_fee: room.managementFee,
      deposit: room.rent * room.depositMonths,
      key_money: room.rent * room.keyMoneyMonths,
    },
    move_in: room.availableNote ? "immediate" : room.availableDate!,
    features,
    comment: room.comment,
    photos: room.imageSet.map((i) => ({ src: i.url, label: i.caption })),
    updated_at: "",
  };
}

export interface DemoPoolRecord {
  source: "ATBB" | "ITANDI";
  externalId: string;
  raw: AtbbRaw | ItandiRaw;
}

/**
 * デモ用の模擬プラットフォームデータ一式を生成します。
 *  - ATBB / ITANDI BB それぞれの物件
 *  - 両方に掲載されている物件（表記が異なる重複）
 *  - 同じ建物・同じ階・同じ間取りの別部屋（中程度の重複候補 → 別物件）
 *  - 画像のない物件（投稿時の検証エラー確認用）
 */
export function generateDemoPool(seed = 20261205, sizes = { atbb: 44, itandi: 34, shared: 7 }): DemoPoolRecord[] {
  const rng = createRng(seed);
  const records: DemoPoolRecord[] = [];
  const used = new Set<string>();
  let atbbSeq = 100230;
  let itandiSeq = 58210;
  const nextAtbbId = () => `AT-${(atbbSeq += rng.int(1, 9))}`;
  const nextItandiId = () => `it_${itandiSeq++ * 3 + rng.int(0, 2)}`;

  const makeRoom = (b: DemoBuilding, opts: Parameters<typeof generateRoom>[2] = {}) => {
    for (let i = 0; i < 20; i++) {
      const room = generateRoom(b, rng, opts);
      const key = `${b.key}-${room.roomNumber}`;
      if (!used.has(key)) {
        used.add(key);
        return room;
      }
      opts = { ...opts, roomIndex: undefined };
    }
    throw new Error("could not allocate unique room");
  };

  const buildings = rng.shuffle(BUILDINGS);
  let bi = 0;
  const nextBuilding = () => buildings[bi++ % buildings.length];

  // 両方に掲載される物件（クロス掲載）
  const shared: DemoRoom[] = [];
  for (let i = 0; i < sizes.shared; i++) shared.push(makeRoom(nextBuilding()));

  // 同一建物・同一階・同一間取りの別部屋（MEDIUM 候補）
  const twinBuilding = BUILDINGS.find((b) => b.key === "baba")!;
  const sibA = makeRoom(twinBuilding, { floorPlan: "1K", floor: 3, roomIndex: 2 });
  const sibB = makeRoom(twinBuilding, { floorPlan: "1K", floor: 3, roomIndex: 3 });

  const atbbRooms: DemoRoom[] = [sibA];
  const itandiRooms: DemoRoom[] = [sibB];
  while (atbbRooms.length < sizes.atbb - sizes.shared) atbbRooms.push(makeRoom(nextBuilding()));
  while (itandiRooms.length < sizes.itandi - sizes.shared) itandiRooms.push(makeRoom(nextBuilding()));

  // 画像なし物件（投稿時の検証エラーのデモ）
  atbbRooms[5] = { ...atbbRooms[5], imageSet: [] };

  const atbbAll = [...shared.slice(0, 4), ...atbbRooms, ...shared.slice(4)];
  const itandiAll = [...shared.slice(0, 4), ...itandiRooms, ...shared.slice(4)];

  for (const room of atbbAll) {
    const id = nextAtbbId();
    records.push({ source: "ATBB", externalId: id, raw: toAtbbRaw(room, id, rng) });
  }
  for (const room of itandiAll) {
    const id = nextItandiId();
    records.push({ source: "ITANDI", externalId: id, raw: toItandiRaw(room, id, rng) });
  }
  return records;
}
