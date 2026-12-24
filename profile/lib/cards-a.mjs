/**
 * Cards 1–5: header, about (git log --graph), stack, stats, languages.
 */

import {
  Card,
  THEMES,
  LOOP,
  frame,
  cardLabel,
  sampleBadge,
  fitFontSize,
  textWidth,
  rand01,
  shortHash,
  fmt,
  num,
  iconSvg,
} from './core.mjs';
import { prepareLanguages } from './sample.mjs';

/* A 5x7 bitmap font, drawn as squares (not embedded as a font). */
export const PIXEL_FONT = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01111', '10000', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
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
  W: ['10001', '10001', '10001', '10101', '10101', '10101', '01010'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  0: ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  2: ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  3: ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  5: ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  6: ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  9: ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '00110', '00110'],
  '&': ['01100', '10010', '10100', '01000', '10101', '10010', '01101'],
  '?': ['01110', '10001', '00001', '00010', '00100', '00000', '00100'],
};

/* ------------------------------------------------------------------ */
/* 1. Header — 1280 x 420                                              */
/* ------------------------------------------------------------------ */

export function buildHeader(themeName, ctx) {
  const theme = THEMES[themeName];
  const { config } = ctx;
  const card = new Card({
    width: 1280,
    height: 420,
    theme,
    title: `${config.shortName} — profile header`,
    desc: `${config.shortName}, ${config.role} in ${config.location}. Portrait drawn as a 40 by 40 square grid next to a pixel-square name.`,
  });
  frame(card, 28);

  /* Photo grid: 40x40 rounded squares, background left empty. */
  const px = 22;
  const py = 14.5;
  const step = 9.7;
  const cell = 7.6;
  const prx = 1.9;
  const gridPx = ctx.photo[themeName];

  card.def(
    `<pattern id="photoEmpty" x="${px}" y="${py}" width="${step}" height="${step}" patternUnits="userSpaceOnUse"><rect width="${cell}" height="${cell}" rx="${prx}" fill="${theme.sq0}"/></pattern>`
  );
  card.add(`<rect x="${px}" y="${py}" width="${num(40 * step)}" height="${num(40 * step)}" fill="url(#photoEmpty)"/>`);

  for (let r = 0; r < 40; r += 1) {
    for (let c = 0; c < 40; c += 1) {
      const shade = gridPx[r * 40 + c];
      if (!shade) continue;
      card.add(
        `<rect x="${num(px + c * step)}" y="${num(py + r * step)}" width="${cell}" height="${cell}" rx="${prx}" class="p${shade}"/>`
      );
    }
  }

  card.add(`<line x1="430" y1="46" x2="430" y2="374" stroke="${theme.border}" stroke-width="1.5"/>`);

  /* Name grid: 5x7 pixel glyphs, 1-column letter spacing, 1 padding row top/bottom. */
  const zoneX = 452;
  const zoneW = 794;
  const zoneY = 56;
  const zoneH = 218;
  const cleanName = String(config.shortName || '')
    .toUpperCase()
    .replace(/[^A-Z0-9 .&-]/g, '')
    .trim()
    .slice(0, 8) || 'YOU';
  const glyphs = [...cleanName].map((ch) => PIXEL_FONT[ch] || PIXEL_FONT['?']);
  const cols = glyphs.length * 6 - 1;
  const rows = 9;
  const gstep = Math.min(24, zoneW / cols, zoneH / rows);
  const gcell = gstep * 0.8;
  const grx = gcell * 0.2;
  const gridW = cols * gstep - (gstep - gcell);
  const gridH = rows * gstep - (gstep - gcell);
  const gridX = zoneX + (zoneW - gridW) / 2;
  const gridY = zoneY + (zoneH - gridH) / 2;

  const litCells = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const x = gridX + c * gstep;
      const y = gridY + r * gstep;
      const roll = rand01('header-graph', themeName, r, c);
      const baseClass = roll < 0.48 ? 'b0' : roll < 0.82 ? 'b1' : 'b2';
      card.add(
        `<rect x="${num(x)}" y="${num(y)}" width="${num(gcell)}" height="${num(gcell)}" rx="${num(grx)}" class="${baseClass}"/>`
      );

      const rowInGlyph = r - 1;
      const letter = Math.floor(c / 6);
      const colInLetter = c % 6;
      if (rowInGlyph >= 0 && rowInGlyph < 7 && colInLetter < 5 && glyphs[letter]?.[rowInGlyph]?.[colInLetter] === '1') {
        const delay = Number((c * 0.038 + r * 0.006).toFixed(3));
        litCells.push({ x, y, delay });
      }
    }
  }

  let sweepTravel = 0;
  if (litCells.length) {
    card.def(`<clipPath id="nameClip">${litCells.map((it) => `<rect x="${num(it.x)}" y="${num(it.y)}" width="${num(gcell)}" height="${num(gcell)}" rx="${num(grx)}"/>`).join('')}</clipPath>`);
    for (const it of litCells) {
      card.add(
        `<rect x="${num(it.x)}" y="${num(it.y)}" width="${num(gcell)}" height="${num(gcell)}" rx="${num(grx)}" class="lit" style="animation-delay:${it.delay}s"/>`
      );
    }

    const bandW = Math.max(220, gridW * 0.52);
    const sweepStart = gridX - bandW + gstep;
    const travel = gridW + bandW - 2 * gstep;
    sweepTravel = travel;
    const sweepDelay = Number((0.9 + ((cols - 1) * 0.038 + 8 * 0.006) * 0.55).toFixed(3));
    card.def(
      `<linearGradient id="sweepGrad" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFFDFB" stop-opacity="0"/><stop offset="0.5" stop-color="#FFFDFB" stop-opacity="0.9"/><stop offset="1" stop-color="#FFFDFB" stop-opacity="0"/></linearGradient>`
    );
    card.add(
      `<g clip-path="url(#nameClip)"><rect class="sweep" x="${num(sweepStart)}" y="${num(gridY)}" width="${num(bandW)}" height="${num(gridH)}" rx="${num(grx)}" fill="url(#sweepGrad)" style="animation-delay:${sweepDelay}s"/></g>`
    );
  }

  /* Role, location and handle underneath. */
  const roleSize = fitFontSize(config.role, zoneW, 27, 19);
  card.add(card.text(config.role, { x: zoneX, y: 338, size: roleSize, weight: 600, fill: theme.text }));
  card.add(`<rect x="${zoneX}" y="360" width="9" height="9" rx="2.2" fill="${theme.accent}"/>`);
  card.add(card.text(config.location, { x: zoneX + 18, y: 373, size: 19, weight: 400, fill: theme.muted }));
  card.add(
    card.text(`@${config.username}`, {
      x: zoneX + zoneW,
      y: 373,
      size: 17,
      weight: 600,
      fill: theme.muted,
      anchor: 'end',
    })
  );

  card.style(
    [
      theme.photoShades.map((color, index) => `.p${index + 1}{fill:${color};}`).join(''),
      `.b0{fill:${theme.sq0};}.b1{fill:${theme.sq1};}.b2{fill:${theme.sq2};}`,
      `.lit{fill:${theme.accent};opacity:1;animation:nameOn ${LOOP}s linear infinite both;}`,
      `@keyframes nameOn{0%{opacity:0}8%{opacity:1}86%{opacity:1}90%,100%{opacity:0}}`,
      `.sweep{opacity:0;animation:sweepMove ${LOOP}s linear infinite both;}`,
      `@keyframes sweepMove{0%{opacity:0;transform:translateX(0)}2.2%{opacity:.9}9.6%{opacity:.9;transform:translateX(${num(sweepTravel)}px)}10.8%,100%{opacity:0;transform:translateX(${num(sweepTravel)}px)}}`,
    ].join('')
  );

  return card;
}

