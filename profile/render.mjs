import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import * as simpleIcons from 'simple-icons';
import subsetFont from 'subset-font';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');
const DATA_PATH = path.join(__dirname, 'data', 'github.json');
const CARDS_DIR = path.join(__dirname, 'cards');
const README_PATH = path.join(ROOT, 'README.md');

const FONT_400_PATH = path.join(
  ROOT,
  'node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2'
);
const FONT_700_PATH = path.join(
  ROOT,
  'node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2'
);

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------
function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shortHash(text) {
  return crypto.createHash('sha1').update(text).digest('hex').slice(0, 7);
}

function fmtNum(n) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  return n.toLocaleString('en-US');
}

function fmtDateShort(iso) {
  if (!iso) return '—';
  const d = new Date(`${iso}T00:00:00Z`);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

function fmtRange(start, end) {
  if (!start || !end) return 'No active streak';
  if (start === end) return fmtDateShort(start);
  const s = new Date(`${start}T00:00:00Z`);
  const e = new Date(`${end}T00:00:00Z`);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  if (s.getUTCFullYear() === e.getUTCFullYear()) {
    return `${months[s.getUTCMonth()]} ${s.getUTCDate()} - ${months[e.getUTCMonth()]} ${e.getUTCDate()}, ${e.getUTCFullYear()}`;
  }
  return `${fmtDateShort(start)} - ${fmtDateShort(end)}`;
}

function wrapText(text, maxChars) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    if (!line) {
      line = w;
    } else if (line.length + 1 + w.length <= maxChars) {
      line += ' ' + w;
    } else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// ---------------------------------------------------------------------------
// Font Subsetting (JetBrains Mono embedded as base64 per card)
// ---------------------------------------------------------------------------
let font400Buf;
let font700Buf;
const subsetCache = new Map();

async function loadFonts() {
  [font400Buf, font700Buf] = await Promise.all([
    fs.readFile(FONT_400_PATH),
    fs.readFile(FONT_700_PATH),
  ]);
}

async function buildFontFaceCSS(textUsed) {
  const uniqueChars = [...new Set(textUsed)].sort().join('');
  if (!uniqueChars) return '';
  if (subsetCache.has(uniqueChars)) return subsetCache.get(uniqueChars);

  const [sub400, sub700] = await Promise.all([
    subsetFont(font400Buf, uniqueChars, { targetFormat: 'woff2' }),
    subsetFont(font700Buf, uniqueChars, { targetFormat: 'woff2' }),
  ]);

  const css = [
    `@font-face { font-family: 'JetBrains Mono'; font-weight: 400; font-style: normal; src: url(data:font/woff2;base64,${sub400.toString('base64')}) format('woff2'); }`,
    `@font-face { font-family: 'JetBrains Mono'; font-weight: 700; font-style: normal; src: url(data:font/woff2;base64,${sub700.toString('base64')}) format('woff2'); }`,
  ].join('\n');

  subsetCache.set(uniqueChars, css);
  return css;
}

// ---------------------------------------------------------------------------
// Icons: simple-icons + clean fallback line icons
// ---------------------------------------------------------------------------
const iconBySlug = new Map();
for (const val of Object.values(simpleIcons)) {
  if (val && typeof val === 'object' && val.slug && val.path) {
    iconBySlug.set(val.slug, val);
  }
}

const CUSTOM_LINE_ICONS = {
  csharp: (color) => `
    <g fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <polygon points="12,2 21,7 21,17 12,22 3,17 3,7"/>
      <path d="M11.2,9.2 A3.6,3.6 0 1,0 11.2,14.8"/>
      <line x1="14.2" y1="9.2" x2="13.6" y2="14.8"/>
      <line x1="16.8" y1="9.2" x2="16.2" y2="14.8"/>
      <line x1="13" y1="10.8" x2="17.5" y2="10.8"/>
      <line x1="12.7" y1="13.2" x2="17.2" y2="13.2"/>
    </g>`,
  glsl: (color) => `
    <g fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <polygon points="12,2.5 20.5,7.2 20.5,16.8 12,21.5 3.5,16.8 3.5,7.2"/>
      <line x1="12" y1="2.5" x2="12" y2="12"/>
      <line x1="12" y1="12" x2="20.5" y2="7.2"/>
      <line x1="12" y1="12" x2="3.5" y2="7.2"/>
      <line x1="12" y1="12" x2="12" y2="21.5"/>
      <circle cx="12" cy="12" r="2.2" fill="${color}" stroke="none"/>
    </g>`,
  email: (color) => `
    <g fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <rect x="2.5" y="4.5" width="19" height="15" rx="2.2"/>
      <polyline points="3.5,6 12,13 20.5,6"/>
    </g>`,
  default: (color) => `
    <g fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="3"/>
      <polyline points="9,9 6.5,12 9,15"/>
      <polyline points="15,9 17.5,12 15,15"/>
      <line x1="13" y1="8.5" x2="11" y2="15.5"/>
    </g>`,
};

function renderIcon(slug, x, y, size, color) {
  const scale = size / 24;
  if (CUSTOM_LINE_ICONS[slug]) {
    return `<g transform="translate(${x}, ${y}) scale(${scale.toFixed(4)})">${CUSTOM_LINE_ICONS[slug](color)}</g>`;
  }
  const si = iconBySlug.get(slug);
  if (si) {
    return `<g transform="translate(${x}, ${y}) scale(${scale.toFixed(4)})"><path d="${si.path}" fill="${color}"/></g>`;
  }
  return `<g transform="translate(${x}, ${y}) scale(${scale.toFixed(4)})">${CUSTOM_LINE_ICONS.default(color)}</g>`;
}

// ---------------------------------------------------------------------------
// 5x7 Pixel Font for Header Name
// ---------------------------------------------------------------------------
const PIXEL_FONT_5X7 = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  a: ['00000', '00000', '01110', '00001', '01111', '10001', '01111'],
  b: ['10000', '10000', '11110', '10001', '10001', '10001', '11110'],
  c: ['00000', '00000', '01110', '10000', '10000', '10001', '01110'],
  d: ['00001', '00001', '01111', '10001', '10001', '10001', '01111'],
  e: ['00000', '00000', '01110', '10001', '11111', '10000', '01110'],
  f: ['00110', '01001', '01000', '11100', '01000', '01000', '01000'],
  g: ['00000', '01111', '10001', '10001', '01111', '00001', '01110'],
  h: ['10000', '10000', '11110', '10001', '10001', '10001', '10001'],
  i: ['00100', '00000', '01100', '00100', '00100', '00100', '01110'],
  j: ['00010', '00000', '00110', '00010', '00010', '10010', '01100'],
  k: ['10000', '10000', '10010', '10100', '11000', '10100', '10010'],
  l: ['01100', '00100', '00100', '00100', '00100', '00100', '01110'],
  m: ['00000', '00000', '11010', '10101', '10101', '10001', '10001'],
  n: ['00000', '00000', '11110', '10001', '10001', '10001', '10001'],
  o: ['00000', '00000', '01110', '10001', '10001', '10001', '01110'],
  p: ['00000', '11110', '10001', '10001', '11110', '10000', '10000'],
  q: ['00000', '01111', '10001', '10001', '01111', '00001', '00001'],
  r: ['00000', '00000', '10110', '11001', '10000', '10000', '10000'],
  s: ['00000', '00000', '01111', '10000', '01110', '00001', '11110'],
  t: ['01000', '01000', '11110', '01000', '01000', '01001', '00110'],
  u: ['00000', '00000', '10001', '10001', '10001', '10011', '01101'],
  v: ['00000', '00000', '10001', '10001', '10001', '01010', '00100'],
  w: ['00000', '00000', '10001', '10001', '10101', '10101', '01010'],
  x: ['00000', '00000', '10001', '01010', '00100', '01010', '10001'],
  y: ['00000', '10001', '10001', '01111', '00001', '00010', '01100'],
  z: ['00000', '00000', '11111', '00010', '00100', '01000', '11111'],
  '0': ['01110', '10011', '10101', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '11110', '10001', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '_': ['00000', '00000', '00000', '00000', '00000', '00000', '11111'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

function buildPixelNameBitmap(name) {
  const chars = [...name];
  const rows = Array.from({ length: 7 }, () => []);
  chars.forEach((ch, idx) => {
    const glyph = PIXEL_FONT_5X7[ch] || PIXEL_FONT_5X7[ch.toUpperCase()] || PIXEL_FONT_5X7[' '];
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 5; c++) {
        rows[r].push(glyph[r][c] === '1');
      }
      if (idx < chars.length - 1) rows[r].push(false);
    }
  });
  return rows;
}

// ---------------------------------------------------------------------------
// Avatar Processing (optional photo mode via sharp)
// ---------------------------------------------------------------------------
async function processAvatar(config) {
  const avatarPath = path.resolve(ROOT, config.avatar.path);
  const gridSize = config.avatar.gridSize || 40;
  const img = sharp(avatarPath);
  const meta = await img.metadata();
  const minDim = Math.min(meta.width, meta.height);
  const crop = config.avatar.crop || { left: 0.14, top: 0.08, size: 0.66 };
  const extractSize = Math.max(1, Math.round(minDim * crop.size));
  const extractLeft = Math.max(0, Math.min(meta.width - extractSize, Math.round(meta.width * crop.left)));
  const extractTop = Math.max(0, Math.min(meta.height - extractSize, Math.round(meta.height * crop.top)));

  const { data } = await img
    .extract({ left: extractLeft, top: extractTop, width: extractSize, height: extractSize })
    .resize(gridSize, gridSize, { fit: 'cover', kernel: sharp.kernel.lanczos3 })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const n = gridSize;
  const lum = new Float32Array(n * n);
  const sat = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) {
    const r = data[i * 3];
    const g = data[i * 3 + 1];
    const b = data[i * 3 + 2];
    lum[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    sat[i] = mx === 0 ? 0 : (mx - mn) / mx;
  }

  const isBg = new Uint8Array(n * n);
  const cx = (n - 1) * 0.5;
  const cy = (n - 1) * 0.52;
  const rx = n * 0.49;
  const ry = n * 0.48;
  const distAt = (x, y) => Math.hypot((x - cx) / rx, (y - cy) / ry);

  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (distAt(x, y) > 1.02) isBg[y * n + x] = 1;
    }
  }

  const queue = [[0, 0], [n - 1, 0], [0, 2], [n - 1, 2]];
  const visited = new Uint8Array(n * n);
  for (const [sx, sy] of queue) visited[sy * n + sx] = 1;

  while (queue.length) {
    const [x, y] = queue.shift();
    const idx = y * n + x;
    const d = distAt(x, y);
    if ((lum[idx] > 212 && sat[idx] < 0.16 && y < n * 0.45 && d > 0.72) || d > 0.88) {
      isBg[idx] = 1;
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        if (nx >= 0 && nx < n && ny >= 0 && ny < n && !visited[ny * n + nx]) {
          visited[ny * n + nx] = 1;
          queue.push([nx, ny]);
        }
      }
    }
  }

  const fgLums = [];
  for (let i = 0; i < n * n; i++) if (!isBg[i]) fgLums.push(lum[i]);
  fgLums.sort((a, b) => a - b);
  const lo = fgLums[Math.floor(fgLums.length * 0.04)] ?? 0;
  const hi = fgLums[Math.floor(fgLums.length * 0.96)] ?? 255;
  const span = Math.max(1, hi - lo);

  const grid = Array.from({ length: n }, () => new Int8Array(n));
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const idx = y * n + x;
      if (isBg[idx]) {
        grid[y][x] = -1;
      } else {
        const norm = Math.max(0, Math.min(1, (lum[idx] - lo) / span));
        grid[y][x] = Math.min(6, Math.floor(norm * 7));
      }
    }
  }
  return grid;
}

