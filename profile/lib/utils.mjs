import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '../..');

const FONT_REGULAR_PATH = path.join(
  ROOT_DIR,
  'node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2'
);
const FONT_BOLD_PATH = path.join(
  ROOT_DIR,
  'node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2'
);

let fontRegularBuf = null;
let fontBoldBuf = null;

async function loadFonts() {
  if (!fontRegularBuf) {
    fontRegularBuf = await fs.readFile(FONT_REGULAR_PATH);
  }
  if (!fontBoldBuf) {
    fontBoldBuf = await fs.readFile(FONT_BOLD_PATH);
  }
  return { regular: fontRegularBuf, bold: fontBoldBuf };
}

export function escapeXml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function shortHash(text) {
  return crypto.createHash('sha256').update(String(text)).digest('hex').slice(0, 7);
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function wrapText(text, maxChars, maxLines = 3) {
  const words = String(text ?? '').trim().split(/\s+/);
  const lines = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word.length > maxChars ? word.slice(0, maxChars - 1) + '…' : word;
      if (lines.length === maxLines - 1) {
        // Put remaining into last line truncated if needed
        const idx = words.indexOf(word);
        const rest = words.slice(idx).join(' ');
        current = rest.length > maxChars ? rest.slice(0, maxChars - 1) + '…' : rest;
        break;
      }
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

export function formatCompactNumber(n) {
  const num = Number(n) || 0;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (num >= 10_000) return `${(num / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  return num.toLocaleString('en-US');
}

export function formatShortDate(isoDate) {
  if (!isoDate) return '';
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export async function embedSubsetFontCss(textCorpus) {
  const { regular, bold } = await loadFonts();
  const uniqueChars = Array.from(new Set(String(textCorpus || ' ') + ' ')).join('');

  const [subReg, subBold] = await Promise.all([
    subsetFont(regular, uniqueChars, { targetFormat: 'woff2' }),
    subsetFont(bold, uniqueChars, { targetFormat: 'woff2' }),
  ]);

  return `
    @font-face {
      font-family: 'JetBrains Mono';
      font-style: normal;
      font-weight: 400;
      font-display: block;
      src: url(data:font/woff2;base64,${subReg.toString('base64')}) format('woff2');
    }
    @font-face {
      font-family: 'JetBrains Mono';
      font-style: normal;
      font-weight: 700;
      font-display: block;
      src: url(data:font/woff2;base64,${subBold.toString('base64')}) format('woff2');
    }
  `;
}

/**
 * Generates N discrete wave keyframes over a 12s loop where:
 * - t=0% is the finished resting state (opacity: 1, scale(1))
 * - 0%..4% clears the elements
 * - 6%..28% ripples elements back in across `buckets` steps
 * - 28%..97% holds steady (~8.3s out of 12s)
 */
export function makePopWaveCss(prefix, buckets, durationSec = 12, startPct = 6, spanPct = 20) {
  const lines = [];
  for (let i = 0; i < buckets; i++) {
    const t0 = startPct + (i / Math.max(1, buckets - 1)) * spanPct;
    const tPeak = Math.min(94, t0 + 3.2);
    const tSettle = Math.min(96, t0 + 5.0);
    lines.push(`
      .${prefix}-${i} {
        transform-box: fill-box;
        transform-origin: center;
        animation: ${prefix}-kf-${i} ${durationSec}s cubic-bezier(0.22, 1, 0.36, 1) infinite;
      }
      @keyframes ${prefix}-kf-${i} {
        0% { opacity: 1; transform: scale(1); }
        3% { opacity: 0; transform: scale(0.35); }
        ${t0.toFixed(2)}% { opacity: 0; transform: scale(0.35); }
        ${tPeak.toFixed(2)}% { opacity: 1; transform: scale(1.07); }
        ${tSettle.toFixed(2)}% { opacity: 1; transform: scale(1); }
        100% { opacity: 1; transform: scale(1); }
      }
    `);
  }
  return lines.join('\n');
}

export function computeStreaks(weeks) {
  const days = [];
  for (const w of weeks ?? []) {
    for (const d of w.contributionDays ?? []) {
      days.push(d);
    }
  }
  days.sort((a, b) => a.date.localeCompare(b.date));

  let longestLen = 0;
  let longestStart = null;
  let longestEnd = null;
  let curLen = 0;
  let curStart = null;

  for (const day of days) {
    if ((day.contributionCount ?? 0) > 0) {
      if (curLen === 0) curStart = day.date;
      curLen += 1;
      if (curLen > longestLen) {
        longestLen = curLen;
        longestStart = curStart;
        longestEnd = day.date;
      }
    } else {
      curLen = 0;
      curStart = null;
    }
  }

  // Current streak: count backwards from last day (allow today = 0 if yesterday > 0)
  let currentLen = 0;
  let currentStart = null;
  let currentEnd = null;

  if (days.length > 0) {
    let idx = days.length - 1;
    if ((days[idx].contributionCount ?? 0) === 0 && idx > 0 && (days[idx - 1].contributionCount ?? 0) > 0) {
      idx -= 1;
    }
    if ((days[idx]?.contributionCount ?? 0) > 0) {
      currentEnd = days[idx].date;
      while (idx >= 0 && (days[idx].contributionCount ?? 0) > 0) {
        currentStart = days[idx].date;
        currentLen += 1;
        idx -= 1;
      }
    }
  }

  return {
    days,
    longest: {
      length: longestLen,
      start: longestStart,
      end: longestEnd,
    },
    current: {
      length: currentLen,
      start: currentStart,
      end: currentEnd,
    },
  };
}

export function buildSampleData(username) {
  const rand = mulberry32(20261216);
  const weeks = [];
  const endDate = new Date('2026-12-16T00:00:00Z');
  // Start 52 weeks + sunday alignment
  const startDate = new Date(endDate);
  startDate.setUTCDate(startDate.getUTCDate() - 364);
  const dayOfWeek = startDate.getUTCDay();
  startDate.setUTCDate(startDate.getUTCDate() - dayOfWeek);

  let totalContributions = 0;
  const cur = new Date(startDate);
  for (let w = 0; w < 53; w++) {
    const contributionDays = [];
    for (let d = 0; d < 7; d++) {
      if (cur > endDate) break;
      const iso = cur.toISOString().slice(0, 10);
      const inStreakWindow = w >= 24 && w <= 27 && (w > 24 || d >= 2) && (w < 27 || d <= 4);
      const inRecentWindow = w >= 51;
      let count = 0;
      if (inStreakWindow || inRecentWindow) {
        count = 2 + Math.floor(rand() * 7);
      } else {
        const r = rand();
        if (r > 0.56) count = 1 + Math.floor(rand() * 4);
        if (r > 0.86) count = 5 + Math.floor(rand() * 6);
      }
      totalContributions += count;
      const level =
        count === 0
          ? 'NONE'
          : count <= 2
            ? 'FIRST_QUARTILE'
            : count <= 5
              ? 'SECOND_QUARTILE'
              : count <= 8
                ? 'THIRD_QUARTILE'
                : 'FOURTH_QUARTILE';
      contributionDays.push({
        date: iso,
        contributionCount: count,
        contributionLevel: level,
        weekday: d,
      });
      cur.setUTCDate(cur.getUTCDate() + 1);
    }
    weeks.push({ contributionDays });
  }

  return {
    isSample: true,
    username,
    stats: {
      commits: 412,
      prs: 28,
      issues: 14,
      stars: 19,
      repos: 17,
    },
    contributionCalendar: {
      totalContributions,
      weeks,
    },
    languages: [
      { name: 'Python', color: '#3572A5', size: 42000 },
      { name: 'TypeScript', color: '#3178c6', size: 24000 },
      { name: 'JavaScript', color: '#f1e05a', size: 17000 },
      { name: 'C++', color: '#f34b7d', size: 10000 },
      { name: 'HTML', color: '#e34c26', size: 7000 },
    ],
  };
}