/* ------------------------------------------------------------------ */
/* 2. About — git log --graph — 1280 x 384                             */
/* ------------------------------------------------------------------ */

export function buildAbout(themeName, ctx) {
  const theme = THEMES[themeName];
  const { config } = ctx;
  const entries = (config.about || []).slice(0, 4);
  const card = new Card({
    width: 1280,
    height: 384,
    theme,
    title: 'About — git log --graph',
    desc: entries.map((entry) => `${entry.message} (${entry.date})`).join('; '),
  });
  frame(card, 28);

  const mainX = 78;
  const branchX = 48;
  const firstY = 128;
  const lastY = 312;
  const rowGap = entries.length > 1 ? (lastY - firstY) / (entries.length - 1) : 0;
  const rowY = (index) => firstY + index * rowGap;

  /* Panel header */
  [theme.sq3, theme.sq2, theme.sq1].forEach((fill, index) => {
    card.add(`<rect x="${36 + index * 15}" y="29" width="9" height="9" rx="2.2" fill="${fill}"/>`);
  });
  const label = card.text('~/about', { x: 86, y: 43, size: 17, weight: 700, fill: theme.text });
  card.add(label);
  card.add(
    card.text('git log --graph --oneline', {
      x: 86 + textWidth('~/about', 17) + 18,
      y: 43,
      size: 17,
      weight: 400,
      fill: theme.muted,
    })
  );

  card.add(`<rect x="1172" y="23" width="72" height="28" rx="8" fill="${theme.sq0}"/>`);
  card.add(card.text('main', { x: 1208, y: 42, size: 15, weight: 700, fill: theme.accent, anchor: 'middle' }));
  card.add(`<line x1="36" y1="72" x2="1244" y2="72" stroke="${theme.border}" stroke-width="1.5"/>`);

  /* Graph: a main lane through every commit, plus a branch rail that loops off and merges back. */
  const top = rowY(0) - 7;
  const bottom = rowY(entries.length - 1) - 7;
  card.add(
    `<path class="draw mainLine" d="M ${mainX} ${num(top)} L ${mainX} ${num(bottom)}" pathLength="1" fill="none" stroke="${theme.sq2}" stroke-width="2.6" stroke-linecap="round"/>`
  );
  if (entries.length > 1) {
    const branchTop = rowY(0) - 3;
    const branchBottom = rowY(entries.length - 1) + 3;
    const branchPath = `M ${mainX - 4} ${num(rowY(0) - 8)} C ${branchX + 10} ${num(rowY(0) - 4)}, ${branchX} ${num(rowY(0) + 18)}, ${branchX} ${num(rowY(0) + 36)} L ${branchX} ${num(rowY(entries.length - 1) - 36)} C ${branchX} ${num(rowY(entries.length - 1) - 18)}, ${branchX + 10} ${num(rowY(entries.length - 1) + 4)}, ${mainX - 4} ${num(rowY(entries.length - 1) + 8)}`;
    void branchTop;
    void branchBottom;
    card.add(
      `<path class="draw branchLine" d="${branchPath}" pathLength="1" fill="none" stroke="${theme.accent}" stroke-width="2.6" stroke-linecap="round" style="animation-delay:0.12s"/>`
    );
  }

  const ROW_W = 21;
  entries.forEach((entry, index) => {
    const y = rowY(index);
    const delay = Number((index * 0.42).toFixed(2));
    const hash = shortHash(entry.message, entry.date);

    card.add(
      `<rect class="node" x="${mainX - 5.5}" y="${num(y - 12.5)}" width="11" height="11" rx="2.6" fill="${theme.accent}" style="animation-delay:${delay}s"/>`
    );

    const parts = [];
    parts.push(card.text(hash, { x: 122, y, size: 18, weight: 700, fill: theme.accent }));

    let messageX = 122 + textWidth(hash, 18) + 16;
    if (index === 0) {
      const ref = '(HEAD -> main)';
      parts.push(card.text(ref, { x: messageX, y, size: 18, weight: 700, fill: theme.accent }));
      messageX += textWidth(ref, 18) + 16;
    }

    const dateStr = String(entry.date || '');
    const dateW = textWidth(dateStr, 16);
    const maxMessageW = 1244 - dateW - 24 - messageX;
    const messageSize = fitFontSize(entry.message, maxMessageW, ROW_W, 16);
    parts.push(card.text(entry.message, { x: messageX, y, size: messageSize, weight: 600, fill: theme.text }));
    parts.push(card.text(dateStr, { x: 1244, y, size: 16, weight: 400, fill: theme.muted, anchor: 'end' }));

    card.add(`<g class="row" style="animation-delay:${delay}s">${parts.join('')}</g>`);
  });

  card.style(
    [
      `.draw{stroke-dasharray:1;stroke-dashoffset:0;animation:lineDraw ${LOOP}s cubic-bezier(.3,0,.2,1) infinite both;}`,
      `@keyframes lineDraw{0%{stroke-dashoffset:1}24%{stroke-dashoffset:0}86%{stroke-dashoffset:0}93%,100%{stroke-dashoffset:1}}`,
      `.row{opacity:1;animation:rowIn ${LOOP}s cubic-bezier(.2,.7,.2,1) infinite both;}`,
      `@keyframes rowIn{0%{opacity:0;transform:translateX(-14px)}8%{opacity:1;transform:translateX(0)}86%{opacity:1;transform:translateX(0)}92%,100%{opacity:0;transform:translateX(6px)}}`,
      `.node{transform-box:fill-box;transform-origin:center;opacity:1;animation:nodeIn ${LOOP}s cubic-bezier(.2,.7,.2,1) infinite both;}`,
      `@keyframes nodeIn{0%{opacity:0;transform:scale(.2)}5%{opacity:1;transform:scale(1.25)}8%{transform:scale(1);opacity:1}86%{opacity:1;transform:scale(1)}92%,100%{opacity:0;transform:scale(.3)}}`,
    ].join('')
  );

  return card;
}

