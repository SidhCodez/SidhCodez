/**
 * Builds README.md and preview/index.html from the same section list, so the
 * local preview always mirrors the README widths (100 / 49 / 23 percent).
 */

import { THEMES, esc, slugify, fmt, textWidth } from './core.mjs';
import { formatRange, prepareLanguages } from './sample.mjs';
import { linkNote } from './cards-b.mjs';

export function assignCardIds(config) {
  const used = new Set();
  const unique = (base) => {
    let id = base;
    let n = 2;
    while (used.has(id)) {
      id = `${base}-${n}`;
      n += 1;
    }
    used.add(id);
    return id;
  };

  const projectCards = (config.projects || []).map((project) => ({
    ...project,
    id: unique(`project-${slugify(project.name)}`),
  }));
  const linkCards = (config.links || []).map((link) => ({
    ...link,
    id: unique(`link-${slugify(link.label)}`),
  }));

  return { projectCards, linkCards };
}

export function buildSections(ctx) {
  const { config, data, sample, themes, projectCards, linkCards, weeks, streaks } = ctx;
  const stats = data.stats || {};
  const langEntries = prepareLanguages(data.languages).slice(0, 7);
  const total = Number(data?.contributions?.total ?? 0) || 0;
  const sampleSuffix = sample ? ' (sample data)' : '';

  const statsAlt =
    `GitHub activity: ${fmt(stats.commits)} commits, ${fmt(stats.pullRequests)} pull requests, ` +
    `${fmt(stats.issues)} issues, ${fmt(stats.stars)} stars and ${fmt(stats.repos)} repositories${sampleSuffix}.`;

  const alsoLangs = (config.resumeLanguages || []).map(String).filter(Boolean);
  const langAlt =
    (langEntries.length > 0
      ? `Most used languages: ${langEntries.map((entry) => `${entry.name} ${entry.squares}%`).join(', ')}${sampleSuffix}.`
      : `Most used languages${sampleSuffix}.`) +
    (alsoLangs.length ? ` Also from resume: ${alsoLangs.join(', ')}.` : '');

  const currentText = streaks.current.length
    ? `${streaks.current.length} days (${formatRange(streaks.current.start, streaks.current.end)})`
    : '0 days';
  const longestText = streaks.longest.length
    ? `${streaks.longest.length} days (${formatRange(streaks.longest.start, streaks.longest.end)})`
    : '0 days';
  const streakAlt = `Contribution calendar: ${fmt(total)} contributions in the last year; current streak ${currentText}; longest streak ${longestText}${sampleSuffix}.`;

  const sections = [
    {
      type: 'single',
      items: [
        {
          id: 'header',
          alt: `${config.shortName} — ${config.role} in ${config.location}. Portrait in a 40 by 40 square grid beside a pixel-square name.`,
        },
      ],
    },
    {
      type: 'single',
      items: [
        {
          id: 'about',
          alt: `Git log: ${config.about.map((entry) => `${entry.message} (${entry.date})`).join('; ')}.`,
        },
      ],
    },
    {
      type: 'single',
      items: [
        {
          id: 'stack',
          alt: `Tech stack: ${config.stack.map((tool) => tool.name).join(', ')}.`,
        },
      ],
    },
    {
      type: 'pair',
      items: [
        { id: 'stats', alt: statsAlt },
        { id: 'languages', alt: langAlt },
      ],
    },
    {
      type: 'single',
      items: [{ id: 'streak', alt: streakAlt }],
    },
    {
      type: 'single',
      items: [
        {
          id: 'projects-heading',
          alt: `Selected projects — ${projectCards.length} repositories.`,
        },
      ],
    },
  ];

  for (let i = 0; i < projectCards.length; i += 2) {
    const chunk = projectCards.slice(i, i + 2).map((project) => ({
      id: project.id,
      href: project.url,
      alt: `${project.name} — ${project.description} Main language: ${project.language}; tags: ${(project.tags || []).join(', ')}.`,
    }));
    sections.push({ type: 'pair', items: chunk });
  }

  sections.push({
    type: 'links',
    items: linkCards.map((link) => ({
      id: link.id,
      href: link.url,
      alt: `${link.label}: ${linkNote(link.url)}`,
    })),
  });

  sections.push({
    type: 'single',
    items: [{ id: 'footer', alt: 'git push origin main — the progress bar fills, then: Everything up-to-date.' }],
  });

  return sections;
}

/* ------------------------------------------------------------------ */
/* README.md                                                           */
/* ------------------------------------------------------------------ */

