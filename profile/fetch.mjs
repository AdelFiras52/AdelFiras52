import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');
const DATA_DIR = path.join(__dirname, 'data');
const OUT_PATH = path.join(DATA_DIR, 'github.json');

const USER_QUERY = `
query ProfileData($login: String!, $cursor: String) {
  user(login: $login) {
    login
    name
    followers {
      totalCount
    }
    contributionsCollection {
      totalCommitContributions
      totalPullRequestContributions
      totalIssueContributions
      totalRepositoryContributions
      restrictedContributionsCount
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
            contributionLevel
            weekday
          }
        }
      }
    }
    pullRequests {
      totalCount
    }
    issues {
      totalCount
    }
    repositories(
      first: 100
      after: $cursor
      ownerAffiliations: OWNER
      isFork: false
      privacy: PUBLIC
      orderBy: { field: UPDATED_AT, direction: DESC }
    ) {
      totalCount
      pageInfo {
        hasNextPage
        endCursor
      }
      nodes {
        name
        stargazerCount
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node {
              name
              color
            }
          }
        }
      }
    }
  }
}
`;

async function graphql(token, query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'profile-cards-generator',
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`GitHub GraphQL HTTP ${res.status}: ${body}`);
  }

  const json = await res.json();
  if (json.errors && json.errors.length > 0) {
    throw new Error(`GitHub GraphQL error: ${JSON.stringify(json.errors)}`);
  }
  return json.data;
}

async function main() {
  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    console.log('GITHUB_TOKEN is not set; skipping fetch and keeping existing/sample data.');
    process.exit(0);
  }

  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  const login = config.username;
  if (!login) {
    throw new Error('Missing "username" in profile/config.json');
  }

  let cursor = null;
  let hasNextPage = true;
  let userSummary = null;
  const repoNodes = [];

  while (hasNextPage) {
    const data = await graphql(token, USER_QUERY, { login, cursor });
    const user = data?.user;
    if (!user) {
      throw new Error(`GitHub user "${login}" not found`);
    }

    if (!userSummary) {
      userSummary = {
        login: user.login,
        name: user.name,
        followers: user.followers?.totalCount ?? 0,
        contributionsCollection: user.contributionsCollection,
        totalPullRequests: user.pullRequests?.totalCount ?? 0,
        totalIssues: user.issues?.totalCount ?? 0,
        totalRepos: user.repositories?.totalCount ?? 0,
      };
    }

    const repos = user.repositories;
    repoNodes.push(...(repos?.nodes ?? []));
    hasNextPage = Boolean(repos?.pageInfo?.hasNextPage);
    cursor = repos?.pageInfo?.endCursor ?? null;
  }

  let stars = 0;
  const languageMap = new Map();

  for (const repo of repoNodes) {
    stars += repo.stargazerCount ?? 0;
    for (const edge of repo.languages?.edges ?? []) {
      const name = edge.node?.name;
      if (!name) continue;
      const prev = languageMap.get(name) ?? {
        name,
        color: edge.node?.color ?? '#E1141A',
        size: 0,
      };
      prev.size += edge.size ?? 0;
      languageMap.set(name, prev);
    }
  }

  const languages = Array.from(languageMap.values()).sort((a, b) => b.size - a.size);
  const cc = userSummary.contributionsCollection;
  const commits =
    (cc?.totalCommitContributions ?? 0) + (cc?.restrictedContributionsCount ?? 0);

  const output = {
    fetchedAt: new Date().toISOString(),
    username: userSummary.login,
    followers: userSummary.followers,
    stats: {
      commits,
      prs: Math.max(userSummary.totalPullRequests, cc?.totalPullRequestContributions ?? 0),
      issues: Math.max(userSummary.totalIssues, cc?.totalIssueContributions ?? 0),
      stars,
      repos: userSummary.totalRepos,
    },
    contributionCalendar: cc.contributionCalendar,
    languages,
  };

  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(OUT_PATH, JSON.stringify(output, null, 2) + '\n', 'utf8');
  console.log(`Saved GitHub profile data to ${path.relative(ROOT_DIR, OUT_PATH)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
