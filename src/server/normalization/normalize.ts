/**
 * 物件データ正規化サービス。
 * プラットフォームごとに表記が異なる住所・金額・間取り・建物名・部屋番号・設備・築年月を
 * 共通の内部形式に変換します。すべて副作用のない純粋関数です。
 */

export const PREFECTURES = [
  "北海道", "青森県", "岩手県", "宮城県", "秋田県", "山形県", "福島県", "茨城県", "栃木県", "群馬県",
  "埼玉県", "千葉県", "東京都", "神奈川県", "新潟県", "富山県", "石川県", "福井県", "山梨県", "長野県",
  "岐阜県", "静岡県", "愛知県", "三重県", "滋賀県", "京都府", "大阪府", "兵庫県", "奈良県", "和歌山県",
  "鳥取県", "島根県", "岡山県", "広島県", "山口県", "徳島県", "香川県", "愛媛県", "高知県", "福岡県",
  "佐賀県", "長崎県", "熊本県", "大分県", "宮崎県", "鹿児島県", "沖縄県",
];

/** 都道府県が省略された住所を補完するための主要市区町村 */
const CITY_TO_PREFECTURE: Record<string, string> = {
  札幌市: "北海道", 仙台市: "宮城県", さいたま市: "埼玉県", 川口市: "埼玉県", 千葉市: "千葉県", 船橋市: "千葉県",
  横浜市: "神奈川県", 川崎市: "神奈川県", 藤沢市: "神奈川県", 名古屋市: "愛知県", 大阪市: "大阪府", 吹田市: "大阪府",
  神戸市: "兵庫県", 福岡市: "福岡県", 京都市: "京都府",
  千代田区: "東京都", 中央区: "東京都", 港区: "東京都", 新宿区: "東京都", 文京区: "東京都", 台東区: "東京都",
  墨田区: "東京都", 江東区: "東京都", 品川区: "東京都", 目黒区: "東京都", 大田区: "東京都", 世田谷区: "東京都",
  渋谷区: "東京都", 中野区: "東京都", 杉並区: "東京都", 豊島区: "東京都", 北区: "東京都", 荒川区: "東京都",
  板橋区: "東京都", 練馬区: "東京都", 足立区: "東京都", 葛飾区: "東京都", 江戸川区: "東京都",
};

const KANJI_DIGITS: Record<string, number> = { 〇: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };

/** 全角英数字・記号を半角へ（NFKC）し、各種ハイフン・空白を統一 */
export function toHalfWidth(input: string): string {
  return input
    .normalize("NFKC")
    .replace(/[‐‑‒–—―ー−－ｰ]/g, (ch, offset: number, str: string) => {
      // カタカナの長音「ー」は前の文字がカタカナの場合のみ維持
      if (ch === "ー" || ch === "ｰ") {
        const prev = str[offset - 1] ?? "";
        if (/[ァ-ヶ]/.test(prev)) return "ー";
      }
      return "-";
    })
    .replace(/　/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** 漢数字（一〜九十九程度）をアラビア数字へ */
export function kanjiToNumber(kanji: string): number | null {
  if (/^\d+$/.test(kanji)) return Number(kanji);
  if (!/^[〇一二三四五六七八九十百]+$/.test(kanji)) return null;
  let total = 0;
  let current = 0;
  for (const ch of kanji) {
    if (ch === "百") {
      total += (current || 1) * 100;
      current = 0;
    } else if (ch === "十") {
      total += (current || 1) * 10;
      current = 0;
    } else {
      current = current * 10 + KANJI_DIGITS[ch];
    }
  }
  return total + current;
}

export interface NormalizedAddress {
  prefecture: string;
  city: string;
  street: string;
  /** 比較用の正規化済み住所（例: 東京都渋谷区神南1-12-5） */
  normalized: string;
  /** 公開用の住所（番地を含まない。例: 東京都渋谷区神南） */
  publicArea: string;
  /** 町域（例: 神南） */
  town: string;
}

/**
 * 住所を正規化します。
 *  - 「東京都渋谷区神南１丁目１２番５号」→ 東京都 / 渋谷区 / 神南1-12-5
 *  - 「渋谷区神南1-12-5」→ 都道府県を補完
 *  - 「札幌市北区北十八条西4丁目1-5」→ 北18条西4-1-5
 */
export function normalizeAddress(input: string, hint?: { prefecture?: string; city?: string }): NormalizedAddress {
  let s = toHalfWidth(input).replace(/\s/g, "");

  let prefecture = hint?.prefecture ? toHalfWidth(hint.prefecture) : "";
  const prefMatch = PREFECTURES.find((p) => s.startsWith(p));
  if (prefMatch) {
    prefecture = prefMatch;
    s = s.slice(prefMatch.length);
  }

  let city = hint?.city ? toHalfWidth(hint.city).replace(/\s/g, "") : "";
  if (city) {
    // 市区町村が別項目で与えられた場合、住所文字列からは推測しない（「栄町」等の町域を市区町村と誤認しないため）
    if (s.startsWith(city)) s = s.slice(city.length);
  } else {
    // 政令市の区（例: 横浜市神奈川区）→ 市区町村の順に解決
    const m = s.match(/^(.+?市.+?区|.+?[市区町村])/);
    if (m) {
      city = m[1];
      s = s.slice(m[1].length);
    }
  }
  if (!prefecture) {
    const base = city.match(/^(.+?市)/)?.[1] ?? city;
    prefecture = CITY_TO_PREFECTURE[base] ?? CITY_TO_PREFECTURE[city] ?? "";
  }

  // 漢数字 + 条 / 丁目（「一番町」のような固有の町名は変換しない）
  s = s.replace(/([〇一二三四五六七八九十百]+)(条|丁目)/g, (_m, k: string, unit: string) => `${kanjiToNumber(k) ?? k}${unit}`);
  // 丁目・番地・番・号 → ハイフン
  s = s
    .replace(/(\d+)丁目/g, "$1-")
    .replace(/(\d+)番地の?/g, "$1-")
    .replace(/(\d+)番(?!町)/g, "$1-")
    .replace(/(\d+)号/g, "$1")
    .replace(/の(\d)/g, "-$1")
    .replace(/-+/g, "-")
    .replace(/-$/, "");

  const street = s;
  const town = street.replace(/[\d-].*$/, "") || street;
  // 条丁目形式（北18条西4-1-5）の町域
  const jouTown = street.match(/^(.*?\d+条[東西南北]?)/)?.[1];
  const area = jouTown ?? town;

  return {
    prefecture,
    city,
    street,
    normalized: `${prefecture}${city}${street}`,
    publicArea: `${prefecture}${city}${area.replace(/\d+$/, "")}`,
    town: area,
  };
}

/**
 * 金額を円単位の整数に正規化します。
 *  "8.5万円" → 85000 / "85,000円" → 85000 / "なし" → 0 / "1ヶ月" (rent=85000) → 85000
 */
export function normalizeMoney(input: string | number | null | undefined, rent?: number): number {
  if (input === null || input === undefined) return 0;
  if (typeof input === "number") return Math.max(0, Math.round(input));
  const s = toHalfWidth(input).replace(/[,\s]/g, "");
  if (s === "" || /^(なし|無|無し|-|0円?|ゼロ)$/.test(s)) return 0;
  const months = s.match(/^([\d.]+)(ヶ月|ケ月|カ月|か月|ヵ月|ヵげつ|ヶ|月分)$/);
  if (months) {
    if (rent === undefined) throw new Error(`賃料が不明なため「${input}」を金額に変換できません`);
    return Math.round(Number(months[1]) * rent);
  }
  const man = s.match(/^([\d.]+)万(\d+)?円?$/);
  if (man) return Math.round(Number(man[1]) * 10000 + (man[2] ? Number(man[2]) : 0));
  const yen = s.match(/^([\d.]+)円?$/);
  if (yen) return Math.round(Number(yen[1]));
  throw new Error(`金額の形式を解釈できません: ${input}`);
}

/** 間取りの正規化: "１ＬＤＫ" → "1LDK" / "ワンルーム" → "1R" / "2SLDK" → "2SLDK" */
export function normalizeFloorPlan(input: string): string {
  const s = toHalfWidth(input).toUpperCase().replace(/\s/g, "");
  if (/^(ワンルーム|1ROOM|ONEROOM|STUDIO)$/.test(s)) return "1R";
  const m = s.match(/^(\d)\+?(S)?(L?D?K|R)$/);
  if (m) return `${m[1]}${m[2] ?? ""}${m[3]}`;
  const loose = s.match(/(\d)\s*(S?)(LDK|DK|K|R)/);
  if (loose) return `${loose[1]}${loose[2]}${loose[3]}`;
  return s;
}

/** 建物名の正規化（比較用キー）: 全角/半角・空白・括弧書き・建物種別接尾辞を除去 */
export function normalizeBuildingName(input: string): string {
  return toHalfWidth(input)
    .replace(/[（(【\[].*?[）)】\]]/g, "")
    .replace(/[\s・･·]/g, "")
    .replace(/(新築|築浅)$/, "")
    .toLowerCase()
    .trim();
}

/** 表示用の建物名（空白・括弧書きの整理のみ） */
export function cleanBuildingName(input: string): string {
  return toHalfWidth(input).replace(/[（(【\[](新築|築浅|募集中)[）)】\]]/g, "").trim();
}

/** 部屋番号の正規化: "２０３号室" → "203" / "B-1" → "B1" */
export function normalizeRoomNumber(input: string | null | undefined): string | null {
  if (!input) return null;
  const s = toHalfWidth(input).replace(/(号室|号|室)$/g, "").replace(/[\s-]/g, "").toUpperCase();
  return s || null;
}

/** 設備名の表記ゆれを統一するための辞書（正規名 → 別表記） */
export const EQUIPMENT_SYNONYMS: Record<string, string[]> = {
  エアコン: ["エアコン", "冷暖房", "冷暖房完備", "エアコン付", "冷暖房エアコン", "air_conditioner"],
  "バス・トイレ別": ["バス・トイレ別", "バストイレ別", "BT別", "バス・トイレ別々", "separate_bath_toilet"],
  室内洗濯機置場: ["室内洗濯機置場", "室内洗濯機置き場", "洗濯機置場（室内）", "室内洗濯置", "indoor_laundry"],
  オートロック: ["オートロック", "オートロック付", "auto_lock"],
  宅配ボックス: ["宅配ボックス", "宅配BOX", "宅配ロッカー", "delivery_box"],
  TVモニター付インターホン: ["TVモニター付インターホン", "モニター付インターホン", "TVモニタ付きインターホン", "TVドアホン", "video_intercom"],
  独立洗面台: ["独立洗面台", "洗面所独立", "シャンプードレッサー", "独立洗面化粧台", "separate_washbasin"],
  追い焚き機能: ["追い焚き機能", "追焚機能", "追い焚き", "追焚", "reheating_bath"],
  浴室乾燥機: ["浴室乾燥機", "浴室換気乾燥機", "浴室暖房乾燥機", "bathroom_dryer"],
  温水洗浄便座: ["温水洗浄便座", "ウォシュレット", "シャワートイレ", "warm_toilet_seat"],
  システムキッチン: ["システムキッチン", "system_kitchen"],
  "2口コンロ": ["2口コンロ", "ガスコンロ2口", "コンロ2口", "2口ガスコンロ", "two_burner_stove"],
  IHコンロ: ["IHコンロ", "IHクッキングヒーター", "ih_stove"],
  フローリング: ["フローリング", "flooring"],
  インターネット無料: ["インターネット無料", "ネット無料", "インターネット使用料無料", "free_internet"],
  ペット相談可: ["ペット相談可", "ペット可", "ペット相談", "pets_negotiable"],
  駐輪場: ["駐輪場", "駐輪場あり", "bicycle_parking"],
  エレベーター: ["エレベーター", "エレベータ", "EV", "elevator"],
  角部屋: ["角部屋", "角住戸", "corner_room"],
  南向き: ["南向き", "南向", "主要採光面南", "south_facing"],
  "24時間ゴミ出し可": ["24時間ゴミ出し可", "敷地内ゴミ置場", "24時間ゴミ出しOK", "garbage_24h"],
  ウォークインクローゼット: ["ウォークインクローゼット", "WIC", "ウォークインCL", "walk_in_closet"],
  床暖房: ["床暖房", "floor_heating"],
  "2階以上": ["2階以上", "2階以上の住戸", "second_floor_or_above"],
};

const EQUIPMENT_LOOKUP = new Map<string, string>();
for (const [canonical, aliases] of Object.entries(EQUIPMENT_SYNONYMS)) {
  for (const alias of aliases) EQUIPMENT_LOOKUP.set(toHalfWidth(alias).toLowerCase().replace(/\s/g, ""), canonical);
}

export function normalizeEquipmentItem(item: string): string {
  const key = toHalfWidth(item).toLowerCase().replace(/\s/g, "");
  return EQUIPMENT_LOOKUP.get(key) ?? toHalfWidth(item);
}

/** 設備一覧を正規化（区切り文字の分割・表記統一・重複除去・並び順の安定化） */
export function normalizeEquipment(input: string | string[] | null | undefined): string[] {
  if (!input) return [];
  const items = Array.isArray(input) ? input : input.split(/[／/、,，・\n]|\s{2,}/);
  // 「バス・トイレ別」のように中黒を含む設備名を分割しないよう、文字列入力は先に辞書照合
  const joined = Array.isArray(input) ? null : toHalfWidth(input);
  const result = new Set<string>();
  if (joined) {
    for (const [canonical, aliases] of Object.entries(EQUIPMENT_SYNONYMS)) {
      if (aliases.some((a) => a.includes("・") && joined.includes(a))) result.add(canonical);
    }
  }
  for (const raw of items) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const n = normalizeEquipmentItem(trimmed);
    if (EQUIPMENT_SYNONYMS[n]) result.add(n);
    else if (!/^(バス|トイレ別|トイレ|別)$/.test(trimmed)) result.add(n);
  }
  const order = Object.keys(EQUIPMENT_SYNONYMS);
  return [...result].sort((a, b) => {
    const ia = order.indexOf(a);
    const ib = order.indexOf(b);
    return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib) || a.localeCompare(b, "ja");
  });
}

