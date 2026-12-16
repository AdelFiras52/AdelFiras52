import path from 'node:path';
import sharp from 'sharp';

const GRID_SIZE = 40;

const LIGHT_FACE_SHADES = [
  '#420408', // 0: darkest (hair, hoodie, pupils)
  '#78070C', // 1: very dark (shadows, brows)
  '#AD0D13', // 2: dark mid (beard, deep shading)
  '#E1141A', // 3: mid accent (warm shadows)
  '#EE7E74', // 4: mid skin
  '#F6BCB3', // 5: light skin
  '#FCE3DE', // 6: brightest highlights
];

const DARK_FACE_SHADES = [
  '#480A0E', // 0: darkest (hair, hoodie — distinct above #24100F empty bg)
  '#6E0F14', // 1: very dark
  '#9A1218', // 2: dark mid
  '#C9141A', // 3: mid accent
  '#F24B50', // 4: bright mid skin
  '#FF9598', // 5: light skin
  '#FFE2E0', // 6: brightest highlights
];

function floodFillBackground(pixels, width, height) {
  const isBg = new Uint8Array(width * height);
  const visited = new Uint8Array(width * height);
  const queue = [];

  const isBackgroundLike = (idx) => {
    const o = idx * 4;
    const r = pixels[o];
    const g = pixels[o + 1];
    const b = pixels[o + 2];
    const a = pixels[o + 3];
    if (a < 40) return true;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const chroma = max - min;
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return luma > 198 && chroma < 28;
  };

  for (let x = 0; x < width; x++) {
    queue.push(x);
    queue.push((height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y++) {
    queue.push(y * width);
    queue.push(y * width + (width - 1));
  }

  let head = 0;
  while (head < queue.length) {
    const idx = queue[head++];
    if (visited[idx]) continue;
    visited[idx] = 1;
    if (!isBackgroundLike(idx)) continue;
    isBg[idx] = 1;

    const x = idx % width;
    const y = Math.floor(idx / width);
    if (x > 0) queue.push(idx - 1);
    if (x < width - 1) queue.push(idx + 1);
    if (y > 0) queue.push(idx - width);
    if (y < height - 1) queue.push(idx + width);
  }

  return isBg;
}

export async function buildAvatarGrid(rootDir, avatarRelPath, cropCfg = {}) {
  const fullPath = path.resolve(rootDir, avatarRelPath);
  const image = sharp(fullPath);
  const meta = await image.metadata();
  const imgW = meta.width ?? 1000;
  const imgH = meta.height ?? 1000;

  const left = Math.max(0, Math.round((cropCfg.left ?? 0.14) * imgW));
  const top = Math.max(0, Math.round((cropCfg.top ?? 0.06) * imgH));
  const width = Math.min(imgW - left, Math.round((cropCfg.width ?? 0.72) * imgW));
  const height = Math.min(imgH - top, Math.round((cropCfg.height ?? 0.72) * imgH));

  const { data } = await image
    .extract({ left, top, width, height })
    .resize(GRID_SIZE, GRID_SIZE, { fit: 'cover', kernel: sharp.kernel.lanczos3 })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const isBg = floodFillBackground(data, GRID_SIZE, GRID_SIZE);

  // Collect foreground luminances for percentile normalization
  const lumas = new Float32Array(GRID_SIZE * GRID_SIZE);
  const fgValues = [];

  for (let i = 0; i < GRID_SIZE * GRID_SIZE; i++) {
    if (isBg[i]) {
      lumas[i] = -1;
      continue;
    }
    const o = i * 4;
    const luma = 0.2126 * data[o] + 0.7152 * data[o + 1] + 0.0722 * data[o + 2];
    lumas[i] = luma;
    fgValues.push(luma);
  }

  fgValues.sort((a, b) => a - b);
  const minL = fgValues.length ? fgValues[Math.floor(fgValues.length * 0.03)] : 0;
  const maxL = fgValues.length ? fgValues[Math.floor(fgValues.length * 0.97)] : 255;
  const span = Math.max(1, maxL - minL);

  const cells = [];
  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      const idx = y * GRID_SIZE + x;
      if (isBg[idx]) {
        cells.push({ x, y, shadeIndex: -1 });
      } else {
        const norm = Math.max(0, Math.min(1, (lumas[idx] - minL) / span));
        const shadeIndex = Math.min(6, Math.floor(norm * 6.999));
        cells.push({ x, y, shadeIndex });
      }
    }
  }

  return { size: GRID_SIZE, cells };
}

export function getFaceColor(shadeIndex, mode, emptyColor) {
  if (shadeIndex < 0) return emptyColor;
  const ramp = mode === 'dark' ? DARK_FACE_SHADES : LIGHT_FACE_SHADES;
  return ramp[shadeIndex] ?? ramp[3];
}
