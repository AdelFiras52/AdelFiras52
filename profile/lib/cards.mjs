import { getFaceColor } from './avatar.mjs';
import { renderIconSvg } from './icons.mjs';
import { renderPixelNameMatrix } from './pixelfont.mjs';
import {
  computeStreaks,
  embedSubsetFontCss,
  escapeXml,
  formatCompactNumber,
  formatShortDate,
  makePopWaveCss,
  mulberry32,
  shortHash,
  wrapText,
} from './utils.mjs';

function cardShell({ width, height, theme, title, css, fontCss, body }) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(title)}">
  <style>
    ${fontCss}
    svg {
      font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      shape-rendering: geometricPrecision;
    }
    text {
      font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    }
    ${css}
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation: none !important;
        transition: none !important;
      }
    }
  </style>
  <rect x="0.75" y="0.75" width="${width - 1.5}" height="${height - 1.5}" rx="16" fill="${theme.card}" stroke="${theme.border}" stroke-width="1.5"/>
  ${body}
</svg>
`;
}

function sampleBadge(theme, x, y) {
  return `
    <g transform="translate(${x}, ${y})">
      <rect x="0" y="0" width="96" height="24" rx="6" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
      <rect x="8" y="8" width="8" height="8" rx="2" fill="${theme.squares[3]}"/>
      <text x="22" y="16" font-size="10.5" font-weight="700" fill="${theme.secondary}">Sample data</text>
    </g>
  `;
}

export async function renderHeaderCard(config, avatarGrid, mode) {
  const theme = config.theme[mode];
  const width = 1280;
  const height = 420;

  const name = config.header.name || config.username;
  const role = config.header.role || '';
  const location = config.header.location || '';
  const handle = `@${config.username}`;
  const corpus = `${name}${role}${location}${handle}HEADER`;
  const fontCss = await embedSubsetFontCss(corpus);

  // Left: 40x40 portrait grid
  const avCell = 8.4;
  const avSq = 6.8;
  const avStartX = 46;
  const avStartY = 42;
  const waveBuckets = 28;

  const avatarRects = avatarGrid.cells
    .map((cell) => {
      const x = (avStartX + cell.x * avCell).toFixed(1);
      const y = (avStartY + cell.y * avCell).toFixed(1);
      const color = getFaceColor(cell.shadeIndex, mode, theme.squares[0]);
      const diag = (cell.x + cell.y) / (avatarGrid.size * 2 - 2);
      const bucket = Math.min(waveBuckets - 1, Math.floor(diag * waveBuckets));
      const cls = cell.shadeIndex < 0 ? 'av-bg' : `av-${bucket}`;
      return `<rect class="${cls}" x="${x}" y="${y}" width="${avSq}" height="${avSq}" rx="1.8" fill="${color}"/>`;
    })
    .join('\n    ');

  // Right: 5x7 pixel name on 37x11 grid
  const nameMatrix = renderPixelNameMatrix(name);
  const gridCols = Math.max(37, nameMatrix.cols + 6);
  const gridRows = 11;
  const cellStep = Math.min(22, Math.floor(810 / gridCols));
  const sqSize = cellStep - 4;
  const gridW = gridCols * cellStep;
  const gridStartX = 418 + Math.floor((814 - gridW) / 2);
  const gridStartY = 46;

  const nameOffsetX = Math.floor((gridCols - nameMatrix.cols) / 2);
  const nameOffsetY = Math.floor((gridRows - nameMatrix.rows) / 2);
  const rand = mulberry32(133742);

  const nameRects = [];
  const nameHighlightRects = [];
  const colCssRules = [];
  const usedCols = new Set();

  for (let r = 0; r < gridRows; r++) {
    for (let c = 0; c < gridCols; c++) {
      const mr = r - nameOffsetY;
      const mc = c - nameOffsetX;
      const isName =
        mr >= 0 &&
        mr < nameMatrix.rows &&
        mc >= 0 &&
        mc < nameMatrix.cols &&
        nameMatrix.matrix[mr][mc];

      const x = gridStartX + c * cellStep;
      const y = gridStartY + r * cellStep;
      const randLevel = rand() > 0.62 ? (rand() > 0.65 ? 2 : 1) : 0;
      const bgFill = randLevel === 0 ? theme.squares[0] : theme.squares[1];
      const randomFlashFill = theme.squares[randLevel + 1] ?? theme.squares[2];

      if (isName) {
        usedCols.add(c);
        const litColor = mode === 'dark' ? theme.squares[4] : theme.squares[3];
        nameRects.push(
          `<rect class="nm-on nm-c-${c}" x="${x}" y="${y}" width="${sqSize}" height="${sqSize}" rx="4" fill="${litColor}" data-rand="${randomFlashFill}"/>`
        );
        nameHighlightRects.push(
          `<rect x="${x}" y="${y}" width="${sqSize}" height="${sqSize}" rx="4"/>`
        );
      } else {
        nameRects.push(
          `<rect class="nm-off nm-bg-${c % 12}" x="${x}" y="${y}" width="${sqSize}" height="${sqSize}" rx="4" fill="${bgFill}"/>`
        );
      }
    }
  }

  for (const c of usedCols) {
    const tOn = 10 + (c / Math.max(1, gridCols - 1)) * 13;
    const tLit = (tOn + 2.8).toFixed(2);
    const tSweep = (30 + (c / Math.max(1, gridCols - 1)) * 10).toFixed(2);
    const tSweepPeak = (Number(tSweep) + 2.2).toFixed(2);
    const tSweepEnd = (Number(tSweep) + 5.0).toFixed(2);
    const peakColor = mode === 'dark' ? '#FFD2D4' : '#9A0B10';
    const restColor = mode === 'dark' ? theme.squares[4] : theme.squares[3];

    colCssRules.push(`
      .nm-c-${c} {
        transform-box: fill-box;
        transform-origin: center;
        animation: nm-kf-${c} 12s ease-in-out infinite;
      }
      @keyframes nm-kf-${c} {
        0% { opacity: 1; transform: scale(1); fill: ${restColor}; }
        3% { opacity: 0.35; transform: scale(0.82); fill: ${theme.squares[1]}; }
        7% { opacity: 0.85; transform: scale(0.95); fill: ${theme.squares[2]}; }
        ${tOn.toFixed(2)}% { opacity: 0.85; transform: scale(0.95); fill: ${theme.squares[1]}; }
        ${tLit}% { opacity: 1; transform: scale(1.08); fill: ${restColor}; }
        ${(Number(tLit) + 1.5).toFixed(2)}% { opacity: 1; transform: scale(1); fill: ${restColor}; }
        ${tSweep}% { fill: ${restColor}; transform: scale(1); }
        ${tSweepPeak}% { fill: ${peakColor}; transform: scale(1.06); }
        ${tSweepEnd}% { fill: ${restColor}; transform: scale(1); }
        100% { opacity: 1; transform: scale(1); fill: ${restColor}; }
      }
    `);
  }

  const bgCssRules = Array.from({ length: 12 }, (_, b) => {
    const t0 = 5 + b * 0.7;
    return `
      .nm-bg-${b} {
        animation: nm-bg-kf-${b} 12s ease-in-out infinite;
      }
      @keyframes nm-bg-kf-${b} {
        0% { opacity: 0.72; }
        3% { opacity: 0.35; }
        ${t0.toFixed(2)}% { opacity: 1; }
        18% { opacity: 0.9; }
        26% { opacity: 0.72; }
        100% { opacity: 0.72; }
      }
    `;
  }).join('\n');

  const css = `
    ${makePopWaveCss('av', waveBuckets, 12, 5, 19)}
    .av-bg { opacity: 0.78; }
    ${colCssRules.join('\n')}
    ${bgCssRules}
    .sheen-bar {
      opacity: 0;
      animation: sheen-sweep 12s ease-in-out infinite;
    }
    @keyframes sheen-sweep {
      0%, 27% { transform: translateX(0); opacity: 0; }
      31% { opacity: 0.65; }
      44% { transform: translateX(${gridW + 380}px); opacity: 0; }
      100% { transform: translateX(${gridW + 380}px); opacity: 0; }
    }
    .meta-fade {
      animation: meta-kf 12s ease-out infinite;
    }
    @keyframes meta-kf {
      0% { opacity: 1; }
      4% { opacity: 0.25; }
      18% { opacity: 1; }
      100% { opacity: 1; }
    }
  `;

  const body = `
    <defs>
      <clipPath id="name-squares-clip">
        ${nameHighlightRects.join('\n        ')}
      </clipPath>
      <linearGradient id="sheen-grad" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0"/>
        <stop offset="50%" stop-color="#FFFFFF" stop-opacity="0.72"/>
        <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
      </linearGradient>
    </defs>

    <!-- Portrait frame -->
    <rect x="34" y="30" width="358" height="360" rx="12" fill="${theme.card}" stroke="${theme.border}" stroke-width="1"/>
    ${avatarRects}

    <!-- Pixel name contribution grid -->
    ${nameRects.join('\n    ')}
    <g clip-path="url(#name-squares-clip)">
      <rect class="sheen-bar" x="${gridStartX - 220}" y="${gridStartY - 20}" width="140" height="${gridRows * cellStep + 40}" fill="url(#sheen-grad)" transform="skewX(-18)"/>
    </g>

    <!-- Role, location & handle -->
    <g class="meta-fade">
      <line x1="418" y1="306" x2="1232" y2="306" stroke="${theme.border}" stroke-width="1"/>
      <text x="418" y="340" font-size="18.5" font-weight="700" fill="${theme.text}">${escapeXml(role)}</text>
      ${renderIconSvg('pin', { x: 416, y: 358, size: 20, color: theme.squares[3] })}
      <text x="444" y="374" font-size="14.5" font-weight="400" fill="${theme.secondary}">${escapeXml(location)}</text>

      <rect x="1056" y="352" width="176" height="32" rx="8" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
      <rect x="1068" y="364" width="8" height="8" rx="2" fill="${theme.squares[3]}"/>
      <text x="1084" y="373" font-size="13.5" font-weight="700" fill="${theme.text}">${escapeXml(handle)}</text>
    </g>
  `;

  return cardShell({
    width,
    height,
    theme,
    title: `${name} — GitHub Profile Header`,
    css,
    fontCss,
    body,
  });
}

export async function renderAboutCard(config, mode) {
  const theme = config.theme[mode];
  const width = 1280;
  const commits = config.about ?? [];
  const rowGap = 54;
  const startY = 104;
  const height = Math.max(280, startY + commits.length * rowGap + 24);

  const title = 'git log --graph --oneline';
  const branchBadge = 'HEAD -> main';
  const hashes = commits.map((c) => shortHash(c.message));
  const corpus =
    title +
    branchBadge +
    'ABOUT' +
    commits.map((c, i) => `${hashes[i]}${c.message}${c.date}`).join('');
  const fontCss = await embedSubsetFontCss(corpus);

  const lineTop = startY;
  const lineBottom = startY + Math.max(0, commits.length - 1) * rowGap;
  const lineLen = Math.max(1, lineBottom - lineTop);

  const rowsMarkup = commits
    .map((commit, i) => {
      const y = startY + i * rowGap;
      const hash = hashes[i];
      const isHead = i === 0;
      const hashX = 86;
      const msgX = isHead ? 304 : 172;
      const msgMaxChars = isHead ? 64 : 76;
      const msgText =
        commit.message.length > msgMaxChars
          ? `${commit.message.slice(0, msgMaxChars - 1)}…`
          : commit.message;

      return `
        <g class="cm-row-${i}">
          ${
            isHead
              ? `<rect x="46" y="${y - 11}" width="22" height="22" rx="5" fill="${theme.squares[0]}" stroke="${theme.squares[3]}" stroke-width="1.5"/>`
              : ''
          }
          <rect x="50" y="${y - 7}" width="14" height="14" rx="3.5" fill="${isHead ? theme.squares[4] : theme.squares[3]}"/>
          <text x="${hashX}" y="${y + 5}" font-size="14.5" font-weight="700" fill="${theme.squares[3]}">${escapeXml(hash)}</text>
          ${
            isHead
              ? `
            <rect x="164" y="${y - 12}" width="128" height="24" rx="6" fill="${theme.squares[0]}" stroke="${theme.squares[3]}" stroke-width="1"/>
            <text x="174" y="${y + 4}" font-size="12.5" font-weight="700" fill="${theme.squares[4]}">(${escapeXml(branchBadge)})</text>
          `
              : ''
          }
          <text x="${msgX}" y="${y + 5}" font-size="15.5" font-weight="${isHead ? '700' : '400'}" fill="${theme.text}">${escapeXml(msgText)}</text>
          <rect x="1126" y="${y - 11}" width="110" height="22" rx="6" fill="${theme.squares[0]}"/>
          <text x="1181" y="${y + 4}" text-anchor="middle" font-size="12" font-weight="700" fill="${theme.secondary}">${escapeXml(commit.date)}</text>
        </g>
      `;
    })
    .join('\n    ');

  const rowCss = commits
    .map((_, i) => {
      const tStart = 6 + i * 4.5;
      const tEnd = tStart + 5;
      return `
        .cm-row-${i} {
          animation: cm-kf-${i} 12s cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }
        @keyframes cm-kf-${i} {
          0% { opacity: 1; transform: translateX(0); }
          3% { opacity: 0; transform: translateX(-12px); }
          ${tStart.toFixed(2)}% { opacity: 0; transform: translateX(-12px); }
          ${tEnd.toFixed(2)}% { opacity: 1; transform: translateX(0); }
          100% { opacity: 1; transform: translateX(0); }
        }
      `;
    })
    .join('\n');

  const css = `
    .branch-line {
      stroke-dasharray: ${lineLen};
      stroke-dashoffset: 0;
      animation: branch-draw 12s ease-out infinite;
    }
    @keyframes branch-draw {
      0% { stroke-dashoffset: 0; }
      3% { stroke-dashoffset: ${lineLen}; }
      7% { stroke-dashoffset: ${lineLen}; }
      24% { stroke-dashoffset: 0; }
      100% { stroke-dashoffset: 0; }
    }
    ${rowCss}
  `;

  const body = `
    <!-- Top bar -->
    <rect x="44" y="26" width="10" height="10" rx="2.5" fill="${theme.squares[4]}"/>
    <rect x="60" y="26" width="10" height="10" rx="2.5" fill="${theme.squares[2]}"/>
    <rect x="76" y="26" width="10" height="10" rx="2.5" fill="${theme.squares[1]}"/>
    <text x="102" y="36" font-size="14" font-weight="700" fill="${theme.secondary}">${escapeXml(title)}</text>
    <text x="1236" y="36" text-anchor="end" font-size="12.5" font-weight="700" fill="${theme.secondary}">ABOUT</text>
    <line x1="44" y1="54" x2="1236" y2="54" stroke="${theme.border}" stroke-width="1"/>

    <!-- Branch trunk -->
    <line x1="57" y1="${lineTop}" x2="57" y2="${lineBottom}" stroke="${theme.squares[1]}" stroke-width="3" stroke-linecap="round"/>
    <line class="branch-line" x1="57" y1="${lineTop}" x2="57" y2="${lineBottom}" stroke="${theme.squares[3]}" stroke-width="3" stroke-linecap="round"/>

    ${rowsMarkup}
  `;

  return cardShell({
    width,
    height,
    theme,
    title: 'About — Git Commit Log',
    css,
    fontCss,
    body,
  });
}

export async function renderStackCard(config, mode) {
  const theme = config.theme[mode];
  const width = 1280;
  const tools = (config.stack ?? []).slice(0, 16);
  const cols = 8;
  const rows = Math.max(1, Math.ceil(tools.length / cols));
  const tileW = 136;
  const tileH = 104;
  const gapX = 14;
  const gapY = 14;
  const startX = 47;
  const startY = 74;
  const height = startY + rows * tileH + (rows - 1) * gapY + 34;

  const title = 'TECH STACK';
  const subtitle = `${tools.length} tools`;
  const corpus = title + subtitle + tools.map((t) => t.name).join('');
  const fontCss = await embedSubsetFontCss(corpus);

  const tileMarkup = tools
    .map((tool, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = startX + col * (tileW + gapX);
      const y = startY + row * (tileH + gapY);
      const iconColor = mode === 'dark' ? theme.squares[4] : theme.squares[3];
      const label = tool.name.length > 14 ? `${tool.name.slice(0, 13)}…` : tool.name;

      return `
        <g class="st-tile-${i}">
          <rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="12" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
          <rect x="${x + tileW - 14}" y="${y + 8}" width="6" height="6" rx="1.5" fill="${theme.squares[2]}"/>
          ${renderIconSvg(tool.slug, { x: x + (tileW - 34) / 2, y: y + 20, size: 34, color: iconColor })}
          <text x="${x + tileW / 2}" y="${y + 82}" text-anchor="middle" font-size="12.5" font-weight="700" fill="${theme.text}">${escapeXml(label)}</text>
        </g>
      `;
    })
    .join('\n    ');

  const css = tools
    .map((_, i) => {
      const tStart = 5 + i * 1.3;
      const tEnd = tStart + 3.6;
      return `
        .st-tile-${i} {
          transform-box: fill-box;
          transform-origin: center;
          animation: st-flip-${i} 12s cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }
        @keyframes st-flip-${i} {
          0% { opacity: 1; transform: scaleX(1); }
          3% { opacity: 0; transform: scaleX(0.05); }
          ${tStart.toFixed(2)}% { opacity: 0; transform: scaleX(0.05); }
          ${tEnd.toFixed(2)}% { opacity: 1; transform: scaleX(1); }
          100% { opacity: 1; transform: scaleX(1); }
        }
      `;
    })
    .join('\n');

  const body = `
    <rect x="47" y="28" width="12" height="12" rx="3" fill="${theme.squares[3]}"/>
    <text x="69" y="39" font-size="14" font-weight="700" fill="${theme.secondary}">${title}</text>
    <text x="1233" y="39" text-anchor="end" font-size="12.5" font-weight="700" fill="${theme.secondary}">${escapeXml(subtitle)}</text>
    <line x1="47" y1="54" x2="1233" y2="54" stroke="${theme.border}" stroke-width="1"/>
    ${tileMarkup}
  `;

  return cardShell({
    width,
    height,
    theme,
    title: 'Tech Stack',
    css,
    fontCss,
    body,
  });
}

export async function renderStatsCard(config, data, mode) {
  const theme = config.theme[mode];
  const width = 630;
  const height = 360;
  const stats = data.stats;
  const items = [
    { label: 'Commits', value: stats.commits },
    { label: 'PRs', value: stats.prs },
    { label: 'Issues', value: stats.issues },
    { label: 'Stars', value: stats.stars },
    { label: 'Repos', value: stats.repos },
  ];

  const title = 'GITHUB STATS';
  const sub = 'log scale';
  const corpus =
    title +
    sub +
    (data.isSample ? 'Sample data' : '') +
    items.map((it) => `${it.label}${formatCompactNumber(it.value)}`).join('');
  const fontCss = await embedSubsetFontCss(corpus);

  const maxBlocks = 10;
  const maxVal = Math.max(50, ...items.map((i) => i.value));
  const denom = Math.log10(maxVal + 1);

  const colWidth = 96;
  const colGap = 16;
  const startX = 43;
  const baseY = 300;
  const blockW = 54;
  const blockH = 16;
  const blockGap = 4;

  const towers = [];
  const cssRules = [];

  items.forEach((item, colIdx) => {
    const cx = startX + colIdx * (colWidth + colGap) + colWidth / 2;
    const bx = cx - blockW / 2;
    const count =
      item.value <= 0
        ? 1
        : Math.max(1, Math.min(maxBlocks, Math.round((Math.log10(item.value + 1) / denom) * maxBlocks)));

    for (let b = 0; b < count; b++) {
      const by = baseY - (b + 1) * (blockH + blockGap);
      const shadeIdx = item.value <= 0 ? 0 : Math.min(4, 1 + Math.floor((b / Math.max(1, maxBlocks - 1)) * 3.99));
      const color = theme.squares[shadeIdx];
      const cls = `blk-${colIdx}-${b}`;
      const t0 = 5 + colIdx * 2.1 + b * 1.1;
      const t1 = t0 + 3.5;

      towers.push(`<rect class="${cls}" x="${bx}" y="${by}" width="${blockW}" height="${blockH}" rx="4" fill="${color}"/>`);
      cssRules.push(`
        .${cls} {
          animation: ${cls}-kf 12s cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }
        @keyframes ${cls}-kf {
          0% { opacity: 1; transform: translateY(0); }
          3% { opacity: 0; transform: translateY(-20px); }
          ${t0.toFixed(2)}% { opacity: 0; transform: translateY(-20px); }
          ${t1.toFixed(2)}% { opacity: 1; transform: translateY(0); }
          100% { opacity: 1; transform: translateY(0); }
        }
      `);
    }

    const numY = baseY - count * (blockH + blockGap) - 10;
    const tNum0 = 6 + colIdx * 2.1 + count * 1.1;
    const tNum1 = tNum0 + 3.5;
    const formatted = formatCompactNumber(item.value);

    towers.push(
      `<text class="num-${colIdx}" x="${cx}" y="${numY}" text-anchor="middle" font-size="16" font-weight="700" fill="${theme.text}">${escapeXml(formatted)}</text>`
    );
    towers.push(
      `<text x="${cx}" y="${baseY + 24}" text-anchor="middle" font-size="13" font-weight="700" fill="${theme.secondary}">${escapeXml(item.label)}</text>`
    );

    cssRules.push(`
      .num-${colIdx} {
        animation: num-kf-${colIdx} 12s ease-out infinite;
      }
      @keyframes num-kf-${colIdx} {
        0% { opacity: 1; transform: translateY(0); }
        3% { opacity: 0; transform: translateY(-8px); }
        ${tNum0.toFixed(2)}% { opacity: 0; transform: translateY(-8px); }
        ${tNum1.toFixed(2)}% { opacity: 1; transform: translateY(0); }
        100% { opacity: 1; transform: translateY(0); }
      }
    `);
  });

  const body = `
    <rect x="36" y="28" width="12" height="12" rx="3" fill="${theme.squares[3]}"/>
    <text x="58" y="39" font-size="14" font-weight="700" fill="${theme.secondary}">${title}</text>
    ${data.isSample ? sampleBadge(theme, 498, 22) : `<text x="594" y="39" text-anchor="end" font-size="12" font-weight="700" fill="${theme.secondary}">${sub}</text>`}
    <line x1="36" y1="56" x2="594" y2="56" stroke="${theme.border}" stroke-width="1"/>
    <line x1="36" y1="${baseY + 2}" x2="594" y2="${baseY + 2}" stroke="${theme.border}" stroke-width="1"/>
    ${towers.join('\n    ')}
  `;

  return cardShell({
    width,
    height,
    theme,
    title: 'GitHub Stats',
    css: cssRules.join('\n'),
    fontCss,
    body,
  });
}

function allocatePercentages(languages) {
  const raw = languages ?? [];
  const totalSize = raw.reduce((acc, l) => acc + (l.size || 0), 0);
  if (totalSize <= 0) {
    return [{ name: 'Code', pct: 100 }];
  }

  const sorted = [...raw].sort((a, b) => b.size - a.size);
  const top = sorted.slice(0, 4);
  const restSize = sorted.slice(4).reduce((acc, l) => acc + (l.size || 0), 0);
  if (restSize > 0) {
    top.push({ name: 'Other', size: restSize });
  }

  const exact = top.map((l) => ({
    name: l.name,
    raw: (l.size / totalSize) * 100,
    pct: Math.floor((l.size / totalSize) * 100),
  }));

  let remainder = 100 - exact.reduce((acc, e) => acc + e.pct, 0);
  const byFrac = [...exact].sort((a, b) => b.raw - b.pct - (a.raw - a.pct));
  let idx = 0;
  while (remainder > 0 && byFrac.length > 0) {
    byFrac[idx % byFrac.length].pct += 1;
    remainder -= 1;
    idx += 1;
  }

  return exact.filter((e) => e.pct > 0);
}

export async function renderLanguagesCard(config, data, mode) {
  const theme = config.theme[mode];
  const width = 630;
  const height = 360;
  const langs = allocatePercentages(data.languages);

  const palette =
    mode === 'dark'
      ? [theme.squares[4], theme.squares[3], theme.squares[2], theme.squares[1], theme.secondary]
      : [theme.squares[4], theme.squares[3], theme.squares[2], theme.squares[1], theme.secondary];

  const title = 'TOP LANGUAGES';
  const corpus =
    title +
    '10x10 grid (1% / square)' +
    (data.isSample ? 'Sample data' : '') +
    langs.map((l) => `${l.name}${l.pct}%`).join('');
  const fontCss = await embedSubsetFontCss(corpus);

  // Build 100 square assignments
  const cells = [];
  langs.forEach((lang, langIdx) => {
    const color = palette[langIdx % palette.length];
    for (let k = 0; k < lang.pct; k++) {
      cells.push({ color, langIdx });
    }
  });
  while (cells.length < 100) {
    cells.push({ color: theme.squares[0], langIdx: 0 });
  }

  const gridX = 40;
  const gridY = 84;
  const cell = 23.5;
  const sq = 19.5;
  const waveBuckets = 25;

  const squaresMarkup = cells
    .slice(0, 100)
    .map((item, i) => {
      const r = Math.floor(i / 10);
      const c = i % 10;
      const x = (gridX + c * cell).toFixed(1);
      const y = (gridY + r * cell).toFixed(1);
      const bucket = Math.min(waveBuckets - 1, Math.floor((i / 100) * waveBuckets));
      return `<rect class="lg-${bucket}" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="4" fill="${item.color}"/>`;
    })
    .join('\n    ');

  const legendMarkup = langs
    .map((lang, i) => {
      const y = 104 + i * 44;
      const color = palette[i % palette.length];
      const name = lang.name.length > 13 ? `${lang.name.slice(0, 12)}…` : lang.name;
      return `
        <g>
          <rect x="314" y="${y - 14}" width="276" height="34" rx="8" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
          <rect x="326" y="${y - 4}" width="14" height="14" rx="3.5" fill="${color}"/>
          <text x="350" y="${y + 8}" font-size="13.5" font-weight="700" fill="${theme.text}">${escapeXml(name)}</text>
          <text x="576" y="${y + 8}" text-anchor="end" font-size="13.5" font-weight="700" fill="${theme.secondary}">${lang.pct}%</text>
        </g>
      `;
    })
    .join('\n    ');

  const body = `
    <rect x="36" y="28" width="12" height="12" rx="3" fill="${theme.squares[3]}"/>
    <text x="58" y="39" font-size="14" font-weight="700" fill="${theme.secondary}">${title}</text>
    ${data.isSample ? sampleBadge(theme, 498, 22) : `<text x="594" y="39" text-anchor="end" font-size="12" font-weight="700" fill="${theme.secondary}">1% / square</text>`}
    <line x1="36" y1="56" x2="594" y2="56" stroke="${theme.border}" stroke-width="1"/>
    ${squaresMarkup}
    ${legendMarkup}
  `;

  return cardShell({
    width,
    height,
    theme,
    title: 'Top Languages',
    css: makePopWaveCss('lg', waveBuckets, 12, 5, 20),
    fontCss,
    body,
  });
}

function levelToShade(level, count, squares) {
  if (!count || level === 'NONE') return squares[0];
  switch (level) {
    case 'FIRST_QUARTILE':
      return squares[1];
    case 'SECOND_QUARTILE':
      return squares[2];
    case 'THIRD_QUARTILE':
      return squares[3];
    case 'FOURTH_QUARTILE':
      return squares[4];
    default:
      return count > 5 ? squares[4] : count > 2 ? squares[3] : squares[2];
  }
}

export async function renderStreakCard(config, data, mode) {
  const theme = config.theme[mode];
  const width = 1280;
  const height = 320;

  const calendar = data.contributionCalendar;
  const weeks = (calendar?.weeks ?? []).slice(-53);
  const { days, longest, current } = computeStreaks(weeks);
  const firstDate = days[0]?.date ?? '';
  const lastDate = days[days.length - 1]?.date ?? '';

  const totalStr = formatCompactNumber(calendar?.totalContributions ?? 0);
  const totalRange = firstDate && lastDate ? `${formatShortDate(firstDate)} – ${formatShortDate(lastDate)}` : 'Past 12 months';
  const curDaysStr = `${current.length} ${current.length === 1 ? 'day' : 'days'}`;
  const curRange =
    current.length > 0 ? `${formatShortDate(current.start)} – ${formatShortDate(current.end)}` : 'No active streak';
  const longDaysStr = `${longest.length} ${longest.length === 1 ? 'day' : 'days'}`;
  const longRange =
    longest.length > 0 ? `${formatShortDate(longest.start)} – ${formatShortDate(longest.end)}` : '—';

  const title = 'CONTRIBUTION STREAK';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const corpus =
    title +
    (data.isSample ? 'Sample data' : '') +
    'LessMoreTotal ContributionsCurrent StreakLongest Streak' +
    months.join('') +
    totalStr +
    totalRange +
    curDaysStr +
    curRange +
    longDaysStr +
    longRange;
  const fontCss = await embedSubsetFontCss(corpus);

  const graphX = 42;
  const graphY = 104;
  const cell = 15;
  const sq = 12;

  // Month labels
  const monthLabels = [];
  let lastMonth = -1;
  weeks.forEach((w, wIdx) => {
    const firstDay = w.contributionDays?.[0]?.date;
    if (!firstDay) return;
    const m = new Date(`${firstDay}T00:00:00Z`).getUTCMonth();
    if (m !== lastMonth && wIdx < weeks.length - 2) {
      lastMonth = m;
      monthLabels.push(
        `<text x="${graphX + wIdx * cell}" y="${graphY - 12}" font-size="11.5" font-weight="700" fill="${theme.secondary}">${months[m]}</text>`
      );
    }
  });

  // Graph squares + longest streak sequential lighting
  const graphBuckets = 24;
  const streakDates = [];
  weeks.forEach((w) => {
    (w.contributionDays ?? []).forEach((d) => {
      if (longest.start && longest.end && d.date >= longest.start && d.date <= longest.end) {
        streakDates.push(d.date);
      }
    });
  });
  const streakIndexMap = new Map(streakDates.map((d, i) => [d, i]));
  const streakCss = [];

  const graphRects = [];
  weeks.forEach((w, wIdx) => {
    (w.contributionDays ?? []).forEach((d) => {
      const x = graphX + wIdx * cell;
      const y = graphY + (d.weekday ?? 0) * cell;
      const baseColor = levelToShade(d.contributionLevel, d.contributionCount, theme.squares);
      const streakIdx = streakIndexMap.get(d.date);

      if (streakIdx !== undefined) {
        const peakColor = mode === 'dark' ? '#FF7578' : '#9A0B10';
        const ringColor = theme.text;
        const step = 19 + (streakIdx / Math.max(1, streakDates.length - 1)) * 13;
        const tPeak = (step + 1.5).toFixed(2);
        const tSettle = (step + 3.0).toFixed(2);
        const cls = `sk-d-${streakIdx}`;
        graphRects.push(
          `<rect class="${cls}" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="2.5" fill="${peakColor}" stroke="${ringColor}" stroke-width="0.9"/>`
        );
        streakCss.push(`
          .${cls} {
            transform-box: fill-box;
            transform-origin: center;
            animation: ${cls}-kf 12s ease-out infinite;
          }
          @keyframes ${cls}-kf {
            0% { opacity: 1; transform: scale(1); fill: ${peakColor}; stroke-opacity: 0.9; }
            3% { opacity: 0; transform: scale(0.4); stroke-opacity: 0; }
            8% { opacity: 1; transform: scale(1); fill: ${baseColor}; stroke-opacity: 0; }
            ${step.toFixed(2)}% { opacity: 1; transform: scale(1); fill: ${baseColor}; stroke-opacity: 0; }
            ${tPeak}% { opacity: 1; transform: scale(1.28); fill: ${peakColor}; stroke-opacity: 1; }
            ${tSettle}% { opacity: 1; transform: scale(1); fill: ${peakColor}; stroke-opacity: 0.9; }
            100% { opacity: 1; transform: scale(1); fill: ${peakColor}; stroke-opacity: 0.9; }
          }
        `);
      } else {
        const bucket = Math.min(graphBuckets - 1, Math.floor((wIdx / Math.max(1, weeks.length - 1)) * graphBuckets));
        graphRects.push(
          `<rect class="gr-${bucket}" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="2.5" fill="${baseColor}"/>`
        );
      }
    });
  });

  // Legend below graph
  const legendSquares = theme.squares
    .map((c, idx) => `<rect x="${708 + idx * 16}" y="232" width="12" height="12" rx="2.5" fill="${c}"/>`)
    .join('');

  const panelX = 876;
  const panelW = 362;
  const statPanels = [
    { label: 'Total Contributions', val: totalStr, sub: totalRange, y: 74, highlight: false },
    { label: 'Current Streak', val: curDaysStr, sub: curRange, y: 152, highlight: false },
    { label: 'Longest Streak', val: longDaysStr, sub: longRange, y: 230, highlight: true },
  ]
    .map(
      (p) => `
      <rect x="${panelX}" y="${p.y}" width="${panelW}" height="64" rx="10" fill="${theme.squares[0]}" stroke="${p.highlight ? theme.squares[3] : theme.border}" stroke-width="${p.highlight ? '1.5' : '1'}"/>
      <rect x="${panelX + 14}" y="${p.y + 16}" width="10" height="10" rx="2.5" fill="${p.highlight ? theme.squares[4] : theme.squares[2]}"/>
      <text x="${panelX + 32}" y="${p.y + 25}" font-size="12" font-weight="700" fill="${theme.secondary}">${p.label}</text>
      <text x="${panelX + 32}" y="${p.y + 49}" font-size="11.5" font-weight="400" fill="${theme.secondary}">${escapeXml(p.sub)}</text>
      <text x="${panelX + panelW - 16}" y="${p.y + 42}" text-anchor="end" font-size="20" font-weight="700" fill="${p.highlight ? theme.squares[4] : theme.text}">${escapeXml(p.val)}</text>
    `
    )
    .join('\n    ');

  const css = `
    ${makePopWaveCss('gr', graphBuckets, 12, 5, 13)}
    ${streakCss.join('\n')}
  `;

  const body = `
    <rect x="42" y="28" width="12" height="12" rx="3" fill="${theme.squares[3]}"/>
    <text x="64" y="39" font-size="14" font-weight="700" fill="${theme.secondary}">${title}</text>
    ${data.isSample ? sampleBadge(theme, 1142, 22) : ''}
    <line x1="42" y1="54" x2="1238" y2="54" stroke="${theme.border}" stroke-width="1"/>

    ${monthLabels.join('\n    ')}
    ${graphRects.join('\n    ')}

    <text x="670" y="242" font-size="11" font-weight="400" fill="${theme.secondary}">Less</text>
    ${legendSquares}
    <text x="794" y="242" font-size="11" font-weight="400" fill="${theme.secondary}">More</text>

    ${statPanels}
  `;

  return cardShell({
    width,
    height,
    theme,
    title: 'Contribution Streak',
    css,
    fontCss,
    body,
  });
}

export async function renderProjectsHeadingCard(config, mode) {
  const theme = config.theme[mode];
  const width = 1280;
  const height = 74;
  const title = 'FEATURED PROJECTS';
  const countLabel = `${(config.projects ?? []).length} selected repositories`;
  const corpus = title + countLabel;
  const fontCss = await embedSubsetFontCss(corpus);

  const sqBar = Array.from({ length: 8 }, (_, i) => {
    const shade = theme.squares[Math.min(4, Math.floor((i / 7) * 4) + 1)] ?? theme.squares[3];
    return `<rect class="ph-${i}" x="${44 + i * 16}" y="31" width="12" height="12" rx="3" fill="${shade}"/>`;
  }).join('');

  const body = `
    ${sqBar}
    <text x="186" y="42" font-size="16" font-weight="700" fill="${theme.text}">${title}</text>
    <text x="1236" y="42" text-anchor="end" font-size="13" font-weight="700" fill="${theme.secondary}">${escapeXml(countLabel)}</text>
  `;

  return cardShell({
    width,
    height,
    theme,
    title: 'Featured Projects',
    css: makePopWaveCss('ph', 8, 12, 5, 16),
    fontCss,
    body,
  });
}

export async function renderProjectCard(config, project, index, mode) {
  const theme = config.theme[mode];
  const width = 630;
  const height = 220;
  const descLines = wrapText(project.description, 56, 3);
  const tags = (project.tags ?? []).slice(0, 3);
  const corpus =
    project.name +
    descLines.join('') +
    (project.language ?? '') +
    tags.join('') +
    '↗';
  const fontCss = await embedSubsetFontCss(corpus);

  // Decorative 4x2 square indicator in top-right
  const cornerSquares = Array.from({ length: 6 }, (_, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const fill = (i + index) % 2 === 0 ? theme.squares[3] : theme.squares[1];
    return `<rect class="pr-sq-${i}" x="${526 + col * 14}" y="${28 + row * 14}" width="10" height="10" rx="2.5" fill="${fill}"/>`;
  }).join('');

  // Tag pills
  let tagCursorX = 594;
  const tagNodes = [];
  for (let i = tags.length - 1; i >= 0; i--) {
    const t = tags[i];
    const pillW = Math.max(54, t.length * 8 + 20);
    tagCursorX -= pillW;
    tagNodes.unshift(`
      <rect x="${tagCursorX}" y="168" width="${pillW}" height="24" rx="6" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
      <text x="${tagCursorX + pillW / 2}" y="184" text-anchor="middle" font-size="11.5" font-weight="700" fill="${theme.secondary}">${escapeXml(t)}</text>
    `);
    tagCursorX -= 8;
  }

  const descMarkup = descLines
    .map(
      (line, i) =>
        `<text x="36" y="${96 + i * 22}" font-size="14" font-weight="400" fill="${theme.secondary}">${escapeXml(line)}</text>`
    )
    .join('\n    ');

  const delayOffset = index * 2.2;
  const css = `
    ${makePopWaveCss('pr-sq', 6, 12, 5 + delayOffset, 12)}
    .pr-body {
      animation: pr-body-kf 12s ease-out infinite;
    }
    @keyframes pr-body-kf {
      0% { opacity: 1; }
      3% { opacity: 0.2; }
      ${(7 + delayOffset).toFixed(2)}% { opacity: 0.2; }
      ${(16 + delayOffset).toFixed(2)}% { opacity: 1; }
      100% { opacity: 1; }
    }
  `;

  const langDotColor = project.languageColor || theme.squares[3];
  const body = `
    ${cornerSquares}
    <g class="pr-body">
      <rect x="34" y="26" width="32" height="32" rx="8" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
      ${renderIconSvg('repo', { x: 40, y: 32, size: 20, color: theme.squares[3] })}
      <text x="78" y="48" font-size="18.5" font-weight="700" fill="${theme.text}">${escapeXml(project.name)}</text>
      <text x="588" y="48" text-anchor="end" font-size="16" font-weight="700" fill="${theme.squares[3]}">↗</text>
      <line x1="34" y1="68" x2="594" y2="68" stroke="${theme.border}" stroke-width="1"/>
      ${descMarkup}
      <rect x="36" y="174" width="12" height="12" rx="3" fill="${langDotColor}"/>
      <text x="56" y="185" font-size="13" font-weight="700" fill="${theme.text}">${escapeXml(project.language || 'Code')}</text>
      ${tagNodes.join('')}
    </g>
  `;

  return cardShell({
    width,
    height,
    theme,
    title: `Project: ${project.name}`,
    css,
    fontCss,
    body,
  });
}

export async function renderLinkCard(config, link, index, mode) {
  const theme = config.theme[mode];
  const width = 300;
  const height = 96;
  const handle = link.handle.length > 21 ? `${link.handle.slice(0, 20)}…` : link.handle;
  const corpus = link.label + handle;
  const fontCss = await embedSubsetFontCss(corpus);

  const iconColor = mode === 'dark' ? theme.squares[4] : theme.squares[3];
  const cornerDots = [0, 1, 2, 3]
    .map((d) => {
      const x = 258 + (d % 2) * 12;
      const y = 20 + Math.floor(d / 2) * 12;
      return `<rect class="lk-${d}" x="${x}" y="${y}" width="8" height="8" rx="2" fill="${d === 3 ? theme.squares[3] : theme.squares[1]}"/>`;
    })
    .join('');

  const body = `
    <rect x="18" y="20" width="56" height="56" rx="12" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
    ${renderIconSvg(link.icon, { x: 32, y: 34, size: 28, color: iconColor })}
    <text x="88" y="44" font-size="16" font-weight="700" fill="${theme.text}">${escapeXml(link.label)}</text>
    <text x="88" y="66" font-size="12" font-weight="400" fill="${theme.secondary}">${escapeXml(handle)}</text>
    ${cornerDots}
  `;

  return cardShell({
    width,
    height,
    theme,
    title: `${link.label}: ${link.handle}`,
    css: makePopWaveCss('lk', 4, 12, 5 + index * 2.0, 10),
    fontCss,
    body,
  });
}

export async function renderFooterCard(config, mode) {
  const theme = config.theme[mode];
  const width = 1280;
  const height = 104;
  const cmd = '$ git push origin main';
  const done = 'Everything up-to-date';
  const corpus = cmd + done;
  const fontCss = await embedSubsetFontCss(corpus);

  const barCount = 24;
  const barStartX = 370;
  const barStep = 22;
  const barSquares = [];
  const barCss = [];

  for (let i = 0; i < barCount; i++) {
    const x = barStartX + i * barStep;
    const t0 = 6 + (i / (barCount - 1)) * 17;
    const t1 = t0 + 2.2;
    const fill = i > barCount - 5 ? theme.squares[4] : theme.squares[3];
    barSquares.push(
      `<rect x="${x}" y="44" width="16" height="16" rx="3.5" fill="${theme.squares[0]}"/>`
    );
    barSquares.push(
      `<rect class="ft-sq-${i}" x="${x}" y="44" width="16" height="16" rx="3.5" fill="${fill}"/>`
    );
    barCss.push(`
      .ft-sq-${i} {
        transform-box: fill-box;
        transform-origin: center;
        animation: ft-kf-${i} 12s ease-out infinite;
      }
      @keyframes ft-kf-${i} {
        0% { opacity: 1; transform: scale(1); }
        3% { opacity: 0; transform: scale(0.3); }
        ${t0.toFixed(2)}% { opacity: 0; transform: scale(0.3); }
        ${t1.toFixed(2)}% { opacity: 1; transform: scale(1); }
        100% { opacity: 1; transform: scale(1); }
      }
    `);
  }

  const css = `
    ${barCss.join('\n')}
    .ft-done {
      animation: ft-done-kf 12s ease-out infinite;
    }
    @keyframes ft-done-kf {
      0% { opacity: 1; }
      3% { opacity: 0; }
      24% { opacity: 0; }
      28% { opacity: 1; }
      100% { opacity: 1; }
    }
  `;

  const body = `
    <rect x="42" y="44" width="14" height="14" rx="3.5" fill="${theme.squares[3]}"/>
    <text x="68" y="57" font-size="16" font-weight="700" fill="${theme.text}">${escapeXml(cmd)}</text>
    ${barSquares.join('\n    ')}
    <g class="ft-done">
      <rect x="976" y="34" width="262" height="36" rx="8" fill="${theme.squares[0]}" stroke="${theme.squares[3]}" stroke-width="1"/>
      <text x="1107" y="57" text-anchor="middle" font-size="14.5" font-weight="700" fill="${theme.squares[4]}">${escapeXml(done)}</text>
    </g>
  `;

  return cardShell({
    width,
    height,
    theme,
    title: 'Git Push Status',
    css,
    fontCss,
    body,
  });
}
