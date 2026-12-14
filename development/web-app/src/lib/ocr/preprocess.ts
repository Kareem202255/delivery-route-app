export const MAX_SIDE = 2000;

/** Target size: shrink to MAX_SIDE, and enlarge small images (screenshots) up to 2x, which OCR reads better. */
export function fitSize(w: number, h: number, maxSide = MAX_SIDE): { width: number; height: number } {
  const side = Math.max(w, h);
  const scale = side > maxSide ? maxSide / side : side < maxSide / 2 ? Math.min(2, maxSide / side) : 1;
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

/** Shrinks to fit `maxSide`, never enlarges (cloud readers handle small images; upscaling only costs data). */
export function shrinkSize(w: number, h: number, maxSide = MAX_SIDE): { width: number; height: number } {
  const scale = Math.min(1, maxSide / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

export const UPLOAD_QUALITY = 0.85;

/**
 * In-place grayscale + contrast stretch on RGBA pixels. For low-contrast photos (faint pencil, grey paper) the
 * 0.5th–98th luminance percentiles are stretched to 0–255. Already high-contrast images (scans, screenshots)
 * are only converted to gray: stretching them crushes anti-aliased edges and thickens glyphs (5 → 9).
 */
export function grayscaleContrast(px: Uint8ClampedArray): void {
  const hist = new Uint32Array(256);
  for (let i = 0; i < px.length; i += 4) {
    const y = Math.round(0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]);
    px[i] = y;
    hist[y]++;
  }
  const total = px.length / 4;
  const percentile = (q: number) => {
    let acc = 0;
    for (let v = 0; v < 256; v++) {
      acc += hist[v];
      if (acc >= total * q) return v;
    }
    return 255;
  };
  const lo = percentile(0.005);
  const hi = percentile(0.98);
  const range = hi - lo;
  const stretch = range >= 16 && range <= 200;
  for (let i = 0; i < px.length; i += 4) {
    const v = stretch ? ((px[i] - lo) * 255) / range : px[i];
    px[i] = px[i + 1] = px[i + 2] = v;
    px[i + 3] = 255;
  }
}

/** Decodes a photo (respecting EXIF rotation), resizes it and applies grayscale + contrast. */
export async function preprocessImage(source: Blob | HTMLCanvasElement): Promise<HTMLCanvasElement> {
  const bitmap =
    source instanceof Blob ? await createImageBitmap(source, { imageOrientation: 'from-image' }) : source;
  const { width, height } = fitSize(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas is not available');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, width, height);
  if ('close' in bitmap) bitmap.close();
  const img = ctx.getImageData(0, 0, width, height);
  grayscaleContrast(img.data);
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/** For cloud upload: EXIF-rotated, at most MAX_SIDE px, colour kept, JPEG at UPLOAD_QUALITY. */
export async function prepareForUpload(source: Blob | HTMLCanvasElement): Promise<Blob> {
  const bitmap =
    source instanceof Blob ? await createImageBitmap(source, { imageOrientation: 'from-image' }) : source;
  const { width, height } = shrinkSize(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available');
  // JPEG has no alpha: transparent screenshot areas would otherwise turn black.
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, width, height);
  if ('close' in bitmap) bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/jpeg', UPLOAD_QUALITY),
  );
}
