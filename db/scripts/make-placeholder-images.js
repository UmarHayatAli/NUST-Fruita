// Makes simple placeholder pictures for the 25 demo fruits (spec 9.4 wants real photos;
// these stand in until the team adds them, see docs/IMAGE_CREDITS.md).
//   node db/scripts/make-placeholder-images.js
// Writes db/seed/images/<slug>.webp (800x800). The seed copies them into the uploads folder.
// To use a real photo instead, save it over the matching file (800x800 WebP) and re-seed.
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const OUT_DIR = fileURLToPath(new URL('../seed/images/', import.meta.url));

// slug, label, fruit colour, background tint
const FRUITS = [
  ['kinnow', 'Kinnow', '#F28C28', '#FEF1E1'],
  ['malta', 'Malta', '#F39C12', '#FEF3DC'],
  ['lemon', 'Lemon', '#F4D03F', '#FDF9E1'],
  ['grapefruit', 'Grapefruit', '#E8735A', '#FDECE8'],
  ['banana', 'Banana', '#F7DC6F', '#FDF9E1'],
  ['sindhri-mango', 'Sindhri Mango', '#F5B041', '#FEF3DC'],
  ['chaunsa-mango', 'Chaunsa Mango', '#E9A23B', '#FEF3DC'],
  ['pineapple', 'Pineapple', '#D4AC0D', '#FBF6DE'],
  ['papaya', 'Papaya', '#EB984E', '#FDEEE1'],
  ['kiwi', 'Kiwi', '#7DA640', '#EEF5E4'],
  ['kala-kulu-apple', 'Kala Kulu Apple', '#922B3E', '#F8E6EA'],
  ['golden-apple', 'Golden Apple', '#E5C04B', '#FBF6DE'],
  ['pear', 'Pear', '#B5C842', '#F3F7E2'],
  ['peach', 'Peach', '#F5A27A', '#FEEFE7'],
  ['plum', 'Plum', '#6C3483', '#F1E7F5'],
  ['apricot', 'Apricot', '#F0A04B', '#FEF1E1'],
  ['cherry', 'Cherry', '#B71C3C', '#FBE6EA'],
  ['sundar-khani-grapes', 'Sundar Khani Grapes', '#8BAA3C', '#EEF5E4'],
  ['strawberry', 'Strawberry', '#D9304F', '#FCE8EC'],
  ['watermelon', 'Watermelon', '#2E8B57', '#E6F4EC'],
  ['garma-melon', 'Garma Melon', '#E3B04B', '#FBF3DE'],
  ['kandhari-pomegranate', 'Kandhari Pomegranate', '#A93226', '#F9E5E3'],
  ['guava', 'Guava', '#82B74B', '#EEF5E4'],
  ['persimmon', 'Persimmon', '#E67E22', '#FDEEE1'],
  ['aseel-dates', 'Aseel Dates', '#7B4A2A', '#F3EBE4'],
];

const escapeXml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

const svg = (label, fruit, tint) => `
<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800">
  <rect width="800" height="800" fill="${tint}"/>
  <ellipse cx="400" cy="640" rx="190" ry="26" fill="#000" opacity="0.07"/>
  <path d="M400 170 C 420 120, 470 100, 520 110 C 500 160, 450 185, 400 175 Z" fill="#2E7D4F"/>
  <rect x="392" y="150" width="14" height="60" rx="7" fill="#6B4E2E"/>
  <circle cx="400" cy="400" r="220" fill="${fruit}"/>
  <circle cx="320" cy="320" r="60" fill="#fff" opacity="0.28"/>
  <text x="400" y="735" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif"
        font-size="${label.length > 16 ? 46 : 56}" font-weight="700" fill="#1C1917">${escapeXml(label)}</text>
</svg>`;

await mkdir(OUT_DIR, { recursive: true });
for (const [slug, label, fruit, tint] of FRUITS) {
  await sharp(Buffer.from(svg(label, fruit, tint)))
    .webp({ quality: 80 })
    .toFile(`${OUT_DIR}${slug}.webp`);
}
console.log(`Wrote ${FRUITS.length} placeholder images to db/seed/images/`);