function pictureTag(item, width, prefix = 'profile/cards/') {
  const alt = esc(item.alt);
  const img =
    `<picture>` +
    `<source media="(prefers-color-scheme: dark)" srcset="${prefix}${item.id}-dark.svg">` +
    `<source media="(prefers-color-scheme: light)" srcset="${prefix}${item.id}-light.svg">` +
    `<img src="${prefix}${item.id}-light.svg" width="${width}%" alt="${alt}">` +
    `</picture>`;
  return item.href ? `<a href="${esc(item.href)}">${img}</a>` : img;
}

function rowBlock(items, width) {
  const tags = items.map((item) => pictureTag(item, width));
  return `<p align="center">\n  ${tags.join('\n  ')}\n</p>`;
}

export function buildReadme(ctx) {
  const sections = buildSections(ctx);
  const blocks = [
    '<!-- Generated by profile/render.mjs. Edit profile/config.json, not this file directly. -->',
  ];

  for (const section of sections) {
    if (section.type === 'single') {
      blocks.push(rowBlock(section.items, 100));
    } else if (section.type === 'pair') {
      blocks.push(rowBlock(section.items, 49));
    } else if (section.type === 'links') {
      for (let i = 0; i < section.items.length; i += 4) {
        blocks.push(rowBlock(section.items.slice(i, i + 4), 23));
      }
    }
  }

  return `${blocks.join('\n\n')}\n`;
}

/* ------------------------------------------------------------------ */
/* preview/index.html                                                  */
/* ------------------------------------------------------------------ */

function previewItem(item, scheme) {
  const img = `<img src="../profile/cards/${item.id}-${scheme}.svg" alt="${esc(item.alt)}">`;
  return item.href
    ? `<a class="item" href="${esc(item.href)}" target="_blank" rel="noopener">${img}</a>`
    : `<span class="item">${img}</span>`;
}

function previewRows(sections, scheme) {
  const rows = [];
  for (const section of sections) {
    if (section.type === 'single') {
      rows.push(`<div class="row single">${section.items.map((item) => previewItem(item, scheme)).join('')}</div>`);
    } else if (section.type === 'pair') {
      rows.push(`<div class="row pair">${section.items.map((item) => previewItem(item, scheme)).join('')}</div>`);
    } else if (section.type === 'links') {
      for (let i = 0; i < section.items.length; i += 4) {
        rows.push(
          `<div class="row links">${section.items
            .slice(i, i + 4)
            .map((item) => previewItem(item, scheme))
            .join('')}</div>`
        );
      }
    }
  }
  return rows.join('\n');
}

