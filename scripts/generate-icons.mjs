// Generates the droplet PNG icons (apple-touch, manifest, favicon, OG)
// into client/public at build time, so no binary assets live in the repo.
// The droplet outline matches the in-app Droplet component in App.tsx.
import { deflateSync } from "node:zlib";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const outDir = resolve(dirname(fileURLToPath(import.meta.url)), "../client/public");
mkdirSync(outDir, { recursive: true });

// Droplet outline points, sampled from the SVG path in App.tsx:
// M11 1.5 C11 1.5 2 12.5 2 18.5 a9 8.5 0 0 0 18 0 C20 12.5 11 1.5 11 1.5 Z
function cubic(p0, p1, p2, p3, n = 200) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, m = 1 - t;
    pts.push([
      m ** 3 * p0[0] + 3 * m * m * t * p1[0] + 3 * m * t * t * p2[0] + t ** 3 * p3[0],
      m ** 3 * p0[1] + 3 * m * m * t * p1[1] + 3 * m * t * t * p2[1] + t ** 3 * p3[1],
    ]);
  }
  return pts;
}
const outline = [
  ...cubic([11, 1.5], [11, 1.5], [2, 12.5], [2, 18.5]),
  ...Array.from({ length: 201 }, (_, i) => {
    const a = Math.PI - (Math.PI * i) / 200;
    return [11 + 9 * Math.cos(a), 18.5 + 8.5 * Math.sin(a)];
  }),
  ...cubic([20, 18.5], [20, 12.5], [11, 1.5], [11, 1.5]),
];

// Minimal PNG encoder (RGB, no filtering tricks beyond filter 0 rows).
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function encodePng(width, height, rgb) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  const raw = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 3)] = 0;
    rgb.copy(raw, y * (1 + width * 3) + 1, y * width * 3, (y + 1) * width * 3);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// Colors come from the palette in client/src/theme.css — the single
// source of truth — so icons can never drift from the app.
const themeCss = readFileSync(
  resolve(dirname(fileURLToPath(import.meta.url)), "../client/src/theme.css"),
  "utf8",
);
function paletteColor(name) {
  const match = themeCss.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!match) throw new Error(`--${name} not found in theme.css`);
  return match[1].toLowerCase();
}
const inkHex = paletteColor("ink");
const paperHex = paletteColor("paper");
const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const BLACK = hexToRgb(inkHex);
const PAPER = hexToRgb(paperHex);

// Favicon SVGs and the web manifest derive from the same palette.
const dropletSvg = (bg, stroke) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><rect width="1024" height="1024" fill="${bg}"/><g transform="translate(512,512) scale(34) translate(-11,-14)"><path d="M11 1.5 C11 1.5 2 12.5 2 18.5 a9 8.5 0 0 0 18 0 C20 12.5 11 1.5 11 1.5 Z" fill="none" stroke="${stroke}" stroke-width="0.7" stroke-linejoin="round"/></g></svg>\n`;
writeFileSync(resolve(outDir, "favicon-light.svg"), dropletSvg(paperHex, inkHex));
writeFileSync(resolve(outDir, "favicon-dark.svg"), dropletSvg(inkHex, paperHex));
writeFileSync(
  resolve(outDir, "manifest.webmanifest"),
  JSON.stringify(
    {
      name: "Ink",
      short_name: "Ink",
      description: "Plant watering tracker",
      start_url: "/",
      display: "standalone",
      background_color: inkHex,
      theme_color: inkHex,
      icons: [
        { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
        { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      ],
    },
    null,
    2,
  ) + "\n",
);

// Render at 4x and box-downsample for antialiasing.
function render(width, height, bg, fg, scaleFrac, cxFrac = 0.5) {
  const SS = 4;
  const W = width * SS, H = height * SS;
  const scale = Math.min(W, H) * scaleFrac;
  const cx = W * cxFrac, cy = H / 2;
  const pts = outline.map(([x, y]) => [cx + (x - 11) * scale, cy + (y - 14) * scale]);
  const r = 0.35 * scale;
  const hi = new Float32Array(W * H);
  for (const [px, py] of pts) {
    const x0 = Math.max(0, Math.floor(px - r)), x1 = Math.min(W - 1, Math.ceil(px + r));
    const y0 = Math.max(0, Math.floor(py - r)), y1 = Math.min(H - 1, Math.ceil(py + r));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++)
        if ((x - px) ** 2 + (y - py) ** 2 <= r * r) hi[y * W + x] = 1;
  }
  const rgb = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      let sum = 0;
      for (let dy = 0; dy < SS; dy++)
        for (let dx = 0; dx < SS; dx++) sum += hi[(y * SS + dy) * W + x * SS + dx];
      const a = sum / (SS * SS);
      const o = (y * width + x) * 3;
      for (let c = 0; c < 3; c++) rgb[o + c] = Math.round(bg[c] + (fg[c] - bg[c]) * a);
    }
  return encodePng(width, height, rgb);
}

const files = [
  ["apple-touch-icon.png", render(180, 180, BLACK, PAPER, 0.03)],
  ["icon-192.png", render(192, 192, BLACK, PAPER, 0.03)],
  ["icon-512.png", render(512, 512, BLACK, PAPER, 0.03)],
  ["favicon-32.png", render(32, 32, PAPER, BLACK, 0.034)],
  ["og.png", render(1200, 630, BLACK, PAPER, 0.036)],
];
for (const [name, data] of files) writeFileSync(resolve(outDir, name), data);
console.log("icons:", files.map(([n]) => n).join(", "));