/* ------------------------------------------------------------------ */
/* 3. Stack — 8 tiles per row, 1280 x 554 for 32 tools                 */
/* ------------------------------------------------------------------ */

export function buildStack(themeName, ctx) {
  const theme = THEMES[themeName];
  const tools = (ctx.config.stack || []).slice(0, 40);
  const tileGap = 12;
  const margin = 36;
  const perRow = 8;
  const tileW = (1280 - margin * 2 - tileGap * (perRow - 1)) / perRow;
  const tileH = 106;
  const startY = 68;
  const rowGap = 10;
  const rows = Math.max(1, Math.ceil(tools.length / perRow));
  const height = startY + rows * tileH + (rows - 1) * rowGap + 32;
  const card = new Card({
    width: 1280,
    height,
    theme,
    title: 'Stack',
    desc: `Tools: ${tools.map((tool) => tool.name).join(', ')}.`,
  });
  frame(card, 28);

  cardLabel(card, 'STACK', 36, 46);
  card.add(
    card.text(`${String(tools.length).padStart(2, '0')} tools`, {
      x: 1244,
      y: 46,
      size: 15,
      weight: 600,
      fill: theme.muted,
      anchor: 'end',
      ls: 0.8,
    })
  );

  tools.forEach((tool, index) => {
    const col = index % perRow;
    const row = Math.floor(index / perRow);
    const x = margin + col * (tileW + tileGap);
    const y = startY + row * (tileH + rowGap);
    const delay = Number((index * 0.05).toFixed(3));
    const nameSize = fitFontSize(tool.name, tileW - 20, 15, 10.5);
    const logoSvg = iconSvg(tool.icon, {
      x: x + tileW / 2 - 17,
      y: y + 18,
      size: 34,
      color: theme.text,
    });
    const indexLabel = String(index + 1).padStart(2, '0');

    card.add(
      `<g class="tile" style="animation-delay:${delay}s">` +
        `<rect x="${num(x)}" y="${num(y)}" width="${num(tileW)}" height="${tileH}" rx="17" fill="${theme.sq0}" stroke="${theme.border}" stroke-width="1.4"/>` +
        card.text(indexLabel, { x: x + 12, y: y + 20, size: 10.5, weight: 600, fill: theme.muted, ls: 0.4 }) +
        `<rect x="${num(x + tileW - 20)}" y="${num(y + 12)}" width="8" height="8" rx="2" fill="${theme.sq2}"/>` +
        logoSvg +
        card.text(tool.name, {
          x: x + tileW / 2,
          y: y + 85,
          size: nameSize,
          weight: 600,
          fill: theme.text,
          anchor: 'middle',
        }) +
        '</g>'
    );
  });

  card.style(
    [
      `.tile{transform-box:fill-box;transform-origin:center;opacity:1;animation:tileFlip ${LOOP}s cubic-bezier(.2,.7,.2,1) infinite both;}`,
      `@keyframes tileFlip{0%{opacity:0;transform:perspective(620px) rotateY(82deg) scale(.96)}7%{opacity:1}16%{transform:perspective(620px) rotateY(-7deg) scale(1.02)}20%{transform:perspective(620px) rotateY(0) scale(1)}86%{opacity:1;transform:perspective(620px) rotateY(0) scale(1)}92%,100%{opacity:0;transform:perspective(620px) rotateY(-78deg) scale(.96)}}`,
    ].join('')
  );

  return card;
}

