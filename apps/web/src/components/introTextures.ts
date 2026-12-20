/** Textures for the intro, made once on an offscreen canvas so nothing has to be downloaded. */

function hash(x: number, y: number, seed: number): number {
  let n = x * 374761393 + y * 668265263 + seed * 2147483647;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

/** Smooth value noise that wraps every `period` cells, so the fog has no seams. */
function noise(x: number, y: number, period: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const at = (i: number, j: number) =>
    hash(((i % period) + period) % period, ((j % period) + period) % period, seed);
  const a = at(xi, yi);
  const b = at(xi + 1, yi);
  const c = at(xi, yi + 1);
  const d = at(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

let fogCache: HTMLCanvasElement | null = null;

/** Soft, billowing fog: layered noise turned into a pale grey with uneven density. */
export function fogTexture(): HTMLCanvasElement {
  if (fogCache) return fogCache;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let v = 0;
      let amp = 0.55;
      let freq = 4;
      for (let o = 0; o < 5; o++) {
        v += amp * noise((x / size) * freq, (y / size) * freq, freq, o + 1);
        amp *= 0.5;
        freq *= 2;
      }
      // Fade toward the edges so a stretched layer never shows a hard border.
      const ex = Math.min(x, size - x) / (size * 0.25);
      const ey = Math.min(y, size - y) / (size * 0.25);
      const edge = Math.min(1, ex) * Math.min(1, ey);
      const density = Math.max(0, Math.min(1, (v - 0.32) * 1.9)) * edge;
      const i = (y * size + x) * 4;
      img.data[i] = 178;
      img.data[i + 1] = 188;
      img.data[i + 2] = 198;
      img.data[i + 3] = Math.round(density * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  fogCache = canvas;
  return canvas;
}

let grainCache: HTMLCanvasElement | null = null;

/** A small tile of film grain. */
export function grainTexture(): HTMLCanvasElement {
  if (grainCache) return grainCache;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const g = Math.random() * 255;
    img.data[i * 4] = g;
    img.data[i * 4 + 1] = g;
    img.data[i * 4 + 2] = g;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  grainCache = canvas;
  return canvas;
}
