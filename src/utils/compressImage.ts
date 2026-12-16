/** Longest side of an uploaded photo: enough for the product page on a sharp phone screen. */
const MAX_SIDE = 1200;
const QUALITY = 0.82;

const toBlob = (canvas: HTMLCanvasElement, type: string) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, QUALITY));

/**
 * Shrinks a photo in the browser before upload: at most 1200 px, WebP (JPEG where the browser
 * cannot write WebP, e.g. Safari). Phone photos keep their rotation; location and other
 * camera data are dropped. Returns the original file when it cannot be decoded or is
 * already smaller than the result.
 */
export async function compressImage(file: File): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return file;
  }
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    let result = await toBlob(canvas, 'image/webp');
    if (result?.type !== 'image/webp') {
      // JPEG has no transparency: put a white background behind the photo.
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      result = await toBlob(canvas, 'image/jpeg');
    }
    return result && result.size < file.size ? result : file;
  } finally {
    bitmap.close();
  }
}