/* ------------------------------------------------------------------ */
/* 4. Stats — half width 630 x 420                                     */
/* ------------------------------------------------------------------ */

export function buildStats(themeName, ctx) {
  const theme = THEMES[themeName];
  const { stats } = ctx.data;
  const card = new Card({
    width: 630,
    height: 420,
    theme,
    title: 'GitHub activity',
    desc: `${fmt(stats.commits)} commits, ${fmt(stats.pullRequests)} pull requests, ${fmt(stats.issues)} issues, ${fmt(stats.stars)} stars and ${fmt(stats.repos)} repositories.${ctx.sample ? ' Sample data.' : ''}`,
  });
  frame(card, 26);
  cardLabel(card, 'ACTIVITY', 32, 50);
  if (ctx.sample) sampleBadge(card, 598);

  const metrics = [
    { label: 'COMMITS', value: Number(stats.commits) || 0 },
    { label: 'PRS', value: Number(stats.pullRequests) || 0 },
    { label: 'ISSUES', value: Number(stats.issues) || 0 },
    { label: 'STARS', value: Number(stats.stars) || 0 },
    { label: 'REPOS', value: Number(stats.repos) || 0 },
  ];

  const maxBlocks = 11;
  const blockH = 15;
  const gap = 4;
  const stepY = blockH + gap;
  const baseY = 332;
  const blockW = 58;
  const innerX = 32;
  const innerW = 566;
  const colW = innerW / metrics.length;
  const maxLog = Math.max(...metrics.map((m) => Math.log10(m.value + 1)), 1);
  const blocksFor = (value) =>
    value <= 0 ? 1 : Math.max(1, Math.min(maxBlocks, Math.round((Math.log10(value + 1) / maxLog) * maxBlocks)));

  card.add(`<line x1="${innerX}" y1="${baseY + 10}" x2="${innerX + innerW}" y2="${baseY + 10}" stroke="${theme.border}" stroke-width="1.5"/>`);

  metrics.forEach((metric, col) => {
    const cx = innerX + col * colW + colW / 2;
    const blocks = blocksFor(metric.value);
    const topY = baseY - blocks * stepY + gap;
    const tx = cx - blockW / 2;
    const text = fmt(metric.value);
    const valueSize = fitFontSize(text, colW - 12, 28, 15);

    for (let level = 0; level < blocks; level += 1) {
      const y = baseY - blockH - level * stepY;
      const color = level === blocks - 1 ? theme.sq4 : level >= blocks * 0.5 ? theme.sq3 : theme.sq2;
      const delay = Number((col * 0.12 + level * 0.055).toFixed(3));
      card.add(
        `<rect class="block" x="${num(tx)}" y="${num(y)}" width="${blockW}" height="${blockH}" rx="4.5" fill="${color}" style="animation-delay:${delay}s"/>`
      );
    }

    const numDelay = Number((col * 0.12 + Math.max(0, blocks - 1) * 0.055 + 0.28).toFixed(3));
    card.add(
      card.text(text, {
        x: cx,
        y: topY - 14,
        size: valueSize,
        weight: 700,
        fill: theme.text,
        anchor: 'middle',
        cls: 'statNum',
        delay: numDelay,
      })
    );
    card.add(
      card.text(metric.label, {
        x: cx,
        y: 372,
        size: 15.5,
        weight: 700,
        fill: theme.muted,
        anchor: 'middle',
        ls: 0.8,
      })
    );
  });

  card.style(
    [
      `.block{opacity:1;animation:blockDrop ${LOOP}s cubic-bezier(.2,.7,.2,1) infinite both;}`,
      `@keyframes blockDrop{0%{opacity:0;transform:translateY(-72px)}6%{opacity:1}14%{transform:translateY(0)}86%{opacity:1;transform:translateY(0)}92%,100%{opacity:0;transform:translateY(-18px)}}`,
      `.statNum{opacity:1;animation:statNumIn ${LOOP}s cubic-bezier(.2,.7,.2,1) infinite both;}`,
      `@keyframes statNumIn{0%{opacity:0;transform:translateY(8px)}6%{opacity:1;transform:translateY(0)}86%{opacity:1;transform:translateY(0)}92%,100%{opacity:0;transform:translateY(-6px)}}`,
    ].join('')
  );

  return card;
}