// ---------------------------------------------------------------------------
// Animated Pixel-Art Cat (24x24 rounded cyan squares, CSS-only motion)
// ---------------------------------------------------------------------------
function renderAnimatedPixelCat(p, mode, startX, startY, dur) {
  const n = 24;
  const sq = 12;
  const gap = 2;
  const pitch = sq + gap; // 14px -> 334px total inside 340x340
  const ox = startX + 3;
  const oy = startY + 3;

  // Color palette for the pixel cat in light & dark modes
  const C =
    mode === 'dark'
      ? {
          bg: p.squares[0],
          '1': '#0B4657', // deep outline / tabby stripes
          '2': '#0E7B94', // main coat
          '3': '#26B6D4', // cheek / lighter coat
          '4': '#90F0FD', // bright muzzle / chest / paws / inner ears
          E: '#06151A',   // expressive dark pupil
          G: '#FFFFFF',   // eye sparkle glint
          N: '#67E8F9',   // glowing cyan nose
          W: '#38BDF8',   // whiskers
          S: '#67E8F9',   // floating pixel sparkles
        }
      : {
          bg: p.squares[0],
          '1': '#004152', // deep outline / tabby stripes
          '2': '#007C99', // main coat
          '3': '#38BCD4', // cheek / lighter coat
          '4': '#C9EFF6', // bright muzzle / chest / paws / inner ears
          E: '#051E26',   // expressive dark pupil
          G: '#FFFFFF',   // eye sparkle glint
          N: '#00A8C8',   // cute accent nose
          W: '#007C99',   // whiskers
          S: '#0099B8',   // floating pixel sparkles
        };

  // Background 24x24 square grid
  const bgSquares = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const x = ox + c * pitch;
      const y = oy + r * pitch;
      bgSquares.push(
        `<rect x="${x}" y="${y}" width="${sq}" height="${sq}" rx="2.6" fill="${C.bg}" opacity="0.62"/>`
      );
    }
  }

  const drawPixels = (rows, rowOffset = 0, extraClass = '') => {
    const out = [];
    rows.forEach((rowStr, rIdx) => {
      const r = rIdx + rowOffset;
      for (let c = 0; c < rowStr.length; c++) {
        const ch = rowStr[c];
        if (ch === '.' || !C[ch]) continue;
        const x = ox + c * pitch;
        const y = oy + r * pitch;
        const delay = (((c + r) / (2 * n)) * 0.9).toFixed(2);
        const cls = extraClass ? ` class="${extraClass}"` : '';
        out.push(
          `<rect${cls} x="${x}" y="${y}" width="${sq}" height="${sq}" rx="2.6" fill="${C[ch]}" style="animation-delay:${delay}s"/>`
        );
      }
    });
    return out.join('');
  };

  // Sitting cat body (rows 13..22)
  const bodyRows = [
    '.....1222344432221......', // R13
    '....122234444432221.....', // R14
    '....122234444432221.....', // R15
    '...12222344444322221....', // R16
    '...12222344444322221....', // R17
    '...12222344444322221....', // R18
    '....122233444332221.....', // R19
    '....144412222214441.....', // R20
    '....144411111114441.....', // R21
    '.....111.......111......', // R22
  ];

  // Cat head (rows 2..12) — gentle breathing bob
  const headRows = [
    '.....11.........11......', // R02
    '....1421.......1241.....', // R03
    '....142211111112241.....', // R04
    '....122221212122221.....', // R05
    '...12222221212222221....', // R06
    '...12222222222222221....', // R07
    '...12244222422244221....', // R08 (eye sockets filled below)
    '...12244224442244221....', // R09
    '..W13333344N44333331W...', // R10
    '...13333444444433331....', // R11
    '..W.133334444433331.W...', // R12
  ];

  // Open eyes (2x2 with bright top-left glint pixel!)
  const openEyesSvg = [
    // Left eye (cols 6..7, rows 8..9)
    `<rect x="${ox + 6 * pitch}" y="${oy + 8 * pitch}" width="${sq}" height="${sq}" rx="2.6" fill="${C.E}"/>`,
    `<rect x="${ox + 7 * pitch}" y="${oy + 8 * pitch}" width="${sq}" height="${sq}" rx="2.6" fill="${C.E}"/>`,
    `<rect x="${ox + 6 * pitch}" y="${oy + 9 * pitch}" width="${sq}" height="${sq}" rx="2.6" fill="${C.E}"/>`,
    `<rect x="${ox + 7 * pitch}" y="${oy + 9 * pitch}" width="${sq}" height="${sq}" rx="2.6" fill="${C.E}"/>`,
    `<rect x="${ox + 6 * pitch + 2.5}" y="${oy + 8 * pitch + 2.5}" width="5" height="5" rx="1.2" fill="${C.G}"/>`,
    // Right eye (cols 15..16, rows 8..9)
    `<rect x="${ox + 15 * pitch}" y="${oy + 8 * pitch}" width="${sq}" height="${sq}" rx="2.6" fill="${C.E}"/>`,
    `<rect x="${ox + 16 * pitch}" y="${oy + 8 * pitch}" width="${sq}" height="${sq}" rx="2.6" fill="${C.E}"/>`,
    `<rect x="${ox + 15 * pitch}" y="${oy + 9 * pitch}" width="${sq}" height="${sq}" rx="2.6" fill="${C.E}"/>`,
    `<rect x="${ox + 16 * pitch}" y="${oy + 9 * pitch}" width="${sq}" height="${sq}" rx="2.6" fill="${C.E}"/>`,
    `<rect x="${ox + 15 * pitch + 2.5}" y="${oy + 8 * pitch + 2.5}" width="5" height="5" rx="1.2" fill="${C.G}"/>`,
  ].join('');

  // Closed eyes (cute horizontal blink lines on row 9)
  const closedEyesSvg = [
    `<rect x="${ox + 6 * pitch}" y="${oy + 9 * pitch + 3}" width="${sq * 2 + gap}" height="6" rx="2.2" fill="${C['1']}"/>`,
    `<rect x="${ox + 15 * pitch}" y="${oy + 9 * pitch + 3}" width="${sq * 2 + gap}" height="6" rx="2.2" fill="${C['1']}"/>`,
  ].join('');

  // Curving pixel tail on right side (cols 18..22, rows 12..19), pivoted at base
  const tailCoords = [
    [18, 19, '1'], [19, 19, '1'], [20, 18, '2'], [20, 17, '2'],
    [21, 16, '2'], [21, 15, '3'], [21, 14, '3'], [20, 13, '4'],
    [19, 18, '2'], [20, 16, '3'],
  ];
  const tailPivotX = ox + 18.5 * pitch;
  const tailPivotY = oy + 19.5 * pitch;
  const tailSvg = tailCoords
    .map(
      ([c, r, colKey]) =>
        `<rect x="${ox + c * pitch}" y="${oy + r * pitch}" width="${sq}" height="${sq}" rx="2.6" fill="${C[colKey]}"/>`
    )
    .join('');

  // Floating pixel sparkles
  const sparkles = [
    { c: 2, r: 3, d: '0.2s' },
    { c: 11, r: 1, d: '1.4s' },
    { c: 21, r: 4, d: '2.6s' },
  ]
    .map(
      (sp) =>
        `<rect class="cat-spark" x="${ox + sp.c * pitch}" y="${oy + sp.r * pitch}" width="${sq}" height="${sq}" rx="2.6" fill="${C.S}" style="animation-delay:${sp.d}"/>`
    )
    .join('');

  const svg = `
    <g>${bgSquares.join('')}</g>
    <g class="cat-wrap">
      <g class="cat-tail" style="transform-origin:${tailPivotX}px ${tailPivotY}px">${tailSvg}</g>
      <g class="cat-body">${drawPixels(bodyRows, 13)}</g>
      <g class="cat-head">
        ${drawPixels(headRows, 2)}
        <g class="cat-eyes-open">${openEyesSvg}</g>
        <g class="cat-eyes-closed">${closedEyesSvg}</g>
      </g>
      <g>${sparkles}</g>
    </g>
  `;

  const css = `
    .cat-wrap {
      opacity: 1;
      animation: catCycle ${dur}s ease-out infinite both;
    }
    .cat-head {
      animation: catBob 2.6s ease-in-out infinite;
    }
    .cat-tail {
      animation: tailWag 2.4s ease-in-out infinite;
    }
    .cat-eyes-open {
      opacity: 1;
      animation: eyesOpen 4.2s step-end infinite;
    }
    .cat-eyes-closed {
      opacity: 0;
      animation: eyesClosed 4.2s step-end infinite;
    }
    .cat-spark {
      opacity: 0.7;
      transform-box: fill-box;
      transform-origin: center;
      animation: sparkFloat 3.6s ease-in-out infinite;
    }
    @keyframes catCycle {
      0%, 2% { opacity: 0; transform: translateY(8px); }
      8%, 88% { opacity: 1; transform: translateY(0); }
      94%, 100% { opacity: 0; transform: translateY(4px); }
    }
    @keyframes catBob {
      0%, 100% { transform: translateY(0); }
      50% { transform: translateY(2.5px); }
    }
    @keyframes tailWag {
      0%, 100% { transform: rotate(-6deg); }
      50% { transform: rotate(9deg); }
    }
    @keyframes eyesOpen {
      0%, 86%, 94%, 100% { opacity: 1; }
      87%, 93% { opacity: 0; }
    }
    @keyframes eyesClosed {
      0%, 86%, 94%, 100% { opacity: 0; }
      87%, 93% { opacity: 1; }
    }
    @keyframes sparkFloat {
      0%, 100% { opacity: 0.15; transform: translateY(3px) scale(0.7); }
      50% { opacity: 0.9; transform: translateY(-4px) scale(1); }
    }
  `;

  return { svg, css };
}

