export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load image"));
    img.src = src;
  });
}

/**
 * Normalize a browser-decoded image (EXIF orientation applied, any browser-supported
 * format) into a PNG data URL capped at maxSide, so Rust only receives PNG bytes.
 */
export function imageElementToPngDataUrl(
  img: HTMLImageElement,
  maxSide = 1024
): string {
  const w0 = img.naturalWidth || img.width;
  const h0 = img.naturalHeight || img.height;
  if (w0 === 0 || h0 === 0) throw new Error("Empty image");
  const scale = Math.min(1, maxSide / Math.max(w0, h0));
  const w = Math.max(1, Math.round(w0 * scale));
  const h = Math.max(1, Math.round(h0 * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not available");
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL("image/png");
}

export async function prepareImageDataUrl(
  src: string,
  maxSide = 1024
): Promise<string> {
  const img = await loadImageElement(src);
  return imageElementToPngDataUrl(img, maxSide);
}