/* ------------------------------------------------------------------ */
/* 5. Languages — half width 630 x 420                                 */
/* ------------------------------------------------------------------ */

export function buildLanguages(themeName, ctx) {
  const theme = THEMES[themeName];
  const entries = prepareLanguages(ctx.data.languages).slice(0, 7);
  const also = (ctx.config.resumeLanguages || []).map(String).filter(Boolean);
  const card = new Card({
    width: 630,
    height: 420,
    theme,
    title: 'Most used languages',
    desc: `${entries.map((entry) => `${entry.name} ${entry.squares}%`).join(', ')}.${also.length ? ` Also from resume, not part of the percentage grid: ${also.join(', ')}.` : ''}${ctx.sample ? ' Sample data.' : ''}`,
  });
  frame(card, 26);
  cardLabel(card, 'LANGUAGES', 32, 50);
  if (ctx.sample) sampleBadge(card, 598);

  const gridX = 36;
  const gridY = 88;
  const step = 25;
  const cell = 21;
  const crx = 4.5;

  /* Squares in row-major order, grouped by language from largest to smallest. */
  const squareColors = [];
  entries.forEach((entry, index) => {
    for (let k = 0; k < entry.squares; k += 1) squareColors.push(index);
  });
  while (squareColors.length < 100) squareColors.push(Math.max(0, entries.length - 1));

  const popCss = [];
  squareColors.slice(0, 100).forEach((colorIndex, index) => {
    const col = index % 10;
    const row = Math.floor(index / 10);
    const delay = Number((index * 0.022).toFixed(3));
    popCss.push(`.cell${colorIndex}{fill:${theme.langColors[colorIndex % theme.langColors.length]};}`);
    card.add(
      `<rect class="cell cell${colorIndex}" x="${num(gridX + col * step)}" y="${num(gridY + row * step)}" width="${cell}" height="${cell}" rx="${crx}" style="animation-delay:${delay}s"/>`
    );
  });

  /* Legend (real GitHub shares). Rows tighten up when the resume row is shown. */
  const swatchX = 306;
  const nameX = 332;
  const pctX = 594;
  const legendTop = 104;
  const legendStep = also.length ? (entries.length >= 6 ? 30 : 34) : 37;

  entries.forEach((entry, index) => {
    const y = legendTop + index * legendStep;
    card.add(
      `<rect x="${swatchX}" y="${num(y - 13)}" width="16" height="16" rx="4" fill="${theme.langColors[index % theme.langColors.length]}"/>`
    );
    const nameSize = fitFontSize(entry.name, pctX - nameX - 62, 17, 13);
    card.add(card.text(entry.name, { x: nameX, y, size: nameSize, weight: 600, fill: theme.text }));
    card.add(card.text(`${entry.squares}%`, { x: pctX, y, size: 17, weight: 600, fill: theme.text, anchor: 'end' }));
  });

  /* Resume languages are shown as flat chips: they never enter the 100% grid. */
  if (also.length) {
    const lastRow = entries.length ? legendTop + (entries.length - 1) * legendStep : 96;
    const dividerY = lastRow + 24;
    const labelY = dividerY + 24;
    card.add(
      `<line x1="${swatchX}" y1="${num(dividerY)}" x2="${pctX}" y2="${num(dividerY)}" stroke="${theme.border}" stroke-width="1.2"/>`
    );
    card.add(`<rect x="${swatchX}" y="${num(labelY - 7.5)}" width="7.5" height="7.5" rx="2" fill="${theme.accent}"/>`);
    card.add(
      card.text('ALSO FROM RESUME', {
        x: swatchX + 14,
        y: labelY,
        size: 12,
        weight: 700,
        fill: theme.muted,
        ls: 1.3,
      })
    );

    const chipY = labelY + 12;
    const chipH = 30;
    const pad = 9;
    const dot = 6;
    const dotGap = 7;
    const gap = 8;
    const chipWidths = (size) => also.map((name) => pad + dot + dotGap + textWidth(name, size) + pad);
    let chipSize = 13;
    let widths = chipWidths(chipSize);
    const total = () => widths.reduce((sum, w) => sum + w, 0) + gap * Math.max(0, also.length - 1);
    if (total() > pctX - swatchX) {
      chipSize = 12;
      widths = chipWidths(chipSize);
    }

    let chipX = swatchX;
    also.forEach((name, index) => {
      const w = widths[index];
      card.add(
        `<rect x="${num(chipX)}" y="${num(chipY)}" width="${num(w)}" height="${chipH}" rx="8" fill="${theme.sq0}"/>` +
          `<rect x="${num(chipX + pad)}" y="${num(chipY + 12)}" width="${dot}" height="${dot}" rx="1.6" fill="${theme.accent}"/>` +
          card.text(name, {
            x: chipX + pad + dot + dotGap,
            y: chipY + 20,
            size: chipSize,
            weight: 600,
            fill: theme.text,
          })
      );
      chipX += w + gap;
    });
  }

  card.add(card.text('1 square = 1%', { x: gridX, y: 366, size: 14, weight: 400, fill: theme.muted }));

  card.style(
    [
      [...new Set(squareColors)].map((index) => `.cell${index}{fill:${theme.langColors[index % theme.langColors.length]};}`).join(''),
      `.cell{transform-box:fill-box;transform-origin:center;opacity:1;animation:cellPop ${LOOP}s cubic-bezier(.2,.7,.2,1) infinite both;}`,
      `@keyframes cellPop{0%{opacity:0;transform:scale(.2)}5%{opacity:1;transform:scale(1.14)}8%{transform:scale(1);opacity:1}86%{opacity:1;transform:scale(1)}92%,100%{opacity:0;transform:scale(.25)}}`,
    ].join('')
  );

  return card;
}
