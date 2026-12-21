// Renders public/icons/icon.svg to the PNG sizes iOS/Android need.  node scripts/generate-icons.mjs
import sharp from 'sharp';
import { readFileSync } from 'node:fs';
const svg = readFileSync('public/icons/icon.svg');
const out = [
  ['icon-192.png', 192, 0],
  ['icon-512.png', 512, 0],
  ['apple-touch-icon.png', 180, 0],
  ['icon-maskable-512.png', 512, 60],
];
for (const [name, size, pad] of out) {
  const inner = size - pad * 2;
  const img = await sharp(svg).resize(inner, inner).png().toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: '#f5f0e6' } })
    .composite([{ input: img, left: pad, top: pad }])
    .png()
    .toFile(`public/icons/${name}`);
}
console.log('icons written');