// ---------------------------------------------------------------------------
// Sample Data Generator (used ONLY when profile/data/github.json is absent)
// ---------------------------------------------------------------------------
function buildSampleData(username) {
  const rand = mulberry32(4202026);
  const weeks = [];
  const totalWeeks = 53;
  const endDate = new Date('2026-12-20T00:00:00Z');
  const startDate = new Date(endDate);
  startDate.setUTCDate(endDate.getUTCDate() - (totalWeeks * 7 - 1));

  let totalContributions = 0;
  const flatDays = [];
  for (let w = 0; w < totalWeeks; w++) {
    const week = [];
    for (let d = 0; d < 7; d++) {
      const cur = new Date(startDate);
      cur.setUTCDate(startDate.getUTCDate() + w * 7 + d);
      const iso = cur.toISOString().slice(0, 10);
      const dayIndex = w * 7 + d;

      let count = 0;
      if (dayIndex >= 196 && dayIndex <= 217) {
        count = 2 + Math.floor(rand() * 9);
      } else if (dayIndex >= totalWeeks * 7 - 6) {
        count = 1 + Math.floor(rand() * 6);
      } else if (rand() > 0.48) {
        count = 1 + Math.floor(Math.pow(rand(), 1.8) * 10);
      }

      const level = count === 0 ? 0 : count <= 2 ? 1 : count <= 5 ? 2 : count <= 8 ? 3 : 4;
      totalContributions += count;
      const entry = { date: iso, count, level };
      week.push(entry);
      flatDays.push(entry);
    }
    weeks.push(week);
  }

  let longest = 0;
  let longestStart = null;
  let longestEnd = null;
  let longestDates = [];
  let runLen = 0;
  let runStart = null;
  let runDates = [];
  for (const day of flatDays) {
    if (day.count > 0) {
      if (runLen === 0) runStart = day.date;
      runLen++;
      runDates.push(day.date);
      if (runLen >= longest) {
        longest = runLen;
        longestStart = runStart;
        longestEnd = day.date;
        longestDates = [...runDates];
      }
    } else {
      runLen = 0;
      runStart = null;
      runDates = [];
    }
  }
  let current = 0;
  let currentStart = null;
  let currentEnd = null;
  let idx = flatDays.length - 1;
  if (idx >= 0 && flatDays[idx].count > 0) {
    currentEnd = flatDays[idx].date;
    while (idx >= 0 && flatDays[idx].count > 0) {
      currentStart = flatDays[idx].date;
      current++;
      idx--;
    }
  }

  return {
    isSample: true,
    username,
    stats: {
      commits: 428,
      prs: 19,
      issues: 14,
      stars: 36,
      repos: 12,
      followers: 24,
    },
    languages: [
      { name: 'C#', size: 62000 },
      { name: 'JavaScript', size: 19000 },
      { name: 'GLSL', size: 11000 },
      { name: 'HTML', size: 5000 },
      { name: 'CSS', size: 3000 },
    ],
    calendar: {
      totalContributions,
      weeks,
      longest,
      longestStart,
      longestEnd,
      longestDates,
      current,
      currentStart,
      currentEnd,
    },
  };
}