const ERAS: { name: string; start: number }[] = [
  { name: "令和", start: 2019 },
  { name: "平成", start: 1989 },
  { name: "昭和", start: 1926 },
];

/**
 * 築年月の正規化: "2015年3月" / "2015-03" / "平成27年3月" / "築8年"（基準年から逆算）
 */
export function normalizeConstructionDate(
  input: string | null | undefined,
  referenceYear = new Date().getFullYear(),
): { year: number | null; month: number | null } {
  if (!input) return { year: null, month: null };
  const s = toHalfWidth(input).replace(/\s/g, "");
  for (const era of ERAS) {
    const m = s.match(new RegExp(`${era.name}(元|\\d+)年(?:(\\d+)月)?`));
    if (m) {
      const y = m[1] === "元" ? 1 : Number(m[1]);
      return { year: era.start + y - 1, month: m[2] ? Number(m[2]) : null };
    }
  }
  const iso = s.match(/^(\d{4})[-/年.](\d{1,2})/);
  if (iso) return { year: Number(iso[1]), month: Number(iso[2]) };
  const yearOnly = s.match(/^(\d{4})年?/);
  if (yearOnly) return { year: Number(yearOnly[1]), month: null };
  const age = s.match(/築(\d+)年/);
  if (age) return { year: referenceYear - Number(age[1]), month: null };
  if (/新築/.test(s)) return { year: referenceYear, month: null };
  return { year: null, month: null };
}

