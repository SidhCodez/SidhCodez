#!/usr/bin/env node
/**
 * Draw every profile card in light and dark, then write README.md and the
 * local preview page.
 *
 *   inputs : profile/config.json, optional profile/data/github.json, photo
 *   outputs: profile/cards/*.svg (light + dark), README.md, preview/index.html
 *
 * Each card is a self-contained SVG: CSS keyframes only, subset JetBrains Mono
 * embedded as base64 woff2, icons inlined. The base styles are the finished
 * card, so prefers-reduced-motion (animation: none) shows the finished state.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { PROFILE_DIR, ROOT, CARDS_DIR, THEMES, loadPhotoGrids } from './lib/core.mjs';
import {
  buildHeader,
  buildAbout,
  buildStack,
  buildStats,
  buildLanguages,
} from './lib/cards-a.mjs';
import {
  buildStreak,
  buildProjectsHeading,
  buildProject,
  buildLink,
  buildFooter,
} from './lib/cards-b.mjs';
import {
  buildSampleData,
  normalizeWeeks,
  withContributionLevels,
  computeStreaks,
  isoDate,
} from './lib/sample.mjs';
import { assignCardIds, buildReadme, buildPreview } from './lib/readme.mjs';

const CONFIG_PATH = path.join(PROFILE_DIR, 'config.json');
const DATA_PATH = path.join(PROFILE_DIR, 'data', 'github.json');
const README_PATH = path.join(ROOT, 'README.md');
const PREVIEW_PATH = path.join(ROOT, 'preview', 'index.html');
const THEME_NAMES = ['light', 'dark'];

async function readJson(file) {
  return JSON.parse(await fs.readFile(file, 'utf8'));
}

function looksUsable(data, username) {
  return Boolean(
    data &&
      typeof data === 'object' &&
      String(data.username).toLowerCase() === String(username).toLowerCase() &&
      data.stats &&
      typeof data.stats === 'object' &&
      data.contributions &&
      Array.isArray(data.contributions.weeks) &&
      data.contributions.weeks.length > 0 &&
      Array.isArray(data.languages)
  );
}

async function loadData(config) {
  try {
    const fetched = await readJson(DATA_PATH);
    if (looksUsable(fetched, config.username)) {
      return { data: fetched, sample: false };
    }
    console.warn(
      'profile/data/github.json exists but is incomplete or belongs to another username; rendering with sample data instead.'
    );
  } catch (error) {
    if (error.code !== 'ENOENT') {
      console.warn(`Could not read profile/data/github.json (${error.message}); rendering with sample data instead.`);
    }
  }
  return { data: buildSampleData(config.username), sample: true };
}

function validateSvg(name, svg) {
  const problems = [];
  if (!svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')) problems.push('missing SVG root');
  if (!svg.trimEnd().endsWith('</svg>')) problems.push('missing closing tag');
  if (/<script\b/i.test(svg)) problems.push('contains a script element');
  if (/<foreignObject\b/i.test(svg)) problems.push('contains foreignObject');
  if (/\son[a-z]+\s*=/i.test(svg)) problems.push('contains an inline event handler');
  if (/(?:href|src)\s*=\s*["'](?!#|data:)/i.test(svg)) problems.push('references an outside file');
  if (/@import\b/i.test(svg)) problems.push('uses @import');
  if (problems.length) {
    throw new Error(`Invalid card ${name}: ${problems.join(', ')}`);
  }
}

function validateConfig(config) {
  const required = ['username', 'shortName', 'role', 'location', 'photo', 'about', 'stack', 'projects', 'links'];
  const missing = required.filter((key) => config[key] === undefined || config[key] === null || config[key] === '');
  if (missing.length) {
    throw new Error(`profile/config.json is missing: ${missing.join(', ')}`);
  }
  if (!Array.isArray(config.about) || !Array.isArray(config.stack) || !Array.isArray(config.projects) || !Array.isArray(config.links)) {
    throw new Error('profile/config.json: about, stack, projects and links must be arrays.');
  }
}

async function main() {
  const config = await readJson(CONFIG_PATH);
  validateConfig(config);

  const { data, sample } = await loadData(config);
  const weeks = withContributionLevels(normalizeWeeks(data));
  const todayIso = isoDate(Date.now());
  const streaks = computeStreaks(weeks, todayIso);
  const photo = await loadPhotoGrids(config.photo);
  const { projectCards, linkCards } = assignCardIds(config);

  const ctx = {
    config,
    data,
    sample,
    weeks,
    streaks,
    todayIso,
    photo,
    projectCards,
    linkCards,
    projects: projectCards,
    themes: THEMES,
  };

  const builders = [
    ['header', (theme) => buildHeader(theme, ctx)],
    ['about', (theme) => buildAbout(theme, ctx)],
    ['stack', (theme) => buildStack(theme, ctx)],
    ['stats', (theme) => buildStats(theme, ctx)],
    ['languages', (theme) => buildLanguages(theme, ctx)],
    ['streak', (theme) => buildStreak(theme, ctx)],
    ['projects-heading', (theme) => buildProjectsHeading(theme, ctx)],
    ...projectCards.map((project, index) => [project.id, (theme) => buildProject(theme, ctx, project, index)]),
    ...linkCards.map((link) => [link.id, (theme) => buildLink(theme, ctx, link)]),
    ['footer', (theme) => buildFooter(theme)],
  ];

  await fs.mkdir(CARDS_DIR, { recursive: true });
  const written = new Set();

  for (const [base, build] of builders) {
    for (const themeName of THEME_NAMES) {
      const card = build(themeName);
      const svg = await card.finalize();
      const filename = `${base}-${themeName}.svg`;
      validateSvg(filename, svg);
      await fs.writeFile(path.join(CARDS_DIR, filename), svg, 'utf8');
      written.add(filename);
    }
  }

  // Drop stale cards from earlier runs, but never touch anything outside this folder's SVGs.
  for (const existing of await fs.readdir(CARDS_DIR)) {
    if (existing.endsWith('.svg') && !written.has(existing)) {
      await fs.unlink(path.join(CARDS_DIR, existing));
    }
  }

  await fs.writeFile(README_PATH, buildReadme(ctx), 'utf8');
  await fs.mkdir(path.dirname(PREVIEW_PATH), { recursive: true });
  await fs.writeFile(PREVIEW_PATH, buildPreview(ctx), 'utf8');

  console.log(`Data: ${sample ? 'SAMPLE (no fetched profile/data/github.json)' : `GitHub data from ${data.fetchedAt}`}`);
  console.log(`Photo: ${config.photo} -> ${photo.light.filter(Boolean).length} filled cells in the 40x40 grid`);
  console.log(`Cards: ${written.size} SVGs (${builders.length} cards x light/dark) in profile/cards`);
  console.log('Wrote README.md and preview/index.html');
}

main().catch((error) => {
  console.error(`Render failed: ${error.message}`);
  process.exitCode = 1;
});