export function buildPreview(ctx) {
  const sections = buildSections(ctx);
  const lightRows = previewRows(sections, 'light');
  const darkRows = previewRows(sections, 'dark');
  const dataNote = ctx.sample
    ? 'No fetched GitHub data was found, so the stats, languages and streak cards are clearly marked Sample data.'
    : `GitHub data fetched ${esc(ctx.data.fetchedAt || '')}.`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Profile cards — README preview</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  html { background: #171110; }
  body {
    margin: 0;
    background: #171110;
    color: #f6efe9;
    font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  }
  .bar {
    position: sticky; top: 0; z-index: 20;
    display: flex; align-items: center; justify-content: space-between; gap: 18px 28px; flex-wrap: wrap;
    padding: 15px 28px;
    background: rgba(23, 17, 16, .93);
    backdrop-filter: blur(14px);
    border-bottom: 1px solid #322522;
  }
  .brand { display: flex; align-items: center; gap: 14px; min-width: 0; }
  .brand-mark { display: grid; grid-template-columns: repeat(3, 8px); gap: 3px; flex: none; }
  .brand-mark i { display: block; width: 8px; height: 8px; border-radius: 2px; background: #E1141A; }
  .brand-mark i:nth-child(2), .brand-mark i:nth-child(4) { background: #9A1218; opacity: .45; }
  .brand-mark i:nth-child(6), .brand-mark i:nth-child(8) { background: #FF5A5E; opacity: .8; }
  .brand-mark i:nth-child(3), .brand-mark i:nth-child(7) { background: #F08A80; opacity: .55; }
  .brand strong { display: block; font-size: 15px; letter-spacing: -.01em; }
  .brand span { display: block; margin-top: 2px; font-size: 12px; color: #a9938a; }
  .controls { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
  .seg {
    display: inline-flex; padding: 3px; gap: 2px;
    background: #211816; border: 1px solid #3a2a26; border-radius: 10px;
  }
  .seg button, .reload {
    appearance: none; border: 0; cursor: pointer;
    font: inherit; font-size: 13px; font-weight: 600;
    color: #cbbab2; background: transparent; border-radius: 7px;
    padding: 7px 13px;
  }
  .seg button:hover, .reload:hover { color: #fff; background: #2c201d; }
  .seg button.active { color: #1E0B0C; background: #FBF3EC; }
  .seg button:focus-visible, .reload:focus-visible, .item:focus-visible { outline: 2px solid #FF5A5E; outline-offset: 3px; }
  .reload { border: 1px solid #3a2a26; padding: 8px 13px; }
  .hint { padding: 14px 28px 0; font-size: 12.5px; color: #9d877f; }
  .stage {
    display: flex; flex-wrap: wrap; align-items: flex-start;
    justify-content: center; justify-content: safe center; gap: 32px;
    width: 100%; min-width: 0;
    padding: 22px 28px 72px;
  }
  .stage[data-view="light"] .sheet[data-scheme="dark"],
  .stage[data-view="dark"] .sheet[data-scheme="light"] { display: none; }
  .sheet { flex: 0 0 880px; width: 880px; }
  .sheet-head {
    display: flex; align-items: center; gap: 10px;
    margin: 0 2px 10px;
    color: #d2c2ba; font-size: 12px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase;
  }
  .sheet-head::before { content: ""; width: 9px; height: 9px; border-radius: 2px; background: #FBF3EC; }
  .sheet[data-scheme="dark"] .sheet-head::before { background: #FF5A5E; }
  .sheet-head .meta { margin-left: auto; color: #9b8780; font-size: 12px; font-weight: 500; letter-spacing: 0; text-transform: none; }
  .sheet-canvas {
    width: 880px; padding: 26px 0;
    border-radius: 12px; border: 1px solid rgba(255,255,255,.08);
    box-shadow: 0 24px 70px rgba(0,0,0,.38);
  }
  .sheet[data-scheme="light"] .sheet-canvas { background: #ffffff; }
  .sheet[data-scheme="dark"] .sheet-canvas { background: #0d1117; }
  .readme { width: 880px; margin: 0 auto; }
  .row { display: flex; justify-content: center; align-items: flex-start; column-gap: 0.5%; margin: 0 0 13px; }
  .row:last-child { margin-bottom: 0; }
  .row.single .item { width: 100%; }
  .row.pair .item { width: 49%; }
  .row.links .item { width: 23%; }
  .item { display: block; text-decoration: none; line-height: 0; border-radius: 26px; }
  .item img { display: block; width: 100%; height: auto; }
  .note { padding: 0 28px 40px; color: #9d877f; font-size: 12.5px; line-height: 1.55; max-width: 900px; }
  .note code { color: #e6d8d1; background: #241917; padding: 2px 6px; border-radius: 5px; }
  @media (prefers-reduced-motion: reduce) { * { scroll-behavior: auto; } }
</style>
</head>
<body>
<header class="bar">
  <div class="brand">
    <span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>
    <div>
      <strong>Profile cards</strong>
      <span>README preview · 880 px GitHub column</span>
    </div>
  </div>
  <div class="controls">
    <div class="seg" role="group" aria-label="Preview theme">
      <button type="button" data-view="both" class="active" aria-pressed="true">Both</button>
      <button type="button" data-view="light" aria-pressed="false">Light</button>
      <button type="button" data-view="dark" aria-pressed="false">Dark</button>
    </div>
    <button type="button" class="reload" onclick="location.reload()">Restart loops</button>
  </div>
</header>
<p class="hint">${dataNote} Cards loop every 12 seconds; the resting state is the finished card. With <code>prefers-reduced-motion</code>, the finished cards show with no movement.</p>
<main class="stage" data-view="both">
  <section class="sheet" data-scheme="light" aria-label="Light theme preview">
    <div class="sheet-head">Light <span class="meta">100% = 880 px · pairs 49% · buttons 23%</span></div>
    <div class="sheet-canvas"><div class="readme">
${lightRows}
    </div></div>
  </section>
  <section class="sheet" data-scheme="dark" aria-label="Dark theme preview">
    <div class="sheet-head">Dark <span class="meta">100% = 880 px · pairs 49% · buttons 23%</span></div>
    <div class="sheet-canvas"><div class="readme">
${darkRows}
    </div></div>
  </section>
</main>
<p class="note">This page is generated by <code>profile/render.mjs</code> and served locally by <code>npm run preview</code>. The images are the exact SVGs referenced by <code>README.md</code>; cards are embedded as images, so interaction is limited to the surrounding project and link anchors.</p>
<script>
  (() => {
    const stage = document.querySelector('.stage');
    const buttons = [...document.querySelectorAll('.seg button')];
    for (const button of buttons) {
      button.addEventListener('click', () => {
        stage.dataset.view = button.dataset.view;
        for (const other of buttons) {
          const active = other === button;
          other.classList.toggle('active', active);
          other.setAttribute('aria-pressed', String(active));
        }
      });
    }
  })();
</script>
</body>
</html>
`;
}
