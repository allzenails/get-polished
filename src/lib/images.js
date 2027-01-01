/**
 * Compress an image file in the browser into two WebP blobs:
 * 1. thumb: 200x200 center-cropped square (~8-15 KB) for fast 500+ item grids
 * 2. full:  max 960px longest side (~60-110 KB) preserving aspect ratio
 * Falls back to JPEG if WebP encoding isn't supported by the browser.
 */
export async function compressPolishPhoto(file, options = {}) {
  const thumbSize = options.thumbSize ?? 200;
  const fullMax = options.fullMax ?? 960;
  const thumbQuality = options.thumbQuality ?? 0.75;
  const fullQuality = options.fullQuality ?? 0.78;

  const img = await loadImage(file);

  const thumb = await renderSquareCrop(img, thumbSize, thumbQuality);
  const full = await renderMaxSide(img, fullMax, fullQuality);

  return { thumb, full };
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function canvasToBlob(canvas, quality) {
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve({ blob, ext: 'webp' });
        } else {
          canvas.toBlob((jpegBlob) => resolve({ blob: jpegBlob, ext: 'jpg' }), 'image/jpeg', quality);
        }
      },
      'image/webp',
      quality
    );
  });
}

async function renderSquareCrop(img, size, quality) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const side = Math.min(img.width, img.height);
  const sx = (img.width - side) / 2;
  const sy = (img.height - side) / 2;

  ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
  return canvasToBlob(canvas, quality);
}

async function renderMaxSide(img, maxSide, quality) {
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);

  return canvasToBlob(canvas, quality);
}
