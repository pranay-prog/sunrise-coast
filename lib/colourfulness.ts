"use client";

/**
 * Photo helpers run in the browser before upload:
 *  - resize to ≤1600 px JPEG (saves storage + data at the beach)
 *  - Hasler–Süsstrunk colourfulness (2003), so every photo becomes a label.
 *    Rough scale: <15 dull, 33 moderate, 59 quite, >82 extremely colourful.
 */
export async function prepareImage(file: File, maxSide = 1600): Promise<{ blob: Blob; colourfulness: number; preview: string }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();

  const colourfulness = measure(ctx.getImageData(0, 0, w, h).data);
  const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("encode failed"))), "image/jpeg", 0.85));
  return { blob, colourfulness, preview: URL.createObjectURL(blob) };
}

export function measure(px: Uint8ClampedArray, step = 4): number {
  let n = 0;
  let sRg = 0, sYb = 0, sRg2 = 0, sYb2 = 0;
  for (let i = 0; i < px.length; i += 4 * step) {
    const r = px[i], g = px[i + 1], b = px[i + 2];
    const rg = r - g;
    const yb = 0.5 * (r + g) - b;
    sRg += rg; sYb += yb; sRg2 += rg * rg; sYb2 += yb * yb;
    n++;
  }
  if (!n) return 0;
  const mRg = sRg / n, mYb = sYb / n;
  const vRg = sRg2 / n - mRg * mRg, vYb = sYb2 / n - mYb * mYb;
  const std = Math.sqrt(Math.max(0, vRg) + Math.max(0, vYb));
  const mean = Math.sqrt(mRg * mRg + mYb * mYb);
  return Number((std + 0.3 * mean).toFixed(1));
}

export function colourfulnessWord(c: number): string {
  if (c < 15) return "dull";
  if (c < 33) return "slightly colourful";
  if (c < 45) return "moderately colourful";
  if (c < 59) return "averagely colourful";
  if (c < 82) return "quite colourful";
  return "extremely colourful";
}
