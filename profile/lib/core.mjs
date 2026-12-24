/**
 * Shared drawing primitives for the profile cards: palette, text helpers,
 * the SVG card builder, icon lookup and the photo-to-square-grid step.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import subsetFont from 'subset-font';
import * as simpleIcons from 'simple-icons';

export const PROFILE_DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const ROOT = path.resolve(PROFILE_DIR, '..');
export const CARDS_DIR = path.join(PROFILE_DIR, 'cards');
export const FONT_DIR = path.join(ROOT, 'node_modules', '@fontsource', 'jetbrains-mono', 'files');

export const LOOP = 12; // seconds: build -> hold -> clear, inside the 10–14s band
export const CHAR_W = 0.6; // JetBrains Mono advance width (em)
export const FONT_STACK = "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

export const THEMES = {
  light: {
    name: 'light',
    card: '#FBF3EC',
    border: '#EAD3CC',
    text: '#1E0B0C',
    muted: '#7A5E5A',
    sq0: '#F1E2DD',
    sq1: '#F7C6BF',
    sq2: '#F08A80',
    sq3: '#E1141A',
    sq4: '#9A0B10',
    accent: '#E1141A',
    accentDeep: '#9A0B10',
    iconTile: '#E1141A',
    iconInk: '#FFFFFF',
    // index 0 = darkest photo cell, index 6 = lightest photo cell
    photoShades: ['#9A0B10', '#C40F15', '#E1141A', '#EC5A52', '#F08A80', '#F3A59D', '#F7C6BF'],
    langColors: ['#E1141A', '#9A0B10', '#F08A80', '#6E070B', '#C40F15', '#F3A59D', '#F7C6BF'],
  },
  dark: {
    name: 'dark',
    card: '#140A0B',
    border: '#2E1A1C',
    text: '#FBF3EC',
    muted: '#A98F8B',
    sq0: '#24100F',
    sq1: '#5A0D12',
    sq2: '#9A1218',
    sq3: '#E1141A',
    sq4: '#FF5A5E',
    accent: '#FF5A5E',
    accentDeep: '#E1141A',
    iconTile: '#E1141A',
    iconInk: '#FFFFFF',
    // flipped on purpose: shadows become the bright shades, highlights go deep
    photoShades: ['#FF5A5E', '#F53B40', '#E1141A', '#C01318', '#9A1218', '#7A0E14', '#5A0D12'],
    langColors: ['#FF5A5E', '#9A1218', '#F53B40', '#5A0D12', '#E1141A', '#C01318', '#7A0E14'],
  },
};

export const LANGUAGE_COLORS = {
  TypeScript: '#3178C6',
  JavaScript: '#F7DF1E',
  HTML: '#E34F26',
  CSS: '#663399',
  Python: '#3776AB',
  MDX: '#FCB32C',
  Shell: '#89E051',
  JSON: '#8B949E',
  SQL: '#E38C00',
  Java: '#B07219',
  'C++': '#F34B7D',
  'Jupyter Notebook': '#DA5B0B',
  Other: '#E1141A',
};

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

export function esc(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function num(value) {
  const rounded = Math.round(Number(value) * 100) / 100;
  return Object.is(rounded, -0) ? '0' : String(rounded);
}

export function fmt(value) {
  return Math.round(Number(value) || 0).toLocaleString('en-US');
}

export function textWidth(str, size, ls = 0) {
  const s = String(str);
  return s.length * size * CHAR_W + Math.max(0, s.length - 1) * ls;
}

export function fitFontSize(str, maxWidth, baseSize, minSize = 11, ls = 0) {
  let size = baseSize;
  while (size > minSize && textWidth(str, size, ls) > maxWidth) size -= 0.5;
  return Math.max(size, minSize);
}

export function hash32(...values) {
  let h = 2166136261 >>> 0;
  for (const value of values) {
    const s = String(value);
    for (let i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    h ^= 0x9e3779b9;
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

export function rand01(...values) {
  return hash32(...values) / 4294967296;
}

export function shortHash(message, date) {
  return createHash('sha1').update(`${message}|${date}`).digest('hex').slice(0, 7);
}

export function slugify(value) {
  return (
    String(value)
      .normalize('NFKD')
      .replace(/[^\w\s-]/g, '')
      .trim()
      .toLowerCase()
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'item'
  );
}

export function wrapLines(text, maxChars, maxLines = 2) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);

  let kept = lines.slice(0, maxLines);
  if (lines.length > maxLines && kept.length) {
    const rest = lines.slice(maxLines - 1).join(' ');
    kept[maxLines - 1] = rest;
  }

  return kept.map((line) => {
    if (line.length <= maxChars) return line;
    return `${line.slice(0, Math.max(1, maxChars - 3)).replace(/\s+\S*$/, '')}...`;
  });
}

/* ------------------------------------------------------------------ */
/* JetBrains Mono: subset per weight, only the glyphs the card uses    */
/* ------------------------------------------------------------------ */

