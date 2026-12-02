// Product image uploads (F41, spec 11 "Uploads").
//   1. The file type is decided by its first bytes ("magic bytes"), never by its name, so a
//      .php file renamed to .jpg is refused (test T40).
//   2. The picture is decoded and re-encoded by sharp to an 800x800 WebP. Whatever else was
//      in the file (scripts, metadata, GPS position) does not survive this.
//   3. It is saved as <product_id>-<random>.webp; the uploaded name is never used.
import { randomBytes } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { config } from '../config.js';
import { AppError } from './appError.js';

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB
const SIZE = 800;
const PRODUCT_DIR = path.join(config.uploadDir, 'products');

const startsWith = (buffer, bytes, offset = 0) =>
  bytes.every((byte, i) => buffer[offset + i] === byte);

// 'jpeg', 'png', 'webp', or null for anything else.
export function detectImageType(buffer) {
  if (!buffer || buffer.length < 12) return null;
  if (startsWith(buffer, [0xff, 0xd8, 0xff])) return 'jpeg';
  if (startsWith(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  // "RIFF" <4 bytes size> "WEBP"
  if (
    startsWith(buffer, [0x52, 0x49, 0x46, 0x46]) &&
    startsWith(buffer, [0x57, 0x45, 0x42, 0x50], 8)
  )
    return 'webp';
  return null;
}

const invalid = (message) => new AppError(422, 'ERR_VALIDATION', message, { field: 'image' });

// Checks and re-encodes the upload, saves it, and returns its public URL.
export async function saveProductImage(productId, buffer) {
  if (!detectImageType(buffer)) throw invalid('The file must be a JPG, PNG or WebP picture');

  let webp;
  try {
    webp = await sharp(buffer, { limitInputPixels: 40_000_000 })
      .rotate() // respect the phone camera's orientation, then drop the metadata
      .resize(SIZE, SIZE, { fit: 'cover' })
      .webp({ quality: 80 })
      .toBuffer();
  } catch {
    throw invalid('This picture is damaged or cannot be read');
  }

  await mkdir(PRODUCT_DIR, { recursive: true });
  const name = `${productId}-${randomBytes(8).toString('hex')}.webp`;
  await writeFile(path.join(PRODUCT_DIR, name), webp);
  return `/uploads/products/${name}`;
}

// Deletes a product's previous upload. Only files named like an upload of THIS product are
// touched (never the seed pictures, never a path that came from somewhere else).
export async function removeOldProductImage(productId, imageUrl) {
  const match = imageUrl?.match(/^\/uploads\/products\/(\d+-[0-9a-f]{16}\.webp)$/);
  if (!match || !match[1].startsWith(`${productId}-`)) return;
  await unlink(path.join(PRODUCT_DIR, match[1])).catch(() => {});
}