/** "徒歩5分" / "歩5分" / 5 → 5 */
export function normalizeWalkingMinutes(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  if (typeof input === "number") return input;
  const m = toHalfWidth(input).match(/(\d+)\s*分/);
  return m ? Number(m[1]) : null;
}

/** "35.20㎡" / "35.2m2" → 35.2 */
export function normalizeArea(input: string | number): number {
  if (typeof input === "number") return Math.round(input * 100) / 100;
  const m = toHalfWidth(input).match(/([\d.]+)/);
  if (!m) throw new Error(`専有面積の形式を解釈できません: ${input}`);
  return Math.round(Number(m[1]) * 100) / 100;
}

/** "3階/10階建" → { floor: 3, buildingFloors: 10 } / "地下1階" → -1 */
export function normalizeFloors(input: string | null | undefined): { floor: number | null; buildingFloors: number | null } {
  if (!input) return { floor: null, buildingFloors: null };
  const s = toHalfWidth(input);
  const floorMatch = s.match(/(地下)?(\d+)階(?!建)/);
  const totalMatch = s.match(/(\d+)階建/);
  return {
    floor: floorMatch ? Number(floorMatch[2]) * (floorMatch[1] ? -1 : 1) : null,
    buildingFloors: totalMatch ? Number(totalMatch[1]) : null,
  };
}