const fontCache = new Map();

async function subsetBase64(weight, chars) {
  const glyphs = [...new Set([...chars, ' '])].sort().join('');
  const key = `${weight}|${glyphs}`;
  if (fontCache.has(key)) return fontCache.get(key);

  const fontPath = path.join(FONT_DIR, `jetbrains-mono-latin-${weight}-normal.woff2`);
  const source = await fs.readFile(fontPath);
  const subset = await subsetFont(source, glyphs, { targetFormat: 'woff2' });
  const encoded = subset.toString('base64');
  fontCache.set(key, encoded);
  return encoded;
}

/* ------------------------------------------------------------------ */
/* Card builder                                                        */
/* ------------------------------------------------------------------ */

export class Card {
  constructor({ width, height, theme, title, desc = '' }) {
    this.w = width;
    this.h = height;
    this.theme = theme;
    this.title = title;
    this.desc = desc;
    this.defs = [];
    this.css = [];
    this.body = [];
    this.chars = { 400: new Set(), 600: new Set(), 700: new Set() };
  }

  add(markup) {
    this.body.push(markup);
    return this;
  }

  def(markup) {
    this.defs.push(markup);
    return this;
  }

  style(css) {
    this.css.push(css);
    return this;
  }

  track(str, weight) {
    if (!this.chars[weight]) this.chars[weight] = new Set();
    for (const ch of String(str)) this.chars[weight].add(ch);
  }

  text(str, options = {}) {
    const {
      x,
      y,
      size = 16,
      weight = 400,
      fill = this.theme.text,
      anchor = 'start',
      ls = 0,
      opacity = 1,
      cls = '',
      delay = null,
      extra = '',
    } = options;

    this.track(str, weight);
    const attrs = [
      `x="${num(x)}"`,
      `y="${num(y)}"`,
      `font-size="${num(size)}"`,
      `font-weight="${weight}"`,
      `fill="${fill}"`,
    ];
    if (anchor !== 'start') attrs.push(`text-anchor="${anchor}"`);
    if (ls) attrs.push(`letter-spacing="${num(ls)}"`);
    if (opacity !== 1) attrs.push(`opacity="${num(opacity)}"`);
    if (cls) attrs.push(`class="${cls}"`);
    if (delay !== null) attrs.push(`style="animation-delay:${num(delay)}s"`);
    if (extra) attrs.push(extra);
    return `<text ${attrs.join(' ')}>${esc(str)}</text>`;
  }

  async finalize() {
    const faces = [];
    for (const weight of [400, 600, 700]) {
      const chars = this.chars[weight];
      if (!chars || !chars.size) continue;
      const b64 = await subsetBase64(weight, chars);
      faces.push(
        `@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:${weight};src:url(data:font/woff2;base64,${b64}) format('woff2');}`
      );
    }

    const baseCss = [
      `text{font-family:${FONT_STACK};font-variant-ligatures:none;}`,
      '@media (prefers-reduced-motion: reduce){*{animation:none!important;transition:none!important;}}',
    ].join('');

    return [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${this.w}" height="${this.h}" viewBox="0 0 ${this.w} ${this.h}" role="img" aria-labelledby="cardTitle cardDesc">`,
      `<title id="cardTitle">${esc(this.title)}</title>`,
      `<desc id="cardDesc">${esc(this.desc || this.title)}</desc>`,
      this.defs.length ? `<defs>${this.defs.join('')}</defs>` : '',
      `<style>${faces.join('')}${baseCss}${this.css.join('')}</style>`,
      this.body.join('\n'),
      '</svg>',
      '',
    ]
      .filter(Boolean)
      .join('\n');
  }
}

export function frame(card, rx = 28) {
  const { theme, w, h } = card;
  card.add(`<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="${rx}" fill="${theme.card}"/>`);
  card.add(
    `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="${rx}" fill="none" stroke="${theme.border}" stroke-width="2"/>`
  );
}

/** Small accent square + spaced uppercase label, used at the top of data cards. */
export function cardLabel(card, text, x, y, fill = card.theme.muted) {
  const { theme } = card;
  card.add(`<rect x="${num(x)}" y="${num(y - 9.5)}" width="8" height="8" rx="2" fill="${theme.accent}"/>`);
  card.add(
    card.text(text, {
      x: x + 18,
      y,
      size: 14.5,
      weight: 700,
      fill,
      ls: 1.9,
    })
  );
  return x + 18 + textWidth(text, 14.5, 1.9);
}

