import * as simpleIcons from 'simple-icons';

function slugToExportKey(slug) {
  const clean = String(slug ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  if (!clean) return '';
  return `si${clean[0].toUpperCase()}${clean.slice(1)}`;
}

const LINE_ICONS = {
  linkedin:
    '<rect x="3" y="3" width="18" height="18" rx="3" fill="none" stroke="CURRENT" stroke-width="1.8"/><path d="M8 10.5v6M8 7.5v.2M12 16.5v-4a2 2 0 0 1 4 0v4" fill="none" stroke="CURRENT" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  email:
    '<rect x="3" y="5" width="18" height="14" rx="2.5" fill="none" stroke="CURRENT" stroke-width="1.8"/><path d="m4 7 8 6 8-6" fill="none" stroke="CURRENT" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  portfolio:
    '<rect x="3" y="4" width="18" height="16" rx="2.5" fill="none" stroke="CURRENT" stroke-width="1.8"/><path d="M3 9h18M8.5 13.5l2 2-2 2M13 17.5h3" fill="none" stroke="CURRENT" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  repo:
    '<rect x="5" y="3" width="14" height="18" rx="2" fill="none" stroke="CURRENT" stroke-width="1.8"/><path d="M8.5 8h7M8.5 12h5M8.5 16h7" fill="none" stroke="CURRENT" stroke-width="1.8" stroke-linecap="round"/>',
  pin:
    '<path d="M12 21s-6-5.4-6-10.5a6 6 0 1 1 12 0C18 15.6 12 21 12 21Z" fill="none" stroke="CURRENT" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="10.5" r="2" fill="none" stroke="CURRENT" stroke-width="1.8"/>',
  fallback:
    '<rect x="4" y="4" width="16" height="16" rx="3" fill="none" stroke="CURRENT" stroke-width="1.8"/><path d="M9 9h6v6H9z" fill="none" stroke="CURRENT" stroke-width="1.8"/>',
};

export function renderIconSvg(slugOrKey, { x = 0, y = 0, size = 24, color = '#E1141A' } = {}) {
  const key = String(slugOrKey ?? '').toLowerCase();
  const siKey = slugToExportKey(key);
  const si = siKey ? simpleIcons[siKey] : null;
  const scale = size / 24;

  if (si && si.path) {
    return `<g transform="translate(${x}, ${y}) scale(${scale.toFixed(4)})"><path d="${si.path}" fill="${color}"/></g>`;
  }

  const lineTemplate = LINE_ICONS[key] ?? LINE_ICONS.fallback;
  const markup = lineTemplate.replaceAll('CURRENT', color);
  return `<g transform="translate(${x}, ${y}) scale(${scale.toFixed(4)})">${markup}</g>`;
}
