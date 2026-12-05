import { describe, expect, it } from "vitest";
import {
  isSafeImageUrl,
  kanjiToNumber,
  normalizeAddress,
  normalizeArea,
  normalizeAvailableDate,
  normalizeConstructionDate,
  normalizeEquipment,
  normalizeFloorPlan,
  normalizeFloors,
  normalizeMoney,
  normalizeRoomNumber,
  normalizeStation,
  normalizeStructure,
  normalizeWalkingMinutes,
  toHalfWidth,
} from "@/server/normalization/normalize";

describe("文字種の正規化", () => {
  it("全角英数字・全角スペースを半角に変換する", () => {
    expect(toHalfWidth("ＡＢＣ１２３　テスト")).toBe("ABC123 テスト");
  });
  it("漢数字を数値に変換する", () => {
    expect(kanjiToNumber("二十三")).toBe(23);
    expect(kanjiToNumber("百五")).toBe(105);
  });
});

describe("住所の正規化", () => {
  it("丁目・番・号を数字表記に統一し、公開用の地域名を分離する", () => {
    const a = normalizeAddress("東京都新宿区高田馬場三丁目８番２１号");
    expect(a.prefecture).toBe("東京都");
    expect(a.city).toBe("新宿区");
    expect(a.street).toBe("高田馬場3-8-21");
    expect(a.publicArea).toBe("東京都新宿区高田馬場");
  });
  it("条・丁目を含む札幌の住所を扱える", () => {
    expect(normalizeAddress("北海道札幌市北区北十八条西四丁目1-5").street).toBe("北18条西4-1-5");
  });
  it("地名の一部である漢数字（一番町）は変換しない", () => {
    expect(normalizeAddress("東京都千代田区一番町").street).toContain("一番町");
  });
});

describe("金額の正規化", () => {
  it.each([
    ["8.5万円", undefined, 85000],
    ["85,000円", undefined, 85000],
    ["なし", undefined, 0],
    ["-", undefined, 0],
    [null, undefined, 0],
    ["1ヶ月", 80000, 80000],
    ["２ヶ月", 50000, 100000],
  ] as const)("%s（賃料 %s）→ %d 円", (input, rent, expected) => {
    expect(normalizeMoney(input, rent)).toBe(expected);
  });
});

describe("物件属性の正規化", () => {
  it("間取り表記を統一する", () => {
    expect(normalizeFloorPlan("1ldk")).toBe("1LDK");
    expect(normalizeFloorPlan("ワンルーム")).toBe("1R");
    expect(normalizeFloorPlan("２ＬＤＫ")).toBe("2LDK");
  });
  it("部屋番号から「号室」を除く", () => {
    expect(normalizeRoomNumber("６０４号室")).toBe("604");
  });
  it("設備名の表記ゆれを統一し、重複を除く", () => {
    expect(normalizeEquipment("BT別／エアコン／ｵｰﾄﾛｯｸ／室内洗濯機置場／エアコン")).toEqual(["エアコン", "バス・トイレ別", "室内洗濯機置場", "オートロック"]);
    expect(normalizeEquipment(["追焚"])).toEqual(["追い焚き機能"]);
  });
  it("和暦の築年月を西暦に変換する", () => {
    expect(normalizeConstructionDate("平成15年9月")).toEqual({ year: 2003, month: 9 });
    expect(normalizeConstructionDate("令和2年")).toEqual({ year: 2020, month: null });
  });
  it("徒歩分数・面積・階数・駅名・構造を正規化する", () => {
    expect(normalizeWalkingMinutes("徒歩５分")).toBe(5);
    expect(normalizeArea("２５．５㎡")).toBe(25.5);
    expect(normalizeArea(20.123)).toBe(20.12);
    expect(normalizeFloors("3階/8階建")).toEqual({ floor: 3, buildingFloors: 8 });
    expect(normalizeStation("高田馬場駅")).toBe("高田馬場");
    expect(normalizeStructure("RC")).toBe("鉄筋コンクリート造（RC）");
  });
  it("「即入居可」は日付ではなく備考として扱う", () => {
    const r = normalizeAvailableDate("即入居可");
    expect(r.date).toBeNull();
    expect(r.note).toBe("即入居可");
  });
});

describe("画像URLの安全性チェック", () => {
  it("許可されたデモ画像パスのみ受け入れる", () => {
    expect(isSafeImageUrl("/demo-images/x.svg")).toBe(true);
    expect(isSafeImageUrl("/demo-images/../secret.svg")).toBe(false);
    expect(isSafeImageUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeImageUrl("https://evil.example.com/a.jpg")).toBe(false);
  });
});
