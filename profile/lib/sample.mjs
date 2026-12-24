/**
 * Data shaping shared by the renderer: the labelled sample dataset (used only
 * when no fetched GitHub data exists), calendar normalisation, streaks and
 * language rounding to a 100-square grid.
 */

const DAY_MS = 86_400_000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function isoDate(date) {
  return new Date(date).toISOString().slice(0, 10);
}

export function parseDateUTC(value) {
  return new Date(`${value}T00:00:00Z`);
}

export function diffDays(fromIso, toIso) {
  return Math.round((parseDateUTC(toIso) - parseDateUTC(fromIso)) / DAY_MS);
}

export function formatDate(iso, { year = true } = {}) {
  if (!iso) return '';
  const d = parseDateUTC(iso);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}${year ? `, ${d.getUTCFullYear()}` : ''}`;
}

export function formatRange(startIso, endIso, { forceYears = false } = {}) {
  if (!startIso || !endIso) return '';
  const a = parseDateUTC(startIso);
  const b = parseDateUTC(endIso);
  if (startIso === endIso) return formatDate(startIso);
  const sameYear = a.getUTCFullYear() === b.getUTCFullYear();
  if (sameYear && !forceYears) {
    return `${MONTHS[a.getUTCMonth()]} ${a.getUTCDate()} - ${formatDate(endIso)}`;
  }
  return `${formatDate(startIso)} - ${formatDate(endIso)}`;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministic sample data. It is only ever shown with the "Sample data"
 * badge on the stats, languages and streak cards.
 */
export function buildSampleData(username) {
  const now = new Date();
  const todayMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const todayDow = new Date(todayMs).getUTCDay();
  const totalDays = 371; // 53 full weeks
  const startMs = todayMs - (totalDays - 1 - todayDow) * DAY_MS;
  const todayIndex = totalDays - 1 - todayDow;

  const currentLength = 9;
  const currentStart = todayIndex - (currentLength - 1);
  const longestStart = 172;
  const longestLength = 34;
  const forcedZero = new Set([
    currentStart - 1,
    longestStart - 1,
    longestStart + longestLength,
  ]);

  const rng = mulberry32(0x51dd1c0d);
  const counts = new Array(totalDays).fill(0);

  for (let t = 0; t < totalDays; t += 1) {
    if (t > todayIndex) {
      counts[t] = 0;
      continue;
    }
    if (t >= currentStart) {
      counts[t] = [4, 6, 3, 8, 5, 7, 4, 9, 5][t - currentStart];
      continue;
    }
    if (t >= longestStart && t < longestStart + longestLength) {
      counts[t] = [3, 5, 4, 7, 2, 6, 4, 8, 5][(t - longestStart) % 9];
      continue;
    }
    if (forcedZero.has(t)) {
      counts[t] = 0;
      continue;
    }

    const dow = (todayDow + (t - todayIndex) + 7000) % 7;
    const weekend = dow === 0 || dow === 6;
    const r = rng();
    if (r < (weekend ? 0.3 : 0.2)) {
      counts[t] = 0;
    } else {
      const weights = [1, 1, 2, 2, 2, 3, 3, 4, 4, 5, 6, 7];
      counts[t] = weights[Math.floor(rng() * weights.length)];
    }
  }

  const weeks = [];
  for (let w = 0; w < 53; w += 1) {
    const days = [];
    for (let d = 0; d < 7; d += 1) {
      const t = w * 7 + d;
      days.push({
        date: isoDate(startMs + t * DAY_MS),
        count: counts[t],
        weekday: d,
        future: t > todayIndex,
      });
    }
    weeks.push(days);
  }

  const total = counts.reduce((sum, value) => sum + value, 0);

  return {
    source: 'sample',
    fetchedAt: null,
    username,
    profile: { login: username, name: username, followers: 48 },
    stats: {
      commits: Math.round(total * 0.68),
      pullRequests: 42,
      issues: 31,
      stars: 186,
      repos: 24,
      followers: 48,
    },
    contributions: { total, restricted: 0, weeks },
    languages: [
      { name: 'TypeScript', size: 3400 },
      { name: 'JavaScript', size: 2200 },
      { name: 'CSS', size: 1400 },
      { name: 'HTML', size: 1100 },
      { name: 'Python', size: 800 },
      { name: 'MDX', size: 500 },
      { name: 'Shell', size: 300 },
      { name: 'JSON', size: 150 },
      { name: 'SQL', size: 150 },
    ],
  };
}

/** Accepts either our compact week arrays or raw GraphQL week nodes. */
export function normalizeWeeks(data) {
  const rawWeeks = data?.contributions?.weeks || data?.calendar?.weeks || [];
  return rawWeeks.map((week) => {
    const rawDays = Array.isArray(week) ? week : week?.contributionDays || week?.days || [];
    return rawDays.map((day, index) => ({
      date: day.date,
      count: Number(day.count ?? day.contributionCount ?? 0) || 0,
      weekday: Number.isInteger(day.weekday) ? day.weekday : index,
      future: Boolean(day.future),
    }));
  });
}

/**
 * Adds contribution levels (0..4) to every day, using quartiles of the
 * non-zero days in this calendar.
 */
export function withContributionLevels(weeks) {
  const counts = [];
  for (const week of weeks) {
    for (const day of week) {
      if (!day.future && day.count > 0) counts.push(day.count);
    }
  }
  counts.sort((a, b) => a - b);
  const quantile = (p) => {
    if (!counts.length) return 0;
    const index = Math.min(counts.length - 1, Math.max(0, Math.ceil(p * counts.length) - 1));
    return counts[index];
  };
  const t1 = quantile(0.25);
  const t2 = quantile(0.5);
  const t3 = quantile(0.75);

  return weeks.map((week) =>
    week.map((day) => {
      let level = 0;
      if (!day.future && day.count > 0) {
        if (day.count <= t1) level = 1;
        else if (day.count <= t2) level = 2;
        else if (day.count <= t3) level = 3;
        else level = 4;
      }
      return { ...day, level };
    })
  );
}

/**
 * Current and longest streaks from the calendar. Future days are ignored.
 */
export function computeStreaks(weeks, todayIso = isoDate(Date.now())) {
  const days = [];
  for (const week of weeks) {
    for (const day of week) {
      if (!day.future && day.date <= todayIso && Number.isFinite(day.count)) days.push(day);
    }
  }
  days.sort((a, b) => a.date.localeCompare(b.date));

  let current = { length: 0, start: null, end: null };
  let end = days.length - 1;
  if (end >= 0 && days[end].count <= 0) end -= 1;
  if (end >= 0 && days[end].count > 0) {
    let start = end;
    while (
      start > 0 &&
      days[start - 1].count > 0 &&
      diffDays(days[start - 1].date, days[start].date) === 1
    ) {
      start -= 1;
    }
    current = { length: end - start + 1, start: days[start].date, end: days[end].date };
  }

  let longest = { length: 0, start: null, end: null };
  let runStart = -1;
  let runLength = 0;
  for (let i = 0; i < days.length; i += 1) {
    const day = days[i];
    if (day.count > 0) {
      if (runLength === 0 || diffDays(days[i - 1].date, day.date) !== 1) {
        runStart = i;
        runLength = 1;
      } else {
        runLength += 1;
      }
      if (runLength > longest.length) {
        longest = { length: runLength, start: days[runStart].date, end: day.date };
      }
    } else {
      runLength = 0;
      runStart = -1;
    }
  }

  return { current, longest, days };
}

/**
 * Collapses to at most 7 legend rows (top 6 + Other), then converts shares to
 * 100 unit squares with the largest-remainder method.
 */
export function prepareLanguages(languages) {
  const sorted = (languages || [])
    .map((lang) => ({ name: String(lang.name), size: Number(lang.size) || 0 }))
    .filter((lang) => lang.size > 0)
    .sort((a, b) => b.size - a.size || a.name.localeCompare(b.name));

  if (!sorted.length) return [];

  const grouped =
    sorted.length > 7
      ? [
          ...sorted.slice(0, 6),
          { name: 'Other', size: sorted.slice(6).reduce((sum, lang) => sum + lang.size, 0) },
        ]
      : sorted;

  const total = grouped.reduce((sum, lang) => sum + lang.size, 0);
  const raw = grouped.map((lang) => ({ ...lang, exact: (lang.size / total) * 100 }));
  const cells = raw.map((lang) => Math.floor(lang.exact));
  let remaining = 100 - cells.reduce((sum, value) => sum + value, 0);

  const order = raw
    .map((lang, index) => ({ index, fraction: lang.exact - Math.floor(lang.exact) }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);

  for (let k = 0; remaining > 0 && order.length; k += 1, remaining -= 1) {
    cells[order[k % order.length].index] += 1;
  }

  return raw
    .map((lang, index) => ({
      name: lang.name,
      size: lang.size,
      squares: cells[index],
    }))
    .filter((lang) => lang.squares > 0);
}