export function sampleBadge(card, xRight, y = 26) {
  const { theme } = card;
  const label = 'Sample data';
  const size = 13;
  const tw = textWidth(label, size);
  const w = tw + 38;
  const h = 26;
  const x = xRight - w;
  card.add(
    `<rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${h}" rx="8" fill="${theme.sq0}" stroke="${theme.border}" stroke-width="1.2"/>`
  );
  card.add(`<rect x="${num(x + 11)}" y="${num(y + 9.5)}" width="7" height="7" rx="1.8" fill="${theme.accent}"/>`);
  card.add(card.text(label, { x: x + 25, y: y + 17, size, weight: 600, fill: theme.muted }));
  return w;
}

/* ------------------------------------------------------------------ */
/* Icons: simple-icons, with hand-drawn line fallbacks                  */
/* ------------------------------------------------------------------ */

const SIMPLE_BY_SLUG = new Map();
for (const value of Object.values(simpleIcons)) {
  if (value && typeof value === 'object' && value.slug && value.path) {
    SIMPLE_BY_SLUG.set(value.slug, value);
  }
}

const LINE_ICONS = {
  linkedin: `
    <path d="M5.5 9.5V19"/>
    <path d="M5.5 5.2v.1"/>
    <path d="M10.5 19V9.5"/>
    <path d="M10.5 13.4c0-2.4 1.7-4.1 3.9-4.1s4 1.8 4 4.5V19"/>
  `,
  visualstudiocode: `
    <path d="M8.2 7.2 2.8 12l5.4 4.8"/>
    <path d="M15.8 7.2 21.2 12l-5.4 4.8"/>
    <path d="M13.6 4.4 10.4 19.6"/>
  `,
  mail: `
    <rect x="2.8" y="5" width="18.4" height="14" rx="2.6"/>
    <path d="m3.6 7.2 8.4 6 8.4-6"/>
  `,
  zustand: `
    <rect x="3.5" y="3.5" width="17" height="17" rx="4.5"/>
    <path d="M8.2 8.6h7.6L8.2 15.4h7.6"/>
  `,
  amazonec2: `
    <rect x="3.5" y="4.6" width="17" height="6" rx="2"/>
    <rect x="3.5" y="13.4" width="17" height="6" rx="2"/>
    <path d="M7 7.6h.01M7 16.4h.01M10.5 7.6h5M10.5 16.4h5"/>
  `,
  chromedevtools: `
    <rect x="3" y="4.5" width="18" height="15" rx="2.6"/>
    <path d="M3 9h18"/>
    <path d="m9.6 12-2 2 2 2M14.4 12l2 2-2 2"/>
  `,
  windows: `
    <path d="M4 5.7 11 4.7v6.5H4zM13 4.4l7-.9v7.7h-7zM4 12.8h7v6.5l-7-1zM13 12.8h7v7.7l-7-.9z"/>
  `,
  generic: `
    <rect x="4" y="4" width="16" height="16" rx="3.2"/>
    <path d="M8 12h8M12 8v8"/>
  `,
};

const reportedFallbacks = new Set();

export function hasSimpleIcon(slug) {
  return SIMPLE_BY_SLUG.has(slug);
}

/**
 * Returns an inline <g> for a 24x24 icon, positioned at x/y with `size` px.
 * simple-icons are filled; missing logos use simple 2px line icons.
 */
export function iconSvg(slug, { x, y, size, color, strokeColor = color }) {
  const simple = SIMPLE_BY_SLUG.get(slug);
  const scale = size / 24;
  if (simple) {
    return `<g transform="translate(${num(x)} ${num(y)}) scale(${num(scale)})" fill="${color}" aria-hidden="true"><path d="${simple.path}"/></g>`;
  }

  if (!reportedFallbacks.has(slug)) {
    reportedFallbacks.add(slug);
    console.log(`simple-icons has no "${slug}" logo; drawing a line icon instead.`);
  }
  const body = LINE_ICONS[slug] || LINE_ICONS.generic;
  return `<g transform="translate(${num(x)} ${num(y)}) scale(${num(scale)})" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</g>`;
}

/* ------------------------------------------------------------------ */
/* Photo -> 40x40 grid of 7 accent shades                               */
/* ------------------------------------------------------------------ */

function fallbackBins() {
  const bins = new Array(1600).fill(0);
  for (let r = 0; r < 40; r += 1) {
    for (let c = 0; c < 40; c += 1) {
      const x = (c - 19.5) / 13;
      const y = (r - 18.5) / 16.5;
      const head = x * x + y * y;
      const shoulders = ((c - 19.5) / 21) ** 2 + ((r - 44) / 21) ** 2;
      if (head <= 1 || shoulders <= 1) {
        const light = (1 - Math.min(1, head)) * 0.65 + Math.max(0, Math.min(1, (r - 12) / 30)) * 0.35;
        bins[r * 40 + c] = Math.max(1, Math.min(7, 1 + Math.floor(light * 6.99)));
      }
    }
  }
  return bins;
}