async function loadGithubData(username) {
  try {
    const raw = await fs.readFile(DATA_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return { ...parsed, isSample: false };
  } catch {
    return buildSampleData(username);
  }
}

// ---------------------------------------------------------------------------
// Shared SVG Frame Helper
// ---------------------------------------------------------------------------
async function wrapSvg({ width, height, title, palette, styles, body, textUsed }) {
  const fontCss = await buildFontFaceCSS(textUsed);
  const fullStyles = `
${fontCss}
text { font-family: 'JetBrains Mono', monospace; }
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation: none !important;
    transition: none !important;
  }
}
${styles}
`.trim();

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}">
  <title>${esc(title)}</title>
  <style><![CDATA[
${fullStyles}
  ]]></style>
  <rect x="0.75" y="0.75" width="${width - 1.5}" height="${height - 1.5}" rx="14" fill="${palette.card}" stroke="${palette.border}" stroke-width="1.5"/>
  ${body}
</svg>
`;
}

function sampleBadge(x, y, palette) {
  return `
    <g>
      <rect x="${x}" y="${y}" width="92" height="22" rx="5" fill="${palette.tagBg}" stroke="${palette.tagBorder}" stroke-width="1"/>
      <text x="${x + 46}" y="${y + 14.5}" text-anchor="middle" font-size="10.5" font-weight="400" fill="${palette.secondary}">Sample data</text>
    </g>`;
}

// ---------------------------------------------------------------------------
// CARD 1: Header (1280 x 420)
// ---------------------------------------------------------------------------
async function renderHeader(config, avatarGrid, mode) {
  const p = config.theme[mode];
  const width = 1280;
  const height = 420;
  const dur = 12;

  const startX = 40;
  const startY = 40;
  const frameSize = 340;

  let leftSvg = '';
  let leftCss = '';

  if (config.avatar?.mode === 'photo' && avatarGrid) {
    const gridN = avatarGrid.length;
    const sqSize = 7;
    const sqGap = 1.5;
    const pitch = sqSize + sqGap;
    const photoRects = [];
    for (let y = 0; y < gridN; y++) {
      for (let x = 0; x < gridN; x++) {
        const shadeIdx = avatarGrid[y][x];
        let fill;
        if (shadeIdx < 0) fill = p.squares[0];
        else if (mode === 'light') fill = p.photoShades[6 - shadeIdx];
        else fill = p.photoShades[shadeIdx];
        const rx = (startX + x * pitch).toFixed(1);
        const ry = (startY + y * pitch).toFixed(1);
        const delay = (((x + y) / (2 * gridN)) * 1.45).toFixed(2);
        const cls = shadeIdx < 0 ? 'p-bg' : 'p-sq';
        photoRects.push(
          `<rect class="${cls}" x="${rx}" y="${ry}" width="${sqSize}" height="${sqSize}" rx="1.6" fill="${fill}" style="animation-delay:${delay}s"/>`
        );
      }
    }
    leftSvg = `<g>${photoRects.join('')}</g>`;
    leftCss = `
      .p-sq { opacity: 1; transform-box: fill-box; transform-origin: center; animation: sqPop ${dur}s ease-out infinite both; }
      .p-bg { opacity: 0.72; animation: bgFade ${dur}s ease-out infinite both; }
      @keyframes sqPop {
        0%, 2% { opacity: 0; transform: scale(0.35); }
        7%, 88% { opacity: 1; transform: scale(1); }
        94%, 100% { opacity: 0; transform: scale(0.5); }
      }
      @keyframes bgFade {
        0%, 2% { opacity: 0; }
        7%, 88% { opacity: 0.72; }
        94%, 100% { opacity: 0; }
      }
    `;
  } else {
    const cat = renderAnimatedPixelCat(p, mode, startX, startY, dur);
    leftSvg = cat.svg;
    leftCss = cat.css;
  }

  // Right: 5x7 pixel font name on a subdued contribution graph grid (high contrast!)
  const bitmap = buildPixelNameBitmap(config.name);
  const nameCols = bitmap[0].length;
  const padCols = 3;
  const padRows = 3;
  const totalCols = Math.max(45, nameCols + padCols * 2);
  const totalRows = 7 + padRows * 2;
  const colOffset = Math.floor((totalCols - nameCols) / 2);

  const cell = 14;
  const gap = 3;
  const cellPitch = cell + gap;
  const gridW = totalCols * cellPitch - gap;
  const gridX = Math.round(420 + (820 - gridW) / 2);
  const gridY = 44;

  const rand = mulberry32(133701);
  const bgGraphRects = [];
  const nameRects = [];

  for (let r = 0; r < totalRows; r++) {
    for (let c = 0; c < totalCols; c++) {
      const x = gridX + c * cellPitch;
      const y = gridY + r * cellPitch;
      // Keep background graph subdued (levels 0..1) so the name pops crisply
      const rv = rand();
      const lvl = rv < 0.72 ? 0 : 1;
      const bgDelay = ((c / totalCols) * 0.6).toFixed(2);
      bgGraphRects.push(
        `<rect class="g-sq" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3" fill="${p.squares[lvl]}" style="animation-delay:${bgDelay}s"/>`
      );

      const br = r - padRows;
      const bc = c - colOffset;
      if (br >= 0 && br < 7 && bc >= 0 && bc < nameCols && bitmap[br][bc]) {
        const litDelay = (0.55 + (bc / Math.max(1, nameCols - 1)) * 1.15).toFixed(2);
        const sweepDelay = (2.1 + (bc / Math.max(1, nameCols - 1)) * 0.9).toFixed(2);
        nameRects.push(
          `<rect class="n-sq" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3" fill="${p.squares[4]}" style="animation-delay:${litDelay}s"/>`
        );
        nameRects.push(
          `<rect class="s-sq" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3" fill="${mode === 'dark' ? '#FFFFFF' : p.accentBright}" style="animation-delay:${sweepDelay}s"/>`
        );
      }
    }
  }

  const infoY = gridY + totalRows * cellPitch + 34;
  const roleText = config.role;
  const locText = config.location;
  const handleText = `@${config.username}`;
  const textUsed = `${roleText}${locText}${handleText}`;

  const body = `
    <rect x="${startX - 8}" y="${startY - 8}" width="${frameSize + 16}" height="${frameSize + 16}" rx="12" fill="none" stroke="${p.border}" stroke-width="1"/>
    ${leftSvg}

    <g>${bgGraphRects.join('')}</g>
    <g>${nameRects.join('')}</g>

    <g class="meta-block">
      <rect x="${gridX}" y="${infoY - 17}" width="12" height="12" rx="2.5" fill="${p.accent}"/>
      <text x="${gridX + 22}" y="${infoY - 5}" font-size="22" font-weight="700" fill="${p.text}">${esc(roleText)}</text>

      <rect x="${gridX + gridW - 122}" y="${infoY - 26}" width="122" height="28" rx="6" fill="${p.tagBg}" stroke="${p.tagBorder}" stroke-width="1"/>
      <text x="${gridX + gridW - 61}" y="${infoY - 7.5}" text-anchor="middle" font-size="13.5" font-weight="700" fill="${p.accent}">${esc(handleText)}</text>

      <g transform="translate(${gridX}, ${infoY + 18})">
        <path d="M6 1C3.24 1 1 3.24 1 6c0 3.75 5 9 5 9s5-5.25 5-9c0-2.76-2.24-5-5-5zm0 6.8a1.8 1.8 0 1 1 0-3.6 1.8 1.8 0 0 1 0 3.6z" fill="${p.secondary}"/>
        <text x="20" y="12.5" font-size="15.5" font-weight="400" fill="${p.secondary}">${esc(locText)}</text>
      </g>
    </g>
  `;

  const styles = `
    ${leftCss}
    .g-sq {
      opacity: 0.62;
      animation: gFade ${dur}s ease-out infinite both;
    }
    .n-sq {
      opacity: 1;
      transform-box: fill-box;
      transform-origin: center;
      animation: nameLit ${dur}s ease-out infinite both;
    }
    .s-sq {
      opacity: 0;
      animation: softSweep ${dur}s ease-in-out infinite both;
    }
    .meta-block {
      opacity: 1;
      animation: metaReveal ${dur}s ease-out infinite both;
    }
    @keyframes gFade {
      0%, 1% { opacity: 0; }
      6%, 89% { opacity: 0.62; }
      95%, 100% { opacity: 0; }
    }
    @keyframes nameLit {
      0%, 4% { opacity: 0; transform: scale(0.5); }
      9%, 87% { opacity: 1; transform: scale(1); }
      93%, 100% { opacity: 0; transform: scale(0.5); }
    }
    @keyframes softSweep {
      0%, 6% { opacity: 0; }
      11% { opacity: 0.55; }
      17%, 48% { opacity: 0; }
      53% { opacity: 0.42; }
      59%, 100% { opacity: 0; }
    }
    @keyframes metaReveal {
      0%, 8% { opacity: 0; transform: translateY(6px); }
      16%, 88% { opacity: 1; transform: translateY(0); }
      94%, 100% { opacity: 0; transform: translateY(4px); }
    }
  `;

  return wrapSvg({
    width,
    height,
    title: `${config.name} — ${config.role}, ${config.location}`,
    palette: p,
    styles,
    body,
    textUsed,
  });
}

// ---------------------------------------------------------------------------
// CARD 2: About (1280 x 278) — git log --graph
// ---------------------------------------------------------------------------
async function renderAbout(config, mode) {
  const p = config.theme[mode];
  const width = 1280;
  const height = 66 + config.about.length * 48 + 20;
  const dur = 12;

  const headerLabel = 'git log --graph --oneline';
  let textUsed = headerLabel;

  const lineX = 56;
  const firstY = 86;
  const rowH = 48;
  const lastY = firstY + (config.about.length - 1) * rowH;
  const lineLen = Math.max(1, lastY - firstY);

  const rowsSvg = config.about.map((item, idx) => {
    const y = firstY + idx * rowH;
    const hash = shortHash(`${item.message}|${item.date}`);
    const refText = item.ref ? `(${item.ref})` : '';
    textUsed += hash + refText + item.message + item.date;

    const delay = (0.35 + idx * 0.32).toFixed(2);
    const nodeColor = idx === 0 ? p.squares[4] : p.squares[3];
    const msgX = refText ? 314 : 168;

    return `
      <g class="commit-row" style="animation-delay:${delay}s">
        <rect x="${lineX - 7}" y="${y - 7}" width="14" height="14" rx="3" fill="${nodeColor}"/>
        <text x="84" y="${y + 5}" font-size="14.5" font-weight="700" fill="${p.accent}">${esc(hash)}</text>
        ${
          refText
            ? `<rect x="160" y="${y - 13}" width="140" height="24" rx="5" fill="${p.tagBg}" stroke="${p.tagBorder}" stroke-width="1"/>
               <text x="230" y="${y + 3.5}" text-anchor="middle" font-size="12.5" font-weight="700" fill="${p.accent}">${esc(refText)}</text>`
            : ''
        }
        <text x="${msgX}" y="${y + 5}" font-size="15.5" font-weight="400" fill="${p.text}">${esc(item.message)}</text>
        <text x="${width - 42}" y="${y + 5}" text-anchor="end" font-size="13.5" font-weight="400" fill="${p.secondary}">${esc(item.date)}</text>
      </g>`;
  });

  const body = `
    <g>
      <rect x="36" y="24" width="10" height="10" rx="2" fill="${p.squares[2]}"/>
      <rect x="50" y="24" width="10" height="10" rx="2" fill="${p.squares[3]}"/>
      <rect x="64" y="24" width="10" height="10" rx="2" fill="${p.squares[4]}"/>
      <text x="88" y="34" font-size="13.5" font-weight="700" fill="${p.secondary}">${esc(headerLabel)}</text>
      <line x1="36" y1="50" x2="${width - 36}" y2="50" stroke="${p.border}" stroke-width="1"/>
    </g>

    <line class="branch-line" x1="${lineX}" y1="${firstY}" x2="${lineX}" y2="${lastY}" stroke="${p.squares[2]}" stroke-width="3" stroke-linecap="round" stroke-dasharray="${lineLen}" stroke-dashoffset="0"/>

    ${rowsSvg.join('')}
  `;

  const styles = `
    .branch-line {
      stroke-dashoffset: 0;
      animation: drawBranch ${dur}s ease-out infinite both;
    }
    .commit-row {
      opacity: 1;
      animation: rowPop ${dur}s ease-out infinite both;
    }
    @keyframes drawBranch {
      0%, 2% { stroke-dashoffset: ${lineLen}; opacity: 0.2; }
      18%, 88% { stroke-dashoffset: 0; opacity: 1; }
      94%, 100% { stroke-dashoffset: ${lineLen}; opacity: 0; }
    }
    @keyframes rowPop {
      0%, 2% { opacity: 0; transform: translateX(-10px); }
      8%, 88% { opacity: 1; transform: translateX(0); }
      94%, 100% { opacity: 0; transform: translateX(6px); }
    }
  `;

  return wrapSvg({
    width,
    height,
    title: 'About ZanJhat — git log',
    palette: p,
    styles,
    body,
    textUsed,
  });
}

