/**
 * Cards 6–9: streak, project heading + project cards, link buttons, footer.
 */

import {
  Card,
  THEMES,
  LANGUAGE_COLORS,
  LOOP,
  frame,
  cardLabel,
  sampleBadge,
  fitFontSize,
  textWidth,
  wrapLines,
  fmt,
  num,
  iconSvg,
  arrowIcon,
} from './core.mjs';
import { formatRange, isoDate } from './sample.mjs';

/* ------------------------------------------------------------------ */
/* 6. Streak — full year graph + longest streak run — 1280 x 400        */
/* ------------------------------------------------------------------ */

export function buildStreak(themeName, ctx) {
  const theme = THEMES[themeName];
  const { weeks, streaks, sample } = ctx;
  const total = Number(ctx.data?.contributions?.total ?? 0) || 0;
  const scale = weeks.reduce((sum, week) => sum + week.reduce((s, day) => s + (day.future ? 0 : day.count || 0), 0), 0);
  const shownTotal = total || scale;

  const card = new Card({
    width: 1280,
    height: 400,
    theme,
    title: 'Contributions in the last year',
    desc: `${fmt(shownTotal)} contributions; current streak ${streaks.current.length} days; longest streak ${streaks.longest.length} days.${sample ? ' Sample data.' : ''}`,
  });
  frame(card, 28);

  const allDays = weeks.flat().filter((day) => day.date);
  const firstDate = allDays[0]?.date || isoDate(Date.now());
  const lastPastDate = allDays.filter((day) => !day.future).at(-1)?.date || firstDate;
  const rangeText = formatRange(firstDate, lastPastDate, { forceYears: true });

  const labelEnd = cardLabel(card, 'CONTRIBUTIONS', 40, 50);
  card.add(card.text(rangeText, { x: labelEnd + 18, y: 50, size: 14.5, weight: 400, fill: theme.muted }));

  if (sample) sampleBadge(card, 1244);

  /* Heat legend, top right before the sample badge. */
  const heat = ['Less', 'More'];
  const heatSize = 13.5;
  const heatRight = sample ? 1244 - (textWidth('Sample data', 13) + 38) - 20 : 1244;
  const moreW = textWidth(heat[1], heatSize);
  const lessW = textWidth(heat[0], heatSize);
  const heatCell = 12;
  const heatStep = 16.5;
  const heatW = 5 * heatCell + 4 * (heatStep - heatCell);
  const moreX = heatRight;
  const squaresX = moreX - moreW - 10 - heatW;
  const lessX = squaresX - 10;
  card.add(card.text(heat[0], { x: lessX, y: 50, size: heatSize, weight: 600, fill: theme.muted, anchor: 'end' }));
  for (let i = 0; i < 5; i += 1) {
    card.add(
      `<rect x="${num(squaresX + i * heatStep)}" y="38" width="${heatCell}" height="${heatCell}" rx="2.8" fill="${[theme.sq0, theme.sq1, theme.sq2, theme.sq3, theme.sq4][i]}"/>`
    );
  }
  card.add(card.text(heat[1], { x: moreX, y: 50, size: heatSize, weight: 600, fill: theme.muted, anchor: 'end' }));
  void lessW;

  /* Graph geometry */
  const gridX = 68;
  const gridTop = 108;
  const dividerX = 904;
  const maxRight = 892;
  const cols = Math.max(1, weeks.length);
  const step = Math.min(16, (maxRight - gridX) / cols);
  const cell = step - 3.4;
  const crx = cell * 0.22;
  const gridW = cols * step - 3.4;
  const gridH = 7 * step - 3.4;
  const gridEnd = gridX + gridW;

  /* Month labels above the columns (based on each week's Thursday). */
  let lastMonth = -1;
  let lastMonthX = -99;
  weeks.forEach((week, col) => {
    const day = week.find((d) => d.weekday === 4) || week[3] || week[0];
    if (!day?.date) return;
    const month = Number(day.date.slice(5, 7));
    const x = gridX + col * step;
    if (month !== lastMonth && x - lastMonthX >= 34) {
      const name = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][month - 1];
      const label = month === 1 && col === 0 ? `${name} ${day.date.slice(2, 4)}` : name;
      card.add(card.text(label, { x, y: 94, size: 13.5, weight: 600, fill: theme.muted }));
      lastMonth = month;
      lastMonthX = x;
    }
  });

  /* Weekday labels */
  [
    [1, 'M'],
    [3, 'W'],
    [5, 'F'],
  ].forEach(([row, text]) => {
    card.add(
      card.text(text, {
        x: gridX - 12,
        y: gridTop + row * step + cell / 2 + 4.6,
        size: 13,
        weight: 400,
        fill: theme.muted,
        anchor: 'end',
      })
    );
  });

  /* Calendar squares: each column is one group so the build is a light-weight ripple. */
  const position = new Map();
  weeks.forEach((week, col) => {
    const cells = [];
    week.forEach((day, row) => {
      const x = gridX + col * step;
      const y = gridTop + row * step;
      position.set(day.date, { col, row });
      cells.push(
        `<rect x="${num(x)}" y="${num(y)}" width="${num(cell)}" height="${num(cell)}" rx="${num(crx)}" class="q${day.level || 0}${day.future ? ' future' : ''}"/>`
      );
    });
    card.add(`<g class="gcol" style="animation-delay:${num(col * 0.026)}s">${cells.join('')}</g>`);
  });

  /* Longest streak: squares light up one day at a time on top of the calendar. */
  const longest = streaks.longest;
  if (longest.length > 0 && longest.start && longest.end) {
    const runDays = weeks
      .flat()
      .filter((day) => day.date >= longest.start && day.date <= longest.end && !day.future)
      .sort((a, b) => a.date.localeCompare(b.date));

    const startPos = position.get(longest.start) || (runDays[0] && position.get(runDays[0].date));
    const endPos = position.get(longest.end) || (runDays.at(-1) && position.get(runDays.at(-1).date));

    if (startPos && endPos && runDays.length) {
      const baseDelay = Number((0.72 + startPos.col * 0.026 + 0.12).toFixed(3));
      runDays.forEach((day, k) => {
        const pos = position.get(day.date);
        if (!pos) return;
        card.add(
          `<rect class="streak" x="${num(gridX + pos.col * step)}" y="${num(gridTop + pos.row * step)}" width="${num(cell)}" height="${num(cell)}" rx="${num(crx)}" fill="${theme.accent}" style="animation-delay:${num(baseDelay + k * 0.022)}s"/>`
        );
      });

      const bracketY = gridTop + gridH + 16;
      const x1 = gridX + startPos.col * step + cell / 2;
      const x2 = gridX + endPos.col * step + cell / 2;
      const bracket = x2 > x1 ? `M ${num(x1)} ${num(bracketY - 6)} L ${num(x1)} ${num(bracketY)} L ${num(x2)} ${num(bracketY)} L ${num(x2)} ${num(bracketY - 6)}` : `M ${num(x1)} ${num(bracketY - 6)} L ${num(x1)} ${num(bracketY + 6)}`;
      card.add(
        `<path class="bracket" d="${bracket}" pathLength="1" fill="none" stroke="${theme.accent}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="animation-delay:${baseDelay}s"/>`
      );
      card.add(
        card.text(`${longest.length}-day streak`, {
          x: (x1 + x2) / 2,
          y: bracketY + 26,
          size: 15,
          weight: 600,
          fill: theme.accent,
          anchor: 'middle',
          cls: 'streakLabel',
          delay: Number((baseDelay + 0.22).toFixed(3)),
        })
      );
    }
  }

  /* Right-hand stats panel */
  card.add(`<line x1="${dividerX}" y1="84" x2="${dividerX}" y2="382" stroke="${theme.border}" stroke-width="1.5"/>`);
  const px = 940;
  const row1 = 96;
  const row2 = 198;
  const row3 = 300;
  const valueYs = [row1 + 46, row2 + 44, row3 + 44];
  const subYs = [row1 + 68, row2 + 67, row3 + 67];

  const statRows = [
    {
      label: 'TOTAL CONTRIBUTIONS',
      value: fmt(shownTotal),
      valueSize: 44,
      sub: rangeText,
      labelY: row1,
      valueY: valueYs[0],
      subY: subYs[0],
      delay: 0.25,
    },
    {
      label: 'CURRENT STREAK',
      value: `${streaks.current.length} days`,
      valueSize: 36,
      sub: streaks.current.length
        ? formatRange(streaks.current.start, streaks.current.end)
        : 'No active streak',
      labelY: row2,
      valueY: valueYs[1],
      subY: subYs[1],
      delay: 0.45,
    },
    {
      label: 'LONGEST STREAK',
      value: `${longest.length} days`,
      valueSize: 36,
      sub: longest.length ? formatRange(longest.start, longest.end) : 'No streak yet',
      labelY: row3,
      valueY: valueYs[2],
      subY: subYs[2],
      delay: 0.65,
    },
  ];

  statRows.forEach((row, index) => {
    const subSize = fitFontSize(row.sub, 300, 14.5, 11.5);
    const group =
      card.text(row.label, { x: px, y: row.labelY, size: 12.5, weight: 700, fill: theme.muted, ls: 1.1 }) +
      card.text(row.value, { x: px, y: row.valueY, size: row.valueSize, weight: 700, fill: theme.text }) +
      card.text(row.sub, { x: px, y: row.subY, size: subSize, weight: 400, fill: theme.muted });
    card.add(`<g class="stat" style="animation-delay:${row.delay}s">${group}</g>`);
    if (index < 2) {
      card.add(`<line x1="${px}" y1="${row.labelY + 84}" x2="1240" y2="${row.labelY + 84}" stroke="${theme.border}" stroke-width="1.2"/>`);
    }
  });

  card.style(
    [
      `.q0{fill:${theme.sq0};}.q1{fill:${theme.sq1};}.q2{fill:${theme.sq2};}.q3{fill:${theme.sq3};}.q4{fill:${theme.sq4};}`,
      `.future{opacity:.32;}`,
      `.gcol{opacity:1;animation:gcolIn ${LOOP}s cubic-bezier(.2,.7,.2,1) infinite both;}`,
      `@keyframes gcolIn{0%{opacity:0;transform:translateY(9px)}6%{opacity:1;transform:translateY(0)}87%{opacity:1;transform:translateY(0)}93%,100%{opacity:0;transform:translateY(-4px)}}`,
      `.streak{transform-box:fill-box;transform-origin:center;opacity:1;animation:streakPop ${LOOP}s cubic-bezier(.2,.7,.2,1) infinite both;}`,
      `@keyframes streakPop{0%{opacity:0;transform:scale(.2)}5%{opacity:1;transform:scale(1.22)}8%{transform:scale(1);opacity:1}82%{opacity:1;transform:scale(1)}88%,100%{opacity:0;transform:scale(.5)}}`,
      `.bracket{stroke-dasharray:1;stroke-dashoffset:0;animation:bracketDraw ${LOOP}s cubic-bezier(.3,0,.2,1) infinite both;}`,
      `@keyframes bracketDraw{0%{stroke-dashoffset:1}10%{stroke-dashoffset:0}80%{stroke-dashoffset:0}86%,100%{stroke-dashoffset:1}}`,
      `.streakLabel{opacity:1;animation:streakLabelIn ${LOOP}s cubic-bezier(.2,.7,.2,1) infinite both;}`,
      `@keyframes streakLabelIn{0%{opacity:0;transform:translateY(5px)}5%{opacity:1;transform:translateY(0)}82%{opacity:1;transform:translateY(0)}88%,100%{opacity:0;transform:translateY(-4px)}}`,
      `.stat{opacity:1;animation:statIn ${LOOP}s cubic-bezier(.2,.7,.2,1) infinite both;}`,
      `@keyframes statIn{0%{opacity:0;transform:translateY(8px)}5%{opacity:1;transform:translateY(0)}87%{opacity:1;transform:translateY(0)}93%,100%{opacity:0;transform:translateY(-4px)}}`,
    ].join('')
  );

  return card;
}

