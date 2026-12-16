import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildAvatarGrid } from './lib/avatar.mjs';
import {
  renderAboutCard,
  renderFooterCard,
  renderHeaderCard,
  renderLanguagesCard,
  renderLinkCard,
  renderProjectCard,
  renderProjectsHeadingCard,
  renderStackCard,
  renderStatsCard,
  renderStreakCard,
} from './lib/cards.mjs';
import { buildSampleData, escapeXml } from './lib/utils.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');
const DATA_PATH = path.join(__dirname, 'data/github.json');
const CARDS_DIR = path.join(__dirname, 'cards');
const README_PATH = path.join(ROOT_DIR, 'README.md');

async function loadGithubData(username) {
  try {
    const raw = await fs.readFile(DATA_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return { ...parsed, isSample: false };
  } catch {
    return buildSampleData(username);
  }
}

function pictureTag(name, alt, widthAttr) {
  return `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg"><source media="(prefers-color-scheme: light)" srcset="profile/cards/${name}-light.svg"><img alt="${escapeXml(alt)}" src="profile/cards/${name}-light.svg" width="${widthAttr}"></picture>`;
}

function linkedPictureTag(name, alt, widthAttr, url) {
  return `<a href="${escapeXml(url)}">${pictureTag(name, alt, widthAttr)}</a>`;
}

function buildReadme(config) {
  const projects = (config.projects ?? []).slice(0, 4);
  const links = (config.links ?? []).slice(0, 4);
  const name = config.header?.name || config.username;

  const projectPairs = [];
  for (let i = 0; i < projects.length; i += 2) {
    const pair = projects
      .slice(i, i + 2)
      .map((p, offset) => {
        const idx = i + offset;
        return linkedPictureTag(
          `project-${idx}`,
          `${p.name} project card: ${p.description}`,
          '49%',
          p.url
        );
      })
      .join(' ');
    projectPairs.push(`<p align="center">\n  ${pair}\n</p>`);
  }

  const linkRow = links
    .map((l, idx) =>
      linkedPictureTag(`link-${idx}`, `${l.label} (${l.handle})`, '23%', l.url)
    )
    .join(' ');

  return [
    `<p align="center">`,
    `  ${pictureTag('header', `${name} (${config.username}) animated GitHub profile header`, '100%')}`,
    `</p>`,
    ``,
    `<p align="center">`,
    `  ${pictureTag('about', `Git commit log about ${name}`, '100%')}`,
    `</p>`,
    ``,
    `<p align="center">`,
    `  ${pictureTag('stack', `Tech stack of ${(config.stack ?? []).map((s) => s.name).join(', ')}`, '100%')}`,
    `</p>`,
    ``,
    `<p align="center">`,
    `  ${pictureTag('stats', `GitHub stats for ${config.username}`, '49%')} ${pictureTag('languages', `Top programming languages for ${config.username}`, '49%')}`,
    `</p>`,
    ``,
    `<p align="center">`,
    `  ${pictureTag('streak', `Contribution calendar and streak for ${config.username}`, '100%')}`,
    `</p>`,
    ``,
    `<p align="center">`,
    `  ${pictureTag('projects-heading', 'Featured projects heading', '100%')}`,
    `</p>`,
    ``,
    ...projectPairs,
    ``,
    `<p align="center">`,
    `  ${linkRow}`,
    `</p>`,
    ``,
    `<p align="center">`,
    `  ${pictureTag('footer', 'git push origin main — Everything up-to-date', '100%')}`,
    `</p>`,
    ``,
  ].join('\n');
}

async function main() {
  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  const data = await loadGithubData(config.username);
  const avatarGrid = await buildAvatarGrid(
    ROOT_DIR,
    config.header?.avatar ?? 'profile/avatar.jpg',
    config.header?.avatarCrop
  );

  await fs.mkdir(CARDS_DIR, { recursive: true });

  const jobs = [];
  for (const mode of ['light', 'dark']) {
    jobs.push(
      ['header', renderHeaderCard(config, avatarGrid, mode)],
      ['about', renderAboutCard(config, mode)],
      ['stack', renderStackCard(config, mode)],
      ['stats', renderStatsCard(config, data, mode)],
      ['languages', renderLanguagesCard(config, data, mode)],
      ['streak', renderStreakCard(config, data, mode)],
      ['projects-heading', renderProjectsHeadingCard(config, mode)],
      ['footer', renderFooterCard(config, mode)]
    );

    const projects = (config.projects ?? []).slice(0, 4);
    projects.forEach((proj, idx) => {
      jobs.push([`project-${idx}`, renderProjectCard(config, proj, idx, mode)]);
    });

    const links = (config.links ?? []).slice(0, 4);
    links.forEach((link, idx) => {
      jobs.push([`link-${idx}`, renderLinkCard(config, link, idx, mode)]);
    });

    // Write each mode batch
    for (const [name, svgPromise] of jobs.splice(0, jobs.length)) {
      const svg = await svgPromise;
      const outFile = path.join(CARDS_DIR, `${name}-${mode}.svg`);
      await fs.writeFile(outFile, svg, 'utf8');
    }
  }

  const readme = buildReadme(config);
  await fs.writeFile(README_PATH, readme, 'utf8');

  const files = await fs.readdir(CARDS_DIR);
  console.log(
    `Rendered ${files.length} SVG cards (${data.isSample ? 'sample data' : 'live GitHub data'}) and updated README.md.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