/** 駅名の正規化（末尾の「駅」を除去） */
export function normalizeStation(input: string | null | undefined): string | null {
  if (!input) return null;
  return toHalfWidth(input).replace(/駅$/, "").trim() || null;
}

/** 建物構造の表記統一 */
export function normalizeStructure(input: string | null | undefined): string | null {
  if (!input) return null;
  const s = toHalfWidth(input);
  if (/SRC|鉄骨鉄筋/.test(s)) return "鉄骨鉄筋コンクリート造（SRC）";
  if (/RC|鉄筋コンクリート/.test(s)) return "鉄筋コンクリート造（RC）";
  if (/軽量鉄骨/.test(s)) return "軽量鉄骨造";
  if (/鉄骨|S造|steel/i.test(s)) return "鉄骨造";
  if (/木造|wood/i.test(s)) return "木造";
  return s;
}

/** 建物種別の表記統一 */
export function normalizeBuildingType(input: string | null | undefined): string {
  if (!input) return "その他";
  const s = toHalfWidth(input).toLowerCase();
  if (/マンション|mansion|condo/.test(s)) return "マンション";
  if (/アパート|apartment/.test(s)) return "アパート";
  if (/一戸建|戸建|house/.test(s)) return "一戸建て";
  if (/テラス|terrace/.test(s)) return "テラスハウス";
  return toHalfWidth(input);
}

/** 入居可能日: "即入居可" / "2027年1月上旬" / "2027-01-10" */
export function normalizeAvailableDate(input: string | null | undefined): { date: Date | null; note: string | null } {
  if (!input) return { date: null, note: null };
  const s = toHalfWidth(input).trim();
  if (/即|immediate|相談/.test(s)) return { date: null, note: /相談/.test(s) ? "相談" : "即入居可" };
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return { date: new Date(`${iso[1]}-${iso[2]}-${iso[3]}T00:00:00+09:00`), note: null };
  const ym = s.match(/(\d{4})年(\d{1,2})月(上旬|中旬|下旬|(\d{1,2})日)?/);
  if (ym) {
    const day = ym[4] ? Number(ym[4]) : ym[3] === "中旬" ? 15 : ym[3] === "下旬" ? 25 : 1;
    const date = new Date(`${ym[1]}-${String(ym[2]).padStart(2, "0")}-${String(day).padStart(2, "0")}T00:00:00+09:00`);
    return { date, note: ym[3] && !ym[4] ? `${ym[1]}年${ym[2]}月${ym[3]}` : null };
  }
  return { date: null, note: s };
}

const ALLOWED_IMAGE_HOSTS = (process.env.ALLOWED_IMAGE_HOSTS ?? "").split(",").map((h) => h.trim()).filter(Boolean);

/**
 * 画像URLの安全性チェック。ローカルのデモ画像、または許可されたホストの https URL のみ受け付けます。
 */
export function isSafeImageUrl(url: string): boolean {
  if (/^\/demo-images\/[a-z0-9-]+\.svg$/.test(url)) return true;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return false;
    if (!/\.(jpe?g|png|webp|avif)$/i.test(u.pathname)) return false;
    return ALLOWED_IMAGE_HOSTS.includes(u.hostname);
  } catch {
    return false;
  }
}
