/**
 * グラフ配色（検証済み: scripts/validate_palette.js）
 *  - 系列: 青 / オレンジ / アクア（隣接ペアの色覚多様性 ΔE ≥ 12.6）
 *  - ジョブ成否: 青（成功）/ 赤（失敗）（ΔE 24.8）
 * オレンジ・アクアは背景とのコントラストが 3:1 未満のため、凡例・ツールチップ・表表示を必ず併用します。
 */
export const SERIES = ["#257de0", "#f47230", "#00b894"] as const;
export const SUCCESS = "#257de0";
export const FAILURE = "#dc3c3d";
export const INK = { primary: "#191919", secondary: "#666666", grid: "#e7e7e7", axis: "#c2c2c2" };