// ---------------------------------------------------------------------------
// CARD 3: Stack (1280 x 234) — 8 square tiles per row, flipping in one by one
// ---------------------------------------------------------------------------
async function renderStack(config, mode) {
  const p = config.theme[mode];
  const width = 1280;
  const cols = 8;
  const rows = Math.ceil(config.stack.length / cols);
  const tileSize = 136;
  const gap = 16;
  const startX = Math.round((width - (cols * tileSize + (cols - 1) * gap)) / 2);
  const startY = 66;
  const height = startY + rows * tileSize + (rows - 1) * gap + 32;
  const dur = 11.5;

  const titleLabel = 'TECH STACK';
  let textUsed = titleLabel;

  const tiles = config.stack.map((item, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const x = startX + c * (tileSize + gap);
    const y = startY + r * (tileSize + gap);
    const delay = (0.18 + idx * 0.14).toFixed(2);
    textUsed += item.name;

    const iconSvg = renderIcon(item.icon, x + (tileSize - 44) / 2, y + 26, 44, p.accent);

    return `
      <g class="stack-tile" style="animation-delay:${delay}s">
        <rect x="${x}" y="${y}" width="${tileSize}" height="${tileSize}" rx="12" fill="${p.tagBg}" stroke="${p.tagBorder}" stroke-width="1.2"/>
        <rect x="${x + tileSize - 18}" y="${y + 10}" width="8" height="8" rx="1.8" fill="${p.squares[2]}"/>
        ${iconSvg}
        <text x="${x + tileSize / 2}" y="${y + 108}" text-anchor="middle" font-size="14" font-weight="700" fill="${p.text}">${esc(item.name)}</text>
      </g>`;
  });

  const body = `
    <g>
      <rect x="40" y="24" width="10" height="10" rx="2" fill="${p.squares[3]}"/>
      <rect x="54" y="24" width="10" height="10" rx="2" fill="${p.squares[4]}"/>
      <text x="76" y="34" font-size="13.5" font-weight="700" fill="${p.secondary}">${esc(titleLabel)}</text>
    </g>
    ${tiles.join('')}
  `;

  const styles = `
    .stack-tile {
      opacity: 1;
      transform-box: fill-box;
      transform-origin: center;
      animation: tileFlip ${dur}s ease-out infinite both;
    }
    @keyframes tileFlip {
      0%, 2% { opacity: 0; transform: scaleX(0); }
      7%, 88% { opacity: 1; transform: scaleX(1); }
      94%, 100% { opacity: 0; transform: scaleX(0); }
    }
  `;

  return wrapSvg({
    width,
    height,
    title: `Tech Stack: ${config.stack.map((s) => s.name).join(', ')}`,
    palette: p,
    styles,
    body,
    textUsed,
  });
}

// ---------------------------------------------------------------------------
// CARD 4: Stats (630 x 320, half width) — Stacked block towers (log scale)
// ---------------------------------------------------------------------------
async function renderStats(config, data, mode) {
  const p = config.theme[mode];
  const width = 630;
  const height = 320;
  const dur = 12;

  const titleLabel = 'GITHUB STATS';
  let textUsed = titleLabel + (data.isSample ? 'Sample data' : '');

  const metrics = [
    { label: 'Commits', value: data.stats.commits },
    { label: 'PRs', value: data.stats.prs },
    { label: 'Issues', value: data.stats.issues },
    { label: 'Stars', value: data.stats.stars },
    { label: 'Repos', value: data.stats.repos },
  ];

  const maxBlocks = 10;
  const maxRef = Math.max(100, ...metrics.map((m) => m.value));
  const colW = 108;
  const startX = 45;
  const baseY = 264;
  const blockW = 48;
  const blockH = 14;
  const blockGap = 4;

  const towers = metrics.map((m, colIdx) => {
    const valStr = fmtNum(m.value);
    textUsed += m.label + valStr;

    const blocks =
      m.value <= 0
        ? 0
        : Math.max(1, Math.min(maxBlocks, Math.round((Math.log10(m.value + 1) / Math.log10(maxRef + 1)) * maxBlocks)));

    const cx = startX + colIdx * colW + colW / 2;
    const bx = cx - blockW / 2;

    const ghosts = [];
    for (let b = 0; b < maxBlocks; b++) {
      const by = baseY - (b + 1) * (blockH + blockGap);
      ghosts.push(
        `<rect x="${bx}" y="${by}" width="${blockW}" height="${blockH}" rx="3" fill="${p.squares[0]}" opacity="0.55"/>`
      );
    }

    const active = [];
    for (let b = 0; b < blocks; b++) {
      const by = baseY - (b + 1) * (blockH + blockGap);
      const shadeIdx = Math.min(4, 1 + Math.floor((b / Math.max(1, maxBlocks - 1)) * 3.4));
      const delay = (0.15 + colIdx * 0.14 + b * 0.08).toFixed(2);
      active.push(
        `<rect class="drop-blk" x="${bx}" y="${by}" width="${blockW}" height="${blockH}" rx="3" fill="${p.squares[shadeIdx]}" style="animation-delay:${delay}s"/>`
      );
    }

    const numY = baseY - blocks * (blockH + blockGap) - 10;
    const numDelay = (0.25 + colIdx * 0.14 + blocks * 0.08).toFixed(2);

    return `
      <g>
        ${ghosts.join('')}
        ${active.join('')}
        <text class="val-lbl" x="${cx}" y="${numY}" text-anchor="middle" font-size="16" font-weight="700" fill="${p.text}" style="animation-delay:${numDelay}s">${esc(valStr)}</text>
        <text x="${cx}" y="${baseY + 26}" text-anchor="middle" font-size="13" font-weight="400" fill="${p.secondary}">${esc(m.label)}</text>
      </g>`;
  });

  const body = `
    <g>
      <rect x="28" y="22" width="10" height="10" rx="2" fill="${p.squares[3]}"/>
      <rect x="42" y="22" width="10" height="10" rx="2" fill="${p.squares[4]}"/>
      <text x="62" y="32" font-size="13.5" font-weight="700" fill="${p.secondary}">${esc(titleLabel)}</text>
      ${data.isSample ? sampleBadge(width - 118, 16, p) : ''}
    </g>
    ${towers.join('')}
  `;

  const styles = `
    .drop-blk {
      opacity: 1;
      animation: dropIn ${dur}s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
    }
    .val-lbl {
      opacity: 1;
      animation: numFade ${dur}s ease-out infinite both;
    }
    @keyframes dropIn {
      0%, 2% { opacity: 0; transform: translateY(-28px); }
      7%, 88% { opacity: 1; transform: translateY(0); }
      94%, 100% { opacity: 0; transform: translateY(6px); }
    }
    @keyframes numFade {
      0%, 2% { opacity: 0; }
      7%, 88% { opacity: 1; }
      94%, 100% { opacity: 0; }
    }
  `;

  return wrapSvg({
    width,
    height,
    title: 'GitHub Stats',
    palette: p,
    styles,
    body,
    textUsed,
  });
}

