#!/usr/bin/env node
/**
 * Fetch public GitHub profile data with the GraphQL API.
 *
 * Reads:  profile/config.json
 * Writes: profile/data/github.json (gitignored)
 *
 * Without GITHUB_TOKEN this exits 0 without touching existing data, so
 * `render.mjs` can fall back to sample data (or reuse the last fetched file).
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PROFILE_DIR = path.dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = path.join(PROFILE_DIR, 'config.json');
const DATA_PATH = path.join(PROFILE_DIR, 'data', 'github.json');
const ENDPOINT = 'https://api.github.com/graphql';

const token = process.env.GITHUB_TOKEN?.trim();

if (!token) {
  console.log(
    'No GITHUB_TOKEN set. Skipping fetch; the renderer will use profile/data/github.json if present, otherwise sample data.'
  );
  process.exit(0);
}

const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
const login = String(config.username || '').trim();

if (!login) {
  console.error('profile/config.json is missing a "username".');
  process.exit(1);
}

const QUERY = `
  query ProfileCards($login: String!) {
    user(login: $login) {
      login
      name
      followers {
        totalCount
      }
      contributionsCollection {
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
              weekday
            }
          }
        }
        totalCommitContributions
        totalPullRequestContributions
        totalIssueContributions
        restrictedContributionsCount
      }
      repositories(
        first: 100
        ownerAffiliations: OWNER
        privacy: PUBLIC
        orderBy: { field: UPDATED_AT, direction: DESC }
      ) {
        totalCount
        nodes {
          name
          description
          url
          homepageUrl
          stargazerCount
          isFork
          primaryLanguage {
            name
          }
          languages(first: 8, orderBy: { field: SIZE, direction: DESC }) {
            edges {
              size
              node {
                name
              }
            }
          }
        }
      }
    }
  }
`;

let payload;
try {
  const response = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'profile-cards-fetch',
    },
    body: JSON.stringify({ query: QUERY, variables: { login } }),
  });

  const text = await response.text();
  try {
    payload = JSON.parse(text);
  } catch {
    throw new Error(`GitHub returned HTTP ${response.status} with a non-JSON body.`);
  }

  if (!response.ok) {
    const detail = payload?.message || text.slice(0, 240);
    throw new Error(`GitHub GraphQL responded HTTP ${response.status}: ${detail}`);
  }
} catch (error) {
  console.error(`Could not fetch GitHub data: ${error.message}`);
  process.exit(1);
}

if (payload.errors?.length) {
  console.error(`GitHub GraphQL error: ${payload.errors.map((e) => e.message).join('; ')}`);
  process.exit(1);
}

const user = payload.data?.user;
if (!user) {
  console.error(`GitHub user "${login}" was not found (or is not visible to this token).`);
  process.exit(1);
}

const repositories = user.repositories.nodes.filter(Boolean);
const ownedRepos = repositories.filter((repo) => !repo.isFork);
const languageTotals = new Map();

for (const repo of ownedRepos) {
  for (const edge of repo.languages?.edges || []) {
    const name = edge?.node?.name;
    const size = Number(edge?.size) || 0;
    if (!name || size <= 0) continue;
    languageTotals.set(name, (languageTotals.get(name) || 0) + size);
  }
}

const languages = [...languageTotals.entries()]
  .map(([name, size]) => ({ name, size }))
  .sort((a, b) => b.size - a.size || a.name.localeCompare(b.name));

const calendar = user.contributionsCollection.contributionCalendar;
const weeks = calendar.weeks.map((week) =>
  week.contributionDays.map((day) => ({
    date: day.date,
    count: day.contributionCount,
    weekday: day.weekday,
  }))
);

const data = {
  source: 'github',
  fetchedAt: new Date().toISOString(),
  username: user.login,
  profile: {
    login: user.login,
    name: user.name || user.login,
    followers: user.followers.totalCount,
  },
  stats: {
    commits: user.contributionsCollection.totalCommitContributions || 0,
    pullRequests: user.contributionsCollection.totalPullRequestContributions || 0,
    issues: user.contributionsCollection.totalIssueContributions || 0,
    stars: ownedRepos.reduce((sum, repo) => sum + (repo.stargazerCount || 0), 0),
    repos: user.repositories.totalCount || repositories.length,
    followers: user.followers.totalCount || 0,
  },
  contributions: {
    total: calendar.totalContributions || 0,
    restricted: user.contributionsCollection.restrictedContributionsCount || 0,
    weeks,
  },
  languages,
  repositories: repositories.map((repo) => ({
    name: repo.name,
    description: repo.description || '',
    url: repo.url,
    homepage: repo.homepageUrl || '',
    stars: repo.stargazerCount || 0,
    isFork: Boolean(repo.isFork),
    language: repo.primaryLanguage?.name || null,
  })),
};

await fs.mkdir(path.dirname(DATA_PATH), { recursive: true });
await fs.writeFile(DATA_PATH, `${JSON.stringify(data, null, 2)}\n`, 'utf8');

console.log(
  `Saved profile/data/github.json for @${data.username}: ` +
    `${data.stats.repos} repos, ${data.stats.commits} commits, ` +
    `${data.contributions.total} contributions, ${data.languages.length} languages.`
);