/* ------------------------------------------------------------------ */
/* 7. Projects — heading + half-width cards                            */
/* ------------------------------------------------------------------ */

export function buildProjectsHeading(themeName, ctx) {
  const theme = THEMES[themeName];
  const projects = ctx.config.projects || [];
  const card = new Card({
    width: 1280,
    height: 152,
    theme,
    title: 'Selected projects',
    desc: `${projects.length} repositories, shown as cards below.`,
  });
  frame(card, 26);

  const palette = [theme.sq0, theme.sq1, theme.sq2, theme.sq3, theme.sq4];
  const mosaic = [3, 1, 0, 2, 1, 4, 2, 0, 0, 2, 4, 1, 2, 0, 1, 3];
  mosaic.forEach((level, index) => {
    const col = index % 4;
    const row = Math.floor(index / 4);
    const x = 40 + col * 17;
    const y = 42 + row * 17;
    card.add(
      `<rect x="${x}" y="${y}" width="13" height="13" rx="3.2" fill="${palette[level]}" class="mosaicSq" style="animation-delay:${num(index * 0.03)}s"/>`
    );
  });

  card.add(`<g class="headingRise" style="animation-delay:0.18s">${card.text('PROJECTS', { x: 136, y: 63, size: 14.5, weight: 700, fill: theme.muted, ls: 2.2 })}</g>`);
  card.add(`<g class="headingRise" style="animation-delay:0.24s">${card.text('Selected work', { x: 136, y: 110, size: 42, weight: 700, fill: theme.text })}</g>`);

  const count = String(projects.length).padStart(2, '0');
  card.add(`<g class="headingRise" style="animation-delay:0.32s">${card.text(count, { x: 1244, y: 96, size: 54, weight: 700, fill: theme.accent, anchor: 'end' })}</g>`);
  card.add(`<g class="headingRise" style="animation-delay:0.38s">${card.text('repositories', { x: 1244, y: 122, size: 14.5, weight: 600, fill: theme.muted, anchor: 'end' })}</g>`);

  card.style(
    [
      `.mosaicSq{transform-box:fill-box;transform-origin:center;opacity:1;animation:mosaicPop ${LOOP}s cubic-bezier(.2,.7,.2,1) infinite both;}`,
      `@keyframes mosaicPop{0%{opacity:0;transform:scale(.2)}5%{opacity:1;transform:scale(1.15)}8%{transform:scale(1);opacity:1}86%{opacity:1;transform:scale(1)}92%,100%{opacity:0;transform:scale(.4)}}`,
      `.headingRise{opacity:1;animation:headingRise ${LOOP}s cubic-bezier(.2,.7,.2,1) infinite both;}`,
      `@keyframes headingRise{0%{opacity:0;transform:translateY(9px)}7%{opacity:1;transform:translateY(0)}86%{opacity:1;transform:translateY(0)}92%,100%{opacity:0;transform:translateY(-4px)}}`,
    ].join('')
  );

  return card;
}