// ---------------------------------------------------------------------------
// CARD 5: Languages (630 x 320, half width) — 10x10 grid (1% each) + legend
// ---------------------------------------------------------------------------
function allocate100Squares(languages) {
  if (!languages || languages.length === 0) {
    return [{ name: 'None', pct: 100 }];
  }
  const top = languages.slice(0, 5);
  const restSize = languages.slice(5).reduce((s, l) => s + l.size, 0);
  const items = top.map((l) => ({ name: l.name, size: l.size }));
  if (restSize > 0) items.push({ name: 'Other', size: restSize });

  const total = items.reduce((s, i) => s + i.size, 0) || 1;
  const raw = items.map((i) => ({
    name: i.name,
    exact: (i.size / total) * 100,
    pct: Math.floor((i.size / total) * 100),
  }));
  let sum = raw.reduce((s, i) => s + i.pct, 0);
  const byRem = [...raw].sort((a, b) => (b.exact - b.pct) - (a.exact - a.pct));
  let k = 0;
  while (sum < 100 && k < byRem.length) {
    byRem[k].pct += 1;
    sum += 1;
    k = (k + 1) % byRem.length;
  }
  return raw.filter((i) => i.pct > 0);
}

async function renderLanguages(config, data, mode) {
  const p = config.theme[mode];
  const width = 630;
  const height = 320;
  const dur = 12.5;

  const titleLabel = 'LANGUAGES';
  let textUsed = titleLabel + (data.isSample ? 'Sample data' : '');

  const allocated = allocate100Squares(data.languages);
  const langPalette =
    mode === 'light'
      ? ['#005F75', '#0099B8', '#38BCD4', '#7DD8E8', '#3E6B7E', '#8CAAB3']
      : ['#67E8F9', '#00B4D8', '#0E7B94', '#165E73', '#3A8296', '#2A4A54'];

  const cellColors = [];
  allocated.forEach((lang, idx) => {
    const col = langPalette[idx % langPalette.length];
    for (let i = 0; i < lang.pct; i++) cellColors.push(col);
  });

  const gx = 32;
  const gy = 68;
  const sq = 19;
  const gap = 3;
  const rects = [];
  for (let i = 0; i < 100; i++) {
    const r = Math.floor(i / 10);
    const c = i % 10;
    const x = gx + c * (sq + gap);
    const y = gy + r * (sq + gap);
    const delay = (0.1 + i * 0.018).toFixed(2);
    rects.push(
      `<rect x="${x}" y="${y}" width="${sq}" height="${sq}" rx="3.5" fill="${p.squares[0]}" opacity="0.55"/>`
    );
    rects.push(
      `<rect class="lang-sq" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="3.5" fill="${cellColors[i] || p.squares[1]}" style="animation-delay:${delay}s"/>`
    );
  }

  const lx = 286;
  const ly = 86;
  const legendRows = allocated.map((lang, idx) => {
    const y = ly + idx * 36;
    const col = langPalette[idx % langPalette.length];
    const pctStr = `${lang.pct}%`;
    textUsed += lang.name + pctStr;
    const delay = (0.3 + idx * 0.22).toFixed(2);
    return `
      <g class="leg-row" style="animation-delay:${delay}s">
        <rect x="${lx}" y="${y - 12}" width="15" height="15" rx="3.5" fill="${col}"/>
        <text x="${lx + 26}" y="${y + 1}" font-size="15" font-weight="700" fill="${p.text}">${esc(lang.name)}</text>
        <text x="${width - 34}" y="${y + 1}" text-anchor="end" font-size="14.5" font-weight="400" fill="${p.secondary}">${esc(pctStr)}</text>
      </g>`;
  });

  const body = `
    <g>
      <rect x="28" y="22" width="10" height="10" rx="2" fill="${p.squares[3]}"/>
      <rect x="42" y="22" width="10" height="10" rx="2" fill="${p.squares[4]}"/>
      <text x="62" y="32" font-size="13.5" font-weight="700" fill="${p.secondary}">${esc(titleLabel)}</text>
      ${data.isSample ? sampleBadge(width - 118, 16, p) : ''}
    </g>
    <g>${rects.join('')}</g>
    <g>${legendRows.join('')}</g>
  `;

  const styles = `
    .lang-sq {
      opacity: 1;
      transform-box: fill-box;
      transform-origin: center;
      animation: sqFill ${dur}s ease-out infinite both;
    }
    .leg-row {
      opacity: 1;
      animation: legFade ${dur}s ease-out infinite both;
    }
    @keyframes sqFill {
      0%, 1.5% { opacity: 0; transform: scale(0.4); }
      5%, 88% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0; transform: scale(0.4); }
    }
    @keyframes legFade {
      0%, 2% { opacity: 0; transform: translateX(8px); }
      8%, 88% { opacity: 1; transform: translateX(0); }
      94%, 100% { opacity: 0; transform: translateX(4px); }
    }
  `;

  return wrapSvg({
    width,
    height,
    title: 'Top Languages',
    palette: p,
    styles,
    body,
    textUsed,
  });
}

// ---------------------------------------------------------------------------
// CARD 6: Streak (1280 x 290) — Full year graph + crisp cyan longest-streak highlight
// ---------------------------------------------------------------------------
async function renderStreak(config, data, mode) {
  const p = config.theme[mode];
  const width = 1280;
  const height = 290;
  const dur = 13.5;

  const cal = data.calendar;
  const titleLabel = 'CONTRIBUTION STREAK';
  let textUsed =
    titleLabel +
    'LessMoreLongest streakTotal ContributionsCurrent StreakLongest Streakdaysday' +
    (data.isSample ? 'Sample data' : '');

  const gx = 38;
  const gy = 86;
  const sq = 13;
  const gap = 3;
  const pitch = sq + gap;

  const longestMap = new Map();
  (cal.longestDates || []).forEach((d, idx) => longestMap.set(d, idx));

  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthLabels = [];
  let lastMonth = -1;
  let lastLabelWeek = -4;

  const baseRects = [];
  const streakRects = [];

  // Refined cyan highlight for longest streak (vivid cyan, never blinding white)
  const streakFill = mode === 'dark' ? '#00C8E8' : '#007B99';
  const streakStroke = mode === 'dark' ? '#67E8F9' : '#003B4D';

  cal.weeks.forEach((week, wIdx) => {
    const firstDay = week[0];
    if (firstDay) {
      const m = new Date(`${firstDay.date}T00:00:00Z`).getUTCMonth();
      if (m !== lastMonth) {
        lastMonth = m;
        // Avoid crowded labels at the very start (wIdx 0..1) or within 3 weeks of previous label
        if (wIdx >= 2 && wIdx - lastLabelWeek >= 3 && wIdx <= cal.weeks.length - 2) {
          lastLabelWeek = wIdx;
          const lbl = months[m];
          textUsed += lbl;
          monthLabels.push(
            `<text x="${gx + wIdx * pitch}" y="${gy - 12}" font-size="11.5" font-weight="400" fill="${p.secondary}">${lbl}</text>`
          );
        }
      }
    }

    week.forEach((day, dIdx) => {
      const x = gx + wIdx * pitch;
      const y = gy + dIdx * pitch;
      const delay = (0.08 + (wIdx / Math.max(1, cal.weeks.length)) * 1.15).toFixed(2);
      baseRects.push(
        `<rect class="cal-sq" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="2.8" fill="${p.squares[day.level] || p.squares[0]}" style="animation-delay:${delay}s"/>`
      );

      if (longestMap.has(day.date)) {
        const order = longestMap.get(day.date);
        const sDelay = (1.55 + order * 0.065).toFixed(2);
        streakRects.push(
          `<rect class="str-sq" x="${x + 0.5}" y="${y + 0.5}" width="${sq - 1}" height="${sq - 1}" rx="2.6" fill="${streakFill}" stroke="${streakStroke}" stroke-width="1.3" style="animation-delay:${sDelay}s"/>`
        );
      }
    });
  });

  // Legend below graph (includes clear Longest streak indicator!)
  const legY = gy + 7 * pitch + 24;
  const legendSquares = p.squares
    .map((c, i) => `<rect x="${gx + 44 + i * 17}" y="${legY - 10}" width="12" height="12" rx="2.5" fill="${c}"/>`)
    .join('');

  const rx = 932;
  const totalStr = fmtNum(cal.totalContributions);
  const firstDate = cal.weeks[0]?.[0]?.date;
  const lastWeek = cal.weeks[cal.weeks.length - 1];
  const lastDate = lastWeek?.[lastWeek.length - 1]?.date;
  const totalRange = fmtRange(firstDate, lastDate);

  const curStr = `${cal.current} ${cal.current === 1 ? 'day' : 'days'}`;
  const curRange = fmtRange(cal.currentStart, cal.currentEnd);

  const longStr = `${cal.longest} ${cal.longest === 1 ? 'day' : 'days'}`;
  const longRange = fmtRange(cal.longestStart, cal.longestEnd);

  textUsed += totalStr + totalRange + curStr + curRange + longStr + longRange;

  const body = `
    <g>
      <rect x="38" y="24" width="10" height="10" rx="2" fill="${p.squares[3]}"/>
      <rect x="52" y="24" width="10" height="10" rx="2" fill="${p.squares[4]}"/>
      <text x="72" y="34" font-size="13.5" font-weight="700" fill="${p.secondary}">${esc(titleLabel)}</text>
      ${data.isSample ? sampleBadge(806, 18, p) : ''}
    </g>

    <g>${monthLabels.join('')}</g>
    <g>${baseRects.join('')}</g>
    <g>${streakRects.join('')}</g>

    <g>
      <text x="${gx}" y="${legY}" font-size="11.5" fill="${p.secondary}">Less</text>
      ${legendSquares}
      <text x="${gx + 136}" y="${legY}" font-size="11.5" fill="${p.secondary}">More</text>
      <rect x="${gx + 194}" y="${legY - 10}" width="12" height="12" rx="2.5" fill="${streakFill}" stroke="${streakStroke}" stroke-width="1.3"/>
      <text x="${gx + 214}" y="${legY}" font-size="11.5" fill="${p.secondary}">Longest streak</text>
    </g>

    <line x1="908" y1="30" x2="908" y2="${height - 30}" stroke="${p.border}" stroke-width="1"/>

    <g class="stat-panel">
      <text x="${rx}" y="62" font-size="12" font-weight="700" fill="${p.secondary}">TOTAL CONTRIBUTIONS</text>
      <text x="${rx}" y="92" font-size="26" font-weight="700" fill="${p.text}">${esc(totalStr)}</text>
      <text x="${rx}" y="111" font-size="11.5" fill="${p.secondary}">${esc(totalRange)}</text>

      <text x="${rx}" y="148" font-size="12" font-weight="700" fill="${p.secondary}">CURRENT STREAK</text>
      <text x="${rx}" y="176" font-size="22" font-weight="700" fill="${p.text}">${esc(curStr)}</text>
      <text x="${rx}" y="194" font-size="11.5" fill="${p.secondary}">${esc(curRange)}</text>

      <text x="${rx}" y="228" font-size="12" font-weight="700" fill="${p.accent}">LONGEST STREAK</text>
      <text x="${rx}" y="256" font-size="22" font-weight="700" fill="${p.accent}">${esc(longStr)}</text>
      <text x="${rx}" y="274" font-size="11.5" fill="${p.secondary}">${esc(longRange)}</text>
    </g>
  `;

  const styles = `
    .cal-sq {
      opacity: 1;
      animation: calPop ${dur}s ease-out infinite both;
    }
    .str-sq {
      opacity: 1;
      transform-box: fill-box;
      transform-origin: center;
      animation: strLit ${dur}s ease-out infinite both;
    }
    .stat-panel {
      opacity: 1;
      animation: panelFade ${dur}s ease-out infinite both;
    }
    @keyframes calPop {
      0%, 1% { opacity: 0; }
      5%, 88% { opacity: 1; }
      94%, 100% { opacity: 0; }
    }
    @keyframes strLit {
      0%, 3% { opacity: 0; transform: scale(0.6); }
      7% { opacity: 1; transform: scale(1.14); }
      11%, 87% { opacity: 1; transform: scale(1); }
      93%, 100% { opacity: 0; transform: scale(0.6); }
    }
    @keyframes panelFade {
      0%, 4% { opacity: 0; transform: translateX(8px); }
      12%, 88% { opacity: 1; transform: translateX(0); }
      94%, 100% { opacity: 0; transform: translateX(4px); }
    }
  `;

  return wrapSvg({
    width,
    height,
    title: `Contribution Streak: ${totalStr} total, ${longStr} longest`,
    palette: p,
    styles,
    body,
    textUsed,
  });
}

