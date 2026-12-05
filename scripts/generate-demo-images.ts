/**
 * デモ用の物件画像（SVG イラスト）を生成します。
 *   npx tsx scripts/generate-demo-images.ts
 * 実在の写真ではなく、外観・室内をイメージしたオリジナルのイラストです。
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const OUT = path.resolve("public/demo-images");
mkdirSync(OUT, { recursive: true });
const W = 800;
const H = 600;

const wrap = (body: string, bg: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="${bg}"/>${body}<rect x="16" y="${H - 44}" width="96" height="28" rx="6" fill="rgba(0,0,0,0.35)"/><text x="64" y="${H - 25}" font-family="sans-serif" font-size="14" fill="#fff" text-anchor="middle">イメージ</text></svg>`;

function windows(x: number, y: number, cols: number, rows: number, w: number, h: number, gx: number, gy: number, color: string, lit: string, seed: number) {
  let s = "";
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const on = (r * 7 + c * 3 + seed) % 5 === 0;
      s += `<rect x="${x + c * (w + gx)}" y="${y + r * (h + gy)}" width="${w}" height="${h}" rx="2" fill="${on ? lit : color}"/>`;
    }
  return s;
}

const exteriors = [
  { sky: "#cfe6fb", body: "#e9e3d8", accent: "#b9ab95", floors: 10, cols: 5, ground: "#9cc59a" },
  { sky: "#d8ecf7", body: "#d9dde3", accent: "#8a96a8", floors: 7, cols: 4, ground: "#a8c99c" },
  { sky: "#f6dcc4", body: "#f2efe9", accent: "#c98d5a", floors: 12, cols: 6, ground: "#b6c7a3" },
  { sky: "#c9dff4", body: "#c7b8a4", accent: "#6e5d4b", floors: 3, cols: 4, ground: "#93bb8a" },
  { sky: "#dbe8f5", body: "#ffffff", accent: "#5a7fa8", floors: 14, cols: 5, ground: "#a7c4a0" },
  { sky: "#e3eef8", body: "#e4d4c4", accent: "#9b6b4d", floors: 5, cols: 3, ground: "#9fc195" },
];
exteriors.forEach((e, i) => {
  const bw = 120 + e.cols * 70;
  const fh = Math.min(38, 420 / e.floors);
  const bh = fh * e.floors + 30;
  const bx = (W - bw) / 2;
  const by = 520 - bh;
  const body = `
    <circle cx="${120 + i * 90}" cy="110" r="46" fill="#fff6d5" opacity="0.9"/>
    <ellipse cx="${600 - i * 40}" cy="120" rx="90" ry="26" fill="#ffffff" opacity="0.8"/>
    <rect x="0" y="500" width="${W}" height="100" fill="${e.ground}"/>
    <rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="${e.body}"/>
    <rect x="${bx - 8}" y="${by - 10}" width="${bw + 16}" height="14" fill="${e.accent}"/>
    ${windows(bx + 24, by + 18, e.cols, e.floors - 1, 52, fh - 16, 18, 16, "#7fa6c9", "#fde9a8", i)}
    ${Array.from({ length: e.floors - 1 }, (_, r) => `<rect x="${bx + 14}" y="${by + 18 + r * fh + fh - 18}" width="${bw - 28}" height="4" fill="${e.accent}" opacity="0.6"/>`).join("")}
    <rect x="${W / 2 - 34}" y="${520 - 58}" width="68" height="58" fill="${e.accent}"/>
    <rect x="${W / 2 - 26}" y="${520 - 50}" width="52" height="50" fill="#a9c7de"/>
    <circle cx="${bx - 50}" cy="470" r="44" fill="#6fa86a"/><rect x="${bx - 55}" y="470" width="10" height="50" fill="#7a5b3e"/>
    <circle cx="${bx + bw + 52}" cy="476" r="36" fill="#7fb377"/><rect x="${bx + bw + 47}" y="476" width="10" height="44" fill="#7a5b3e"/>`;
  writeFileSync(path.join(OUT, `exterior-${i + 1}.svg`), wrap(body, e.sky));
});

const rooms = [
  { wall: "#f4efe6", floor: "#c89f74", sofa: "#5b7fa6", rug: "#e6d5c3" },
  { wall: "#eef2f5", floor: "#b88a5e", sofa: "#8a9a7b", rug: "#d9e2e8" },
  { wall: "#f7f3ee", floor: "#d6b48c", sofa: "#c4876a", rug: "#ebe1d6" },
  { wall: "#f1f1ef", floor: "#a77c55", sofa: "#6d6f8c", rug: "#dedcd6" },
];
rooms.forEach((r, i) => {
  const body = `
    <rect x="0" y="400" width="${W}" height="200" fill="${r.floor}"/>
    ${Array.from({ length: 9 }, (_, k) => `<line x1="${k * 100}" y1="400" x2="${k * 100 - 60}" y2="600" stroke="rgba(0,0,0,0.08)" stroke-width="2"/>`).join("")}
    <rect x="${470 - i * 30}" y="90" width="250" height="250" fill="#cfe6fb" stroke="#ffffff" stroke-width="12"/>
    <line x1="${595 - i * 30}" y1="90" x2="${595 - i * 30}" y2="340" stroke="#fff" stroke-width="8"/>
    <rect x="${450 - i * 30}" y="80" width="18" height="280" fill="#e8dccb"/>
    <ellipse cx="290" cy="520" rx="210" ry="46" fill="${r.rug}"/>
    <rect x="90" y="360" width="300" height="90" rx="18" fill="${r.sofa}"/>
    <rect x="80" y="330" width="320" height="50" rx="20" fill="${r.sofa}" opacity="0.85"/>
    <rect x="230" y="470" width="140" height="14" rx="4" fill="#7b5a3c"/>
    <rect x="245" y="484" width="8" height="30" fill="#7b5a3c"/><rect x="347" y="484" width="8" height="30" fill="#7b5a3c"/>
    <rect x="110" y="150" width="140" height="100" fill="#ffffff" stroke="#d8cbb8" stroke-width="6"/>
    <circle cx="700" cy="420" r="26" fill="#6b9f63"/><rect x="688" y="430" width="24" height="40" rx="4" fill="#bfa58a"/>
    <rect x="0" y="0" width="${W}" height="30" fill="rgba(0,0,0,0.04)"/>`;
  writeFileSync(path.join(OUT, `living-${i + 1}.svg`), wrap(body, r.wall));
});

["#f5f2ec", "#eef1f4", "#f3eee7"].forEach((wall, i) => {
  const cab = ["#ffffff", "#7f8c99", "#c8a27c"][i];
  const body = `
    <rect x="0" y="430" width="${W}" height="170" fill="#d9cbb7"/>
    <rect x="80" y="110" width="640" height="120" fill="${cab}" stroke="#d7d2ca" stroke-width="3"/>
    ${[0, 1, 2, 3].map((k) => `<line x1="${80 + k * 160}" y1="110" x2="${80 + k * 160}" y2="230" stroke="#d7d2ca" stroke-width="3"/>`).join("")}
    <rect x="80" y="300" width="640" height="18" fill="#bfb6aa"/>
    <rect x="80" y="318" width="640" height="130" fill="${cab}" stroke="#d7d2ca" stroke-width="3"/>
    ${[0, 1, 2, 3].map((k) => `<rect x="${130 + k * 160}" y="360" width="60" height="6" rx="3" fill="#9c958b"/>`).join("")}
    <rect x="160" y="286" width="150" height="16" rx="4" fill="#3d3d3d"/>
    <circle cx="200" cy="294" r="12" fill="#555"/><circle cx="270" cy="294" r="12" fill="#555"/>
    <rect x="460" y="282" width="120" height="20" rx="6" fill="#c9d3dc"/>
    <path d="M520 250 q0 -30 30 -30" stroke="#9aa4ad" stroke-width="8" fill="none"/>
    <rect x="80" y="240" width="640" height="44" fill="#e9eef2"/>`;
  writeFileSync(path.join(OUT, `kitchen-${i + 1}.svg`), wrap(body, wall));
});

["#e8f0f4", "#f1efe9"].forEach((wall, i) => {
  const body = `
    ${Array.from({ length: 8 }, (_, r) => Array.from({ length: 10 }, (_, c) => `<rect x="${c * 80 + 2}" y="${r * 75 + 2}" width="76" height="71" fill="none" stroke="rgba(0,0,0,0.05)"/>`).join("")).join("")}
    <rect x="120" y="330" width="560" height="190" rx="60" fill="#ffffff" stroke="#d4dbe0" stroke-width="6"/>
    <rect x="150" y="350" width="500" height="80" rx="40" fill="${i ? "#cde6f0" : "#bfe0ef"}"/>
    <rect x="600" y="140" width="14" height="190" fill="#b5bec6"/>
    <circle cx="607" cy="140" r="30" fill="#c9d1d8"/>
    <rect x="200" y="160" width="160" height="110" rx="8" fill="#ffffff" stroke="#d4dbe0" stroke-width="4"/>
    <rect x="0" y="520" width="${W}" height="80" fill="#cfd6db"/>`;
  writeFileSync(path.join(OUT, `bath-${i + 1}.svg`), wrap(body, wall));
});

["#f3efe8", "#eef0f3"].forEach((wall, i) => {
  const body = `
    <rect x="0" y="420" width="${W}" height="180" fill="${i ? "#b9936c" : "#cfac84"}"/>
    <rect x="140" y="300" width="420" height="160" rx="12" fill="#ffffff"/>
    <rect x="140" y="250" width="420" height="60" rx="12" fill="${i ? "#9fb3c8" : "#d8b9a3"}"/>
    <rect x="170" y="280" width="110" height="40" rx="14" fill="#f4f4f4"/><rect x="300" y="280" width="110" height="40" rx="14" fill="#f4f4f4"/>
    <rect x="140" y="360" width="420" height="100" rx="10" fill="${i ? "#c7d4e2" : "#ead8c8"}"/>
    <rect x="600" y="120" width="140" height="200" fill="#cfe6fb" stroke="#fff" stroke-width="10"/>
    <rect x="590" y="380" width="80" height="80" fill="#a98563"/><circle cx="630" cy="350" r="22" fill="#f2d38c"/>`;
  writeFileSync(path.join(OUT, `bedroom-${i + 1}.svg`), wrap(body, wall));
});

["#bcd9f2", "#f4cfb2"].forEach((sky, i) => {
  let city = "";
  for (let k = 0; k < 16; k++) {
    const h = 80 + ((k * 53 + i * 31) % 200);
    city += `<rect x="${k * 52}" y="${450 - h}" width="46" height="${h + 150}" fill="${i ? "#8b7d88" : "#7d93ab"}" opacity="${0.6 + (k % 3) * 0.12}"/>`;
  }
  const body = `${city}<rect x="0" y="0" width="${W}" height="${H}" fill="none" stroke="#ffffff" stroke-width="40"/><rect x="0" y="460" width="${W}" height="140" fill="#e7e2da"/><rect x="0" y="440" width="${W}" height="24" fill="#c9c2b8"/>`;
  writeFileSync(path.join(OUT, `view-${i + 1}.svg`), wrap(body, sky));
});

console.log("demo images written to", OUT);