function layoutTags(tags) {
  const list = (tags || []).slice(0, 3).map(String);
  const measure = (size) => {
    const pad = size <= 12.5 ? 9 : 11;
    const gap = 8;
    const widths = list.map((tag) => pad + 6 + 8 + textWidth(tag, size) + pad);
    return { widths, total: widths.reduce((sum, w) => sum + w, 0) + gap * Math.max(0, list.length - 1), pad, gap };
  };
  let size = 14;
  let layout = measure(size);
  if (layout.total > 566) {
    size = 12.5;
    layout = measure(size);
  }
  return { list, size, ...layout };
}

export function buildProject(themeName, ctx, project, index) {
  const theme = THEMES[themeName];
  const total = ctx.projects.length;
  const card = new Card({
    width: 630,
    height: 280,
    theme,
    title: `${project.name} — project card`,
    desc: `${project.description} Main language: ${project.language}. Tags: ${(project.tags || []).join(', ')}.`,
  });
  frame(card, 26);

  /* Header row */
  card.add(`<rect class="pop" x="32" y="41" width="12" height="12" rx="3" fill="${theme.accent}" style="animation-delay:0s"/>`);
  card.add(`<g class="pop" style="animation-delay:0.04s">${arrowIcon(580, 36, 18, theme.accent)}</g>`);
  card.add(card.text(`${String(index + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`, { x: 570, y: 52, size: 13, weight: 600, fill: theme.muted, anchor: 'end', ls: 0.5, cls: 'rise', delay: 0.08 }));

  const titleSize = fitFontSize(project.name, 496, 28, 21);
  card.add(`<g class="rise" style="animation-delay:0.12s">${card.text(project.name, { x: 54, y: 66, size: titleSize, weight: 700, fill: theme.text })}</g>`);

  /* Description: two lines max, truncated with ... if a sentence runs long. */
  const descLines = wrapLines(project.description, 55, 2);
  descLines.forEach((line, lineIndex) => {
    card.add(card.text(line, { x: 32, y: 108 + lineIndex * 26, size: 17, weight: 400, fill: theme.muted, cls: 'rise', delay: Number((0.24 + lineIndex * 0.08).toFixed(2)) }));
  });

  /* Tags */
  const tagLayout = layoutTags(project.tags);
  let tagX = 32;
  const tagY = 175;
  tagLayout.list.forEach((tag, tagIndex) => {
    const w = tagLayout.widths[tagIndex];
    const delay = Number((0.42 + tagIndex * 0.08).toFixed(2));
    const inner =
      `<rect x="${num(tagX)}" y="${tagY}" width="${num(w)}" height="31" rx="8" fill="${theme.sq0}"/>` +
      `<rect x="${num(tagX + tagLayout.pad)}" y="${tagY + 12.5}" width="6" height="6" rx="1.6" fill="${theme.accent}"/>` +
      card.text(tag, { x: tagX + tagLayout.pad + 14, y: tagY + 21.5, size: tagLayout.size, weight: 600, fill: theme.text });
    card.add(`<g class="pop" style="animation-delay:${delay}s">${inner}</g>`);
    tagX += w + tagLayout.gap;
  });

  /* Divider + footer */
  card.add(`<line class="fade" x1="32" y1="224" x2="598" y2="224" stroke="${theme.border}" stroke-width="1.5" style="animation-delay:0.64s"/>`);
  const langColor = LANGUAGE_COLORS[project.language] || theme.accent;
  const footer =
    `<rect x="32" y="244" width="12" height="12" rx="3" fill="${langColor}"/>` +
    card.text(project.language, { x: 52, y: 256, size: 16, weight: 600, fill: theme.text }) +
    card.text('Open repo', { x: 598, y: 256, size: 14, weight: 600, fill: theme.accent, anchor: 'end' });
  card.add(`<g class="rise" style="animation-delay:0.72s">${footer}</g>`);

  card.style(
    [
      `.pop{transform-box:fill-box;transform-origin:center;opacity:1;animation:popIn ${LOOP}s cubic-bezier(.2,.7,.2,1) infinite both;}`,
      `@keyframes popIn{0%{opacity:0;transform:scale(.2)}5%{opacity:1;transform:scale(1.14)}8%{transform:scale(1);opacity:1}86%{opacity:1;transform:scale(1)}92%,100%{opacity:0;transform:scale(.4)}}`,
      `.rise{opacity:1;animation:riseIn ${LOOP}s cubic-bezier(.2,.7,.2,1) infinite both;}`,
      `@keyframes riseIn{0%{opacity:0;transform:translateY(9px)}7%{opacity:1;transform:translateY(0)}86%{opacity:1;transform:translateY(0)}92%,100%{opacity:0;transform:translateY(-4px)}}`,
      `.fade{opacity:1;animation:fadeIn ${LOOP}s cubic-bezier(.2,.7,.2,1) infinite both;}`,
      `@keyframes fadeIn{0%{opacity:0}6%{opacity:1}86%{opacity:1}92%,100%{opacity:0}}`,
    ].join('')
  );

  return card;
}

