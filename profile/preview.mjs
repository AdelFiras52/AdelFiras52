import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');
const PORT = Number(process.env.PORT || 4173);

function buildColumnHtml(config, mode) {
  const projects = (config.projects ?? []).slice(0, 4);
  const links = (config.links ?? []).slice(0, 4);
  const bg = mode === 'dark' ? '#0d1117' : '#ffffff';
  const border = mode === 'dark' ? '#30363d' : '#d0d7de';
  const text = mode === 'dark' ? '#e6edf3' : '#1f2328';
  const sub = mode === 'dark' ? '#8b949e' : '#656d76';

  const img = (name, width, alt) =>
    `<img src="/profile/cards/${name}-${mode}.svg" alt="${alt}" style="width:${width};height:auto;display:inline-block;vertical-align:top;">`;

  const pairRow = (left, right) =>
    `<div style="display:flex;justify-content:space-between;gap:12px;margin-bottom:14px;">${left}${right}</div>`;

  const projectRows = [];
  for (let i = 0; i < projects.length; i += 2) {
    const p1 = projects[i];
    const p2 = projects[i + 1];
    const a1 = `<a href="${p1.url}" target="_blank" rel="noreferrer" style="width:49%;display:block;">${img(`project-${i}`, '100%', p1.name)}</a>`;
    const a2 = p2
      ? `<a href="${p2.url}" target="_blank" rel="noreferrer" style="width:49%;display:block;">${img(`project-${i + 1}`, '100%', p2.name)}</a>`
      : '';
    projectRows.push(pairRow(a1, a2));
  }

  const linkRow = `<div style="display:flex;justify-content:space-between;gap:12px;margin-bottom:14px;">${links
    .map(
      (l, i) =>
        `<a href="${l.url}" target="_blank" rel="noreferrer" style="width:23.5%;display:block;">${img(`link-${i}`, '100%', l.label)}</a>`
    )
    .join('')}</div>`;

  return `
    <section class="readme-panel" data-mode="${mode}" style="background:${bg};border:1px solid ${border};border-radius:12px;padding:24px;width:896px;max-width:100%;box-sizing:border-box;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;padding-bottom:10px;border-bottom:1px solid ${border};color:${sub};font-size:12px;font-family:ui-monospace,monospace;">
        <span><strong style="color:${text}">${config.username}</strong> / README.md</span>
        <span>${mode.toUpperCase()} MODE · 896px GitHub width</span>
      </div>
      <div style="margin-bottom:14px;">${img('header', '100%', 'Header')}</div>
      <div style="margin-bottom:14px;">${img('about', '100%', 'About')}</div>
      <div style="margin-bottom:14px;">${img('stack', '100%', 'Stack')}</div>
      ${pairRow(
        `<div style="width:49%;">${img('stats', '100%', 'Stats')}</div>`,
        `<div style="width:49%;">${img('languages', '100%', 'Languages')}</div>`
      )}
      <div style="margin-bottom:14px;">${img('streak', '100%', 'Streak')}</div>
      <div style="margin-bottom:14px;">${img('projects-heading', '100%', 'Projects heading')}</div>
      ${projectRows.join('\n')}
      ${linkRow}
      <div>${img('footer', '100%', 'Footer')}</div>
    </section>
  `;
}

async function renderHtml() {
  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${config.username} — Profile Cards Preview</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #16181d; color: #f0f3f6; }
    header { position: sticky; top: 0; z-index: 10; display: flex; gap: 10px; align-items: center; justify-content: center; padding: 12px 20px; background: #1f232a; border-bottom: 1px solid #30363d; }
    button { background: #2d333b; color: #f0f3f6; border: 1px solid #444c56; border-radius: 8px; padding: 7px 14px; font-size: 13px; cursor: pointer; font-weight: 600; }
    button.active { background: #E1141A; border-color: #E1141A; color: #fff; }
    main { display: flex; flex-wrap: wrap; gap: 28px; justify-content: center; padding: 28px 20px 60px; }
    .hidden { display: none !important; }
  </style>
</head>
<body>
  <header>
    <span style="font-size:13px;opacity:.8;margin-right:8px;">GitHub Profile Preview (896px README width)</span>
    <button id="btn-both" class="active" onclick="setView('both')">Both</button>
    <button id="btn-dark" onclick="setView('dark')">Dark</button>
    <button id="btn-light" onclick="setView('light')">Light</button>
  </header>
  <main>
    ${buildColumnHtml(config, 'dark')}
    ${buildColumnHtml(config, 'light')}
  </main>
  <script>
    function setView(mode) {
      document.querySelectorAll('header button').forEach(b => b.classList.remove('active'));
      document.getElementById('btn-' + mode).classList.add('active');
      document.querySelectorAll('.readme-panel').forEach(p => {
        p.classList.toggle('hidden', mode !== 'both' && p.dataset.mode !== mode);
      });
    }
  </script>
</body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  try {
    const urlPath = (req.url || '/').split('?')[0];
    if (urlPath === '/' || urlPath === '/index.html') {
      const html = await renderHtml();
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
      return;
    }

    if (urlPath.startsWith('/profile/cards/') && urlPath.endsWith('.svg')) {
      const safeName = path.basename(urlPath);
      const svgPath = path.join(__dirname, 'cards', safeName);
      const svg = await fs.readFile(svgPath);
      res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(svg);
      return;
    }

    res.writeHead(404);
    res.end('Not found');
  } catch (err) {
    res.writeHead(500);
    res.end(String(err));
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Preview server running at http://localhost:${PORT}`);
});