// ---------------------------------------------------------------------------
// CARD 7a: Projects Heading (1280 x 64)
// ---------------------------------------------------------------------------
async function renderProjectsHeading(config, mode) {
  const p = config.theme[mode];
  const width = 1280;
  const height = 64;
  const dur = 10.5;
  const titleLabel = 'FEATURED PROJECTS';
  const countLabel = `${config.projects.length} repositories`;
  const textUsed = titleLabel + countLabel;

  const squares = Array.from({ length: 8 }, (_, i) => {
    const shade = p.squares[(i % 4) + 1];
    const delay = (0.1 + i * 0.08).toFixed(2);
    return `<rect class="h-sq" x="${38 + i * 16}" y="25" width="12" height="12" rx="2.5" fill="${shade}" style="animation-delay:${delay}s"/>`;
  }).join('');

  const body = `
    <g>${squares}</g>
    <text x="178" y="36.5" font-size="15" font-weight="700" fill="${p.text}">${esc(titleLabel)}</text>
    <text x="${width - 38}" y="36.5" text-anchor="end" font-size="13" font-weight="400" fill="${p.secondary}">${esc(countLabel)}</text>
  `;

  const styles = `
    .h-sq {
      opacity: 1;
      transform-box: fill-box;
      transform-origin: center;
      animation: sqPop ${dur}s ease-out infinite both;
    }
    @keyframes sqPop {
      0%, 2% { opacity: 0; transform: scale(0.4); }
      7%, 88% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0; transform: scale(0.4); }
    }
  `;

  return wrapSvg({
    width,
    height,
    title: 'Featured Projects',
    palette: p,
    styles,
    body,
    textUsed,
  });
}

// ---------------------------------------------------------------------------
// CARD 7b: Project Card (630 x 220, half width)
// ---------------------------------------------------------------------------
async function renderProjectCard(config, project, index, mode) {
  const p = config.theme[mode];
  const width = 630;
  const height = 220;
  const dur = 11.5;

  const descLines = wrapText(project.description, 52).slice(0, 3);
  let textUsed = project.name + descLines.join('') + project.language + project.tags.join('');

  const mosaic = [];
  const rand = mulberry32(9001 + index * 37);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const lvl = 1 + Math.floor(rand() * 4);
      const delay = (0.15 + (r + c) * 0.1).toFixed(2);
      mosaic.push(
        `<rect class="m-sq" x="${width - 78 + c * 15}" y="${26 + r * 15}" width="11" height="11" rx="2.2" fill="${p.squares[lvl]}" style="animation-delay:${delay}s"/>`
      );
    }
  }

  let tagX = 128;
  const tagY = height - 46;
  const tagsSvg = project.tags.map((tag, tIdx) => {
    const w = Math.max(54, tag.length * 8.2 + 20);
    const delay = (0.45 + tIdx * 0.14).toFixed(2);
    const out = `
      <g class="tag-pill" style="animation-delay:${delay}s">
        <rect x="${tagX}" y="${tagY}" width="${w.toFixed(0)}" height="24" rx="6" fill="${p.tagBg}" stroke="${p.tagBorder}" stroke-width="1"/>
        <text x="${(tagX + w / 2).toFixed(1)}" y="${tagY + 15.5}" text-anchor="middle" font-size="11.5" font-weight="400" fill="${p.secondary}">${esc(tag)}</text>
      </g>`;
    tagX += w + 8;
    return out;
  });

  const descSvg = descLines
    .map(
      (line, i) =>
        `<text x="32" y="${96 + i * 22}" font-size="14" font-weight="400" fill="${p.secondary}">${esc(line)}</text>`
    )
    .join('');

  const body = `
    <g>${mosaic.join('')}</g>

    <g class="proj-head">
      <rect x="32" y="30" width="24" height="24" rx="5" fill="${p.tagBg}" stroke="${p.tagBorder}" stroke-width="1.2"/>
      <rect x="38" y="36" width="5" height="5" rx="1" fill="${p.squares[3]}"/>
      <rect x="45" y="36" width="5" height="5" rx="1" fill="${p.squares[2]}"/>
      <rect x="38" y="43" width="5" height="5" rx="1" fill="${p.squares[2]}"/>
      <rect x="45" y="43" width="5" height="5" rx="1" fill="${p.squares[4]}"/>
      <text x="68" y="48.5" font-size="20" font-weight="700" fill="${p.text}">${esc(project.name)}</text>
    </g>

    <g class="proj-body">${descSvg}</g>

    <g class="proj-foot">
      <rect x="32" y="${tagY + 6}" width="12" height="12" rx="3" fill="${p.accent}"/>
      <text x="52" y="${tagY + 16.5}" font-size="13.5" font-weight="700" fill="${p.text}">${esc(project.language)}</text>
      ${tagsSvg.join('')}
    </g>
  `;

  const styles = `
    .m-sq {
      opacity: 1;
      transform-box: fill-box;
      transform-origin: center;
      animation: mPop ${dur}s ease-out infinite both;
    }
    .proj-head, .proj-body {
      opacity: 1;
      animation: fadeUp ${dur}s ease-out infinite both;
    }
    .tag-pill {
      opacity: 1;
      transform-box: fill-box;
      transform-origin: center;
      animation: mPop ${dur}s ease-out infinite both;
    }
    @keyframes mPop {
      0%, 2% { opacity: 0; transform: scale(0.45); }
      7%, 88% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0; transform: scale(0.45); }
    }
    @keyframes fadeUp {
      0%, 2% { opacity: 0; transform: translateY(6px); }
      8%, 88% { opacity: 1; transform: translateY(0); }
      94%, 100% { opacity: 0; transform: translateY(4px); }
    }
  `;

  return wrapSvg({
    width,
    height,
    title: `${project.name} — ${project.description}`,
    palette: p,
    styles,
    body,
    textUsed,
  });
}