/* ------------------------------------------------------------------ */
/* 8. Links — small buttons, 630 x 240, shown at 23% in the README     */
/* ------------------------------------------------------------------ */

export function linkNote(url) {
  const raw = String(url || '');
  if (raw.startsWith('mailto:')) return decodeURIComponent(raw.slice(7).split('?')[0]);
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.replace(/^www\./, '');
    const parts = parsed.pathname.split('/').filter(Boolean);
    if (host.endsWith('instagram.com')) return parts[0] ? `@${parts[0]}` : host;
    if (host.endsWith('github.com')) return parts[0] || host;
    if (host.endsWith('linkedin.com')) return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : parts[0] || host;
    return parts[0] ? `${host}/${parts[0]}` : host;
  } catch {
    return raw.replace(/^https?:\/\//, '');
  }
}

export function buildLink(themeName, ctx, link) {
  const theme = THEMES[themeName];
  const note = linkNote(link.url);
  const card = new Card({
    width: 630,
    height: 240,
    theme,
    title: `${link.label} — ${note}`,
    desc: `Link button for ${link.label}: ${link.url}`,
  });
  frame(card, 28);

  const icon = link.icon || 'generic';
  card.add(
    `<g class="pop" style="animation-delay:0s">` +
      `<rect x="36" y="56" width="128" height="128" rx="30" fill="${theme.iconTile}"/>` +
      iconSvg(icon, { x: 68, y: 88, size: 64, color: theme.iconInk }) +
      `</g>`
  );

  const labelSize = fitFontSize(link.label, 352, 52, 30);
  card.add(`<g class="rise" style="animation-delay:0.12s">${card.text(link.label, { x: 196, y: 112, size: labelSize, weight: 700, fill: theme.text })}</g>`);
  const noteSize = fitFontSize(note, 366, 24, 15);
  card.add(`<g class="rise" style="animation-delay:0.22s">${card.text(note, { x: 196, y: 154, size: noteSize, weight: 400, fill: theme.muted })}</g>`);

  card.add(`<g class="pop" style="animation-delay:0.32s">${arrowIcon(570, 54, 28, theme.accent)}</g>`);

  card.style(
    [
      `.pop{transform-box:fill-box;transform-origin:center;opacity:1;animation:linkPop ${LOOP}s cubic-bezier(.2,.7,.2,1) infinite both;}`,
      `@keyframes linkPop{0%{opacity:0;transform:scale(.2)}5%{opacity:1;transform:scale(1.14)}8%{transform:scale(1);opacity:1}86%{opacity:1;transform:scale(1)}92%,100%{opacity:0;transform:scale(.45)}}`,
      `.rise{opacity:1;animation:linkRise ${LOOP}s cubic-bezier(.2,.7,.2,1) infinite both;}`,
      `@keyframes linkRise{0%{opacity:0;transform:translateY(9px)}7%{opacity:1;transform:translateY(0)}86%{opacity:1;transform:translateY(0)}92%,100%{opacity:0;transform:translateY(-4px)}}`,
    ].join('')
  );

  return card;
}