/**
 * Reads the photo with sharp (auto-rotated, attention-cropped to 40x40,
 * alpha-aware), marks plain background as empty, and quantises the rest into
 * 7 luminance bins. Returns light and dark class grids (0 = empty, 1..7 = shade).
 */
export async function loadPhotoGrids(photoRelPath) {
  const abs = path.resolve(ROOT, photoRelPath);
  let raw;
  let info;

  try {
    const result = await sharp(abs)
      .rotate()
      .resize(40, 40, { fit: 'cover', position: sharp.strategy.attention, kernel: 'lanczos3' })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    raw = result.data;
    info = result.info;
  } catch (error) {
    console.warn(`Could not read photo "${photoRelPath}" (${error.message}); using a drawn placeholder face.`);
    const bins = fallbackBins();
    return { light: bins, dark: bins.map((b) => (b ? 8 - b : 0)) };
  }

  const size = 40;
  const count = size * size;
  const px = new Array(count);
  let hasTransparency = false;

  for (let i = 0; i < count; i += 1) {
    const offset = i * info.channels;
    const r = raw[offset];
    const g = raw[offset + 1];
    const b = raw[offset + 2];
    const a = info.channels > 3 ? raw[offset + 3] : 255;
    if (a < 250) hasTransparency = true;
    px[i] = [r, g, b, a];
  }

  const bg = new Uint8Array(count);

  if (hasTransparency) {
    for (let i = 0; i < count; i += 1) bg[i] = px[i][3] < 128 ? 1 : 0;
  } else {
    // No alpha: treat pixels matching the border's median colour (flood from edges) as background.
    const border = [];
    for (let k = 0; k < size; k += 1) {
      border.push(px[k], px[(size - 1) * size + k], px[k * size], px[k * size + size - 1]);
    }
    const median = (channel) => {
      const arr = border.map((p) => p[channel]).sort((a, b) => a - b);
      return arr[Math.floor(arr.length / 2)];
    };
    const base = [median(0), median(1), median(2)];
    const dist = (i) => Math.hypot(px[i][0] - base[0], px[i][1] - base[1], px[i][2] - base[2]);
    const threshold = 40;
    const queue = [];

    const seed = (i) => {
      if (!bg[i] && dist(i) <= threshold) {
        bg[i] = 1;
        queue.push(i);
      }
    };

    for (let k = 0; k < size; k += 1) {
      seed(k);
      seed((size - 1) * size + k);
      seed(k * size);
      seed(k * size + size - 1);
    }

    for (let head = 0; head < queue.length; head += 1) {
      const i = queue[head];
      const r = Math.floor(i / size);
      const c = i % size;
      if (r > 0) seed(i - size);
      if (r < size - 1) seed(i + size);
      if (c > 0) seed(i - 1);
      if (c < size - 1) seed(i + 1);
    }
  }

  const points = [];
  for (let i = 0; i < count; i += 1) {
    if (bg[i]) continue;
    const [r, g, b] = px[i];
    const lum = 0.2126 * Math.pow(r / 255, 2.2) + 0.7152 * Math.pow(g / 255, 2.2) + 0.0722 * Math.pow(b / 255, 2.2);
    points.push({ i, lum });
  }

  let bins;
  if (points.length < 20) {
    console.warn(`Photo "${photoRelPath}" left almost no foreground after background removal; using a drawn placeholder face.`);
    bins = fallbackBins();
  } else {
    bins = new Array(count).fill(0);
    points.sort((a, b) => a.lum - b.lum);
    points.forEach((point, rank) => {
      bins[point.i] = Math.min(7, 1 + Math.floor((rank * 7) / points.length));
    });
  }

  return {
    light: bins,
    dark: bins.map((b) => (b ? 8 - b : 0)),
  };
}

/* ------------------------------------------------------------------ */
/* Misc shared drawing helpers                                         */
/* ------------------------------------------------------------------ */

export function tinySquare(card, x, y, size, fill, rx = size * 0.24, extra = '') {
  card.add(
    `<rect x="${num(x)}" y="${num(y)}" width="${num(size)}" height="${num(size)}" rx="${num(rx)}" fill="${fill}"${extra}/>`
  );
}

export function arrowIcon(x, y, size, color, extra = '') {
  return `<g transform="translate(${num(x)} ${num(y)}) scale(${num(size / 24)})" fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra}><path d="M7 17 17 7M9 7h8v8"/></g>`;
}