// ---------------------------------------------------------------------------
// CARD 8: Link Button Card (305 x 84)
// ---------------------------------------------------------------------------
async function renderLinkCard(config, link, index, mode) {
  const p = config.theme[mode];
  const width = 305;
  const height = 84;
  const dur = 10.5;

  // Smart sublabel sizing so long emails never crowd the corner squares
  const isLong = link.sublabel.length > 18;
  const sub = link.sublabel.length > 23 ? link.sublabel.slice(0, 22) + '...' : link.sublabel;
  const subFontSize = isLong ? 10.5 : 12;
  const textUsed = link.label + sub;

  const iconSvg = renderIcon(link.icon, 26, 28, 28, p.accent);
  const cornerSquares = [
    [0, 0, 2],
    [1, 0, 3],
    [0, 1, 3],
    [1, 1, 4],
  ]
    .map(([c, r, lvl], i) => {
      const delay = (0.15 + index * 0.1 + i * 0.09).toFixed(2);
      return `<rect class="l-sq" x="${width - 38 + c * 11}" y="${31 + r * 11}" width="8.5" height="8.5" rx="2" fill="${p.squares[lvl]}" style="animation-delay:${delay}s"/>`;
    })
    .join('');

  const body = `
    <g class="l-icon">
      <rect x="16" y="18" width="48" height="48" rx="10" fill="${p.tagBg}" stroke="${p.tagBorder}" stroke-width="1.2"/>
      ${iconSvg}
    </g>
    <g class="l-text">
      <text x="76" y="38" font-size="16" font-weight="700" fill="${p.text}">${esc(link.label)}</text>
      <text x="76" y="57.5" font-size="${subFontSize}" font-weight="400" fill="${p.secondary}">${esc(sub)}</text>
    </g>
    <g>${cornerSquares}</g>
  `;

  const styles = `
    .l-sq {
      opacity: 1;
      transform-box: fill-box;
      transform-origin: center;
      animation: sqPop ${dur}s ease-out infinite both;
    }
    .l-icon, .l-text {
      opacity: 1;
      animation: fadeIn ${dur}s ease-out infinite both;
    }
    @keyframes sqPop {
      0%, 2% { opacity: 0; transform: scale(0.35); }
      7%, 88% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0; transform: scale(0.35); }
    }
    @keyframes fadeIn {
      0%, 2% { opacity: 0; }
      7%, 88% { opacity: 1; }
      94%, 100% { opacity: 0; }
    }
  `;

  return wrapSvg({
    width,
    height,
    title: `${link.label} (${link.sublabel})`,
    palette: p,
    styles,
    body,
    textUsed,
  });
}

// ---------------------------------------------------------------------------
// CARD 9: Footer (1280 x 96) — git push origin main + square bar + Everything up-to-date
// ---------------------------------------------------------------------------
async function renderFooter(config, mode) {
  const p = config.theme[mode];
  const width = 1280;
  const height = 96;
  const dur = 11;

  const cmd = '$ git push origin main';
  const done = 'Everything up-to-date';
  const textUsed = cmd + done;

  const barCount = 26;
  const barX = 360;
  const barY = 39;
  const sq = 16;
  const gap = 5;

  const barSquares = [];
  for (let i = 0; i < barCount; i++) {
    const x = barX + i * (sq + gap);
    const delay = (0.3 + i * 0.065).toFixed(2);
    const shadeIdx = Math.min(4, 1 + Math.floor((i / (barCount - 1)) * 3.5));
    barSquares.push(
      `<rect x="${x}" y="${barY}" width="${sq}" height="${sq}" rx="3.2" fill="${p.squares[0]}" opacity="0.65"/>`
    );
    barSquares.push(
      `<rect class="bar-sq" x="${x}" y="${barY}" width="${sq}" height="${sq}" rx="3.2" fill="${p.squares[shadeIdx]}" style="animation-delay:${delay}s"/>`
    );
  }

  const body = `
    <text class="cmd-txt" x="40" y="53" font-size="16" font-weight="700" fill="${p.text}">${esc(cmd)}</text>
    <g>${barSquares.join('')}</g>
    <text class="done-txt" x="${width - 40}" y="53" text-anchor="end" font-size="15.5" font-weight="700" fill="${p.accent}">${esc(done)}</text>
  `;

  const styles = `
    .cmd-txt {
      opacity: 1;
      animation: cmdIn ${dur}s ease-out infinite both;
    }
    .bar-sq {
      opacity: 1;
      transform-box: fill-box;
      transform-origin: center;
      animation: barFill ${dur}s ease-out infinite both;
    }
    .done-txt {
      opacity: 1;
      animation: doneIn ${dur}s ease-out infinite both;
    }
    @keyframes cmdIn {
      0%, 1% { opacity: 0; }
      5%, 89% { opacity: 1; }
      95%, 100% { opacity: 0; }
    }
    @keyframes barFill {
      0%, 2% { opacity: 0; transform: scale(0.4); }
      6%, 88% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0; transform: scale(0.4); }
    }
    @keyframes doneIn {
      0%, 19% { opacity: 0; transform: translateX(-6px); }
      25%, 88% { opacity: 1; transform: translateX(0); }
      94%, 100% { opacity: 0; transform: translateX(4px); }
    }
  `;

  return wrapSvg({
    width,
    height,
    title: 'git push origin main — Everything up-to-date',
    palette: p,
    styles,
    body,
    textUsed,
  });
}

// ---------------------------------------------------------------------------
// README.md Generator (<picture> with prefers-color-scheme, compact rows)
// ---------------------------------------------------------------------------
function pictureTag(baseName, alt, widthAttr) {
  return `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${baseName}-dark.svg"><source media="(prefers-color-scheme: light)" srcset="profile/cards/${baseName}-light.svg"><img alt="${esc(alt)}" src="profile/cards/${baseName}-light.svg" width="${widthAttr}"></picture>`;
}

function generateReadme(config) {
  const projectLinks = config.projects
    .map((proj, idx) => `<a href="${esc(proj.url)}">${pictureTag(`project-${idx}`, `${proj.name}: ${proj.description}`, '49%')}</a>`)
    .join('&nbsp;');

  const socialLinks = config.links
    .map((link, idx) => `<a href="${esc(link.url)}">${pictureTag(`link-${idx}`, `${link.label} — ${link.sublabel}`, '23%')}</a>`)
    .join('&nbsp;');

  return `<div align="center">

${pictureTag('header', `${config.name} — ${config.role}, ${config.location}`, '100%')}

${pictureTag('about', `About ${config.name} — git log`, '100%')}

${pictureTag('stack', `Tech Stack: ${config.stack.map((s) => s.name).join(', ')}`, '100%')}

<p>${pictureTag('stats', `${config.name} GitHub Stats`, '49%')}&nbsp;${pictureTag('languages', `${config.name} Top Languages`, '49%')}</p>

${pictureTag('streak', `${config.name} Contribution Streak`, '100%')}

${pictureTag('projects-heading', 'Featured Projects', '100%')}

<p>${projectLinks}</p>

<p>${socialLinks}</p>

${pictureTag('footer', 'git push origin main — Everything up-to-date', '100%')}

</div>
`;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  await loadFonts();
  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  const data = await loadGithubData(config.username);
  const avatarGrid = config.avatar?.mode === 'photo' ? await processAvatar(config) : null;

  await fs.mkdir(CARDS_DIR, { recursive: true });

  const jobs = [];
  const queueCard = (name, fn) => {
    jobs.push(
      fn('light').then((svg) => fs.writeFile(path.join(CARDS_DIR, `${name}-light.svg`), svg, 'utf8')),
      fn('dark').then((svg) => fs.writeFile(path.join(CARDS_DIR, `${name}-dark.svg`), svg, 'utf8'))
    );
  };

  queueCard('header', (m) => renderHeader(config, avatarGrid, m));
  queueCard('about', (m) => renderAbout(config, m));
  queueCard('stack', (m) => renderStack(config, m));
  queueCard('stats', (m) => renderStats(config, data, m));
  queueCard('languages', (m) => renderLanguages(config, data, m));
  queueCard('streak', (m) => renderStreak(config, data, m));
  queueCard('projects-heading', (m) => renderProjectsHeading(config, m));

  config.projects.forEach((proj, idx) => {
    queueCard(`project-${idx}`, (m) => renderProjectCard(config, proj, idx, m));
  });

  config.links.forEach((link, idx) => {
    queueCard(`link-${idx}`, (m) => renderLinkCard(config, link, idx, m));
  });

  queueCard('footer', (m) => renderFooter(config, m));

  await Promise.all(jobs);

  const readme = generateReadme(config);
  await fs.writeFile(README_PATH, readme, 'utf8');

  console.log(
    `Rendered ${jobs.length} SVG cards into profile/cards/ (${data.isSample ? 'sample data' : 'live GitHub data'}) and updated README.md.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