/* ------------------------------------------------------------------ */
/* 9. Footer — git push origin main — 1280 x 236                       */
/* ------------------------------------------------------------------ */

export function buildFooter(themeName) {
  const theme = THEMES[themeName];
  const card = new Card({
    width: 1280,
    height: 236,
    theme,
    title: 'git push origin main',
    desc: 'A loading bar of squares fills, then reports: Everything up-to-date.',
  });
  frame(card, 28);

  /* Command line */
  card.add(card.text('$', { x: 48, y: 76, size: 26, weight: 700, fill: theme.accent }));
  card.add(card.text('git push origin main', { x: 78, y: 76, size: 26, weight: 600, fill: theme.text }));
  card.add(
    card.text('LOCAL -> ORIGIN', {
      x: 1232,
      y: 74,
      size: 14,
      weight: 600,
      fill: theme.muted,
      anchor: 'end',
      ls: 1.2,
    })
  );

  /* Bar of 42 squares filling left to right */
  const count = 42;
  const cell = 20;
  const barX = 48;
  const barRight = 1232;
  const gap = (barRight - barX - count * cell) / (count - 1);
  const barY = 106;
  for (let i = 0; i < count; i += 1) {
    const x = barX + i * (cell + gap);
    card.add(`<rect x="${num(x)}" y="${barY}" width="${cell}" height="${cell}" rx="4.4" fill="${theme.sq0}"/>`);
    card.add(
      `<rect class="fillSq" x="${num(x)}" y="${barY}" width="${cell}" height="${cell}" rx="4.4" fill="${theme.accent}" style="animation-delay:${num(i * 0.034)}s"/>`
    );
  }

  /* Status line */
  const status =
    `<rect x="48" y="172" width="12" height="12" rx="3" fill="${theme.accent}"/>` +
    card.text('Everything up-to-date', { x: 70, y: 188, size: 28, weight: 700, fill: theme.text }) +
    card.text('main -> main', { x: 1232, y: 188, size: 16, weight: 600, fill: theme.muted, anchor: 'end' });
  card.add(`<g class="status" style="animation-delay:1.7s">${status}</g>`);

  card.style(
    [
      `.fillSq{transform-box:fill-box;transform-origin:center;opacity:1;animation:fillSqIn ${LOOP}s cubic-bezier(.2,.7,.2,1) infinite both;}`,
      `@keyframes fillSqIn{0%{opacity:0;transform:scale(.35)}4.5%{opacity:1;transform:scale(1.14)}7%{transform:scale(1);opacity:1}86%{opacity:1;transform:scale(1)}92%,100%{opacity:0;transform:scale(.4)}}`,
      `.status{opacity:1;animation:statusIn ${LOOP}s cubic-bezier(.2,.7,.2,1) infinite both;}`,
      `@keyframes statusIn{0%{opacity:0;transform:translateY(8px)}3%{opacity:1;transform:translateY(0)}72%{opacity:1;transform:translateY(0)}77%,100%{opacity:0;transform:translateY(-4px)}}`,
    ].join('')
  );

  return card;
}
