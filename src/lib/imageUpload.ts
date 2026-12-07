/**
 * Profile photos and company logos (user, 2026-12-07). There's no file storage: an image is shrunk in the browser and
 * kept as a small data URL on the profile or company record. Photos are cropped square; logos keep their shape and any
 * transparency.
 */

const MAX_INPUT = 10 * 1024 * 1024;
// What a stored image may come to (Firestore records are capped at 1 MiB, and the rest of the record needs room)
const MAX_STORED = 300 * 1024;

const load = (file: File) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('That file isn’t an image we can read. Try a PNG, JPG or WebP.'));
    };
    img.src = url;
  });

// The image, shrunk to fit `size` pixels (square-cropped when `square`), as a data URL
export async function imageFromFile(file: File, { size, square }: { size: number; square: boolean }): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Pick an image file (PNG, JPG or WebP).');
  if (file.size > MAX_INPUT) throw new Error('That image is over 10 MB. Pick a smaller one.');
  const img = await load(file);
  const w0 = img.naturalWidth;
  const h0 = img.naturalHeight;
  if (!w0 || !h0) throw new Error('That image is empty.');
  // Square photos: the middle of the image; logos: the whole image, scaled to fit
  const crop = square ? Math.min(w0, h0) : 0;
  const sx = square ? (w0 - crop) / 2 : 0;
  const sy = square ? (h0 - crop) / 2 : 0;
  const sw = square ? crop : w0;
  const sh = square ? crop : h0;
  const scale = Math.min(1, size / Math.max(sw, sh));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(sw * scale));
  canvas.height = Math.max(1, Math.round(sh * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser can’t resize images.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  // WebP keeps transparency and stays small; older browsers fall back to PNG
  for (const quality of [0.9, 0.8, 0.65]) {
    let out = canvas.toDataURL('image/webp', quality);
    if (!out.startsWith('data:image/webp')) out = canvas.toDataURL('image/png');
    if (out.length <= MAX_STORED) return out;
  }
  throw new Error('That image is too detailed to store. Try a simpler or smaller one.');
}

// An uploaded or linked picture, rather than the generated initials
export const isRealImage = (src?: string) => !!src && !src.startsWith('data:image/svg+xml');
