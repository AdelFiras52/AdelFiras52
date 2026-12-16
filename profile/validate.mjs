import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CARDS_DIR = path.join(__dirname, 'cards');

function checkBalancedXmlTags(svg) {
  const cleaned = svg
    .replace(/<\?xml[\s\S]*?\?>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<style[\s\S]*?<\/style>/g, '<style></style>');

  const stack = [];
  const tagRegex = /<\/?([a-zA-Z_][\w:-]*)(?:\s[^<>]*?)?\s*(\/?)>/g;
  let match;
  while ((match = tagRegex.exec(cleaned)) !== null) {
    const full = match[0];
    const tag = match[1];
    const selfClosing = match[2] === '/';
    const isClosing = full.startsWith('</');

    if (isClosing) {
      const top = stack.pop();
      if (top !== tag) {
        throw new Error(`Mismatched XML tag: expected </${top}>, found </${tag}>`);
      }
    } else if (!selfClosing) {
      stack.push(tag);
    }
  }
  if (stack.length > 0) {
    throw new Error(`Unclosed XML tags: ${stack.join(', ')}`);
  }
}

async function main() {
  const files = (await fs.readdir(CARDS_DIR)).filter((f) => f.endsWith('.svg')).sort();
  if (files.length === 0) {
    throw new Error('No SVG files found in profile/cards');
  }

  for (const file of files) {
    const fullPath = path.join(CARDS_DIR, file);
    const svg = await fs.readFile(fullPath, 'utf8');

    if (!svg.includes('<svg ') || !svg.includes('viewBox=')) {
      throw new Error(`${file}: missing <svg> root or viewBox`);
    }
    if (/<script/i.test(svg)) {
      throw new Error(`${file}: contains forbidden <script>`);
    }
    if (/\son[a-z]+\s*=/i.test(svg)) {
      throw new Error(`${file}: contains inline event handler`);
    }
    if (/https?:\/\//i.test(svg.replace('http://www.w3.org/2000/svg', ''))) {
      throw new Error(`${file}: contains external HTTP URL`);
    }
    if (!svg.includes('data:font/woff2;base64,')) {
      throw new Error(`${file}: missing embedded subset font`);
    }
    if (!svg.includes('prefers-reduced-motion')) {
      throw new Error(`${file}: missing prefers-reduced-motion rule`);
    }

    checkBalancedXmlTags(svg);

    // Rasterize with sharp to verify SVG parser compatibility
    const meta = await sharp(Buffer.from(svg)).png().metadata();
    if (!meta.width || !meta.height) {
      throw new Error(`${file}: sharp failed to render PNG`);
    }
  }

  console.log(`Validated ${files.length} SVG cards: all well-formed and rasterized cleanly.`);
}

main().catch((err) => {
  console.error('Validation failed:', err.message);
  process.exit(1);
});
