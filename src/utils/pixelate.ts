// src/utils/pixelate.ts

export type RGB = { r: number; g: number; b: number; a?: number };

export type PaletteColor = {
  id: string;
  name: string;
  hex: string;
  rgb: RGB;
};

export type PixelGrid = {
  w: number;
  h: number;
  cells: string[]; // length = w*h, each is palette hex
  bgHex: string; // background color used to fill
};

export type PixelateMode = "photo" | "pixelart";
export type PhotoStyle = "classic" | "soft" | "bold";
export type PixelArtStyle = "edge" | "white" | "teal";

export type PixelateOptions = {
  mode: PixelateMode;
  photoStyle: PhotoStyle;
  pixelArtStyle: PixelArtStyle;
  preserveIfSmaller: boolean; // if pixelart <= target, don't scale, just center
};

export const DEFAULT_PALETTE: PaletteColor[] = [
  { id: "black", name: "Black", hex: "#000000", rgb: { r: 0, g: 0, b: 0 } },
  { id: "blue", name: "Blue", hex: "#1E4FA8", rgb: { r: 30, g: 79, b: 168 } },
  { id: "brown", name: "Brown", hex: "#6B3F25", rgb: { r: 107, g: 63, b: 37 } },
  { id: "grey", name: "Grey", hex: "#8C8C8C", rgb: { r: 140, g: 140, b: 140 } },
  { id: "lime", name: "Lime", hex: "#8FD400", rgb: { r: 143, g: 212, b: 0 } },
  { id: "pink", name: "Pink", hex: "#FF4FA3", rgb: { r: 255, g: 79, b: 163 } },
  { id: "red", name: "Red", hex: "#E51C23", rgb: { r: 229, g: 28, b: 35 } },
  { id: "teal", name: "Teal", hex: "#00A7A7", rgb: { r: 0, g: 167, b: 167 } },
  { id: "white", name: "White", hex: "#FFFFFF", rgb: { r: 255, g: 255, b: 255 } },
  { id: "yellow", name: "Yellow", hex: "#FFD400", rgb: { r: 255, g: 212, b: 0 } },
];

// ---- Monochrome (text-style) symbols for column headers ----
// VS15 forces "text presentation" on many emoji-capable symbols.
// Not perfect on every platform, but MUCH closer to your black/white reference.
const VS15 = "\uFE0E";

const SYMBOLS: string[] = [
  `\u263A${VS15}`, // ☺︎
  "$",
  "#",
  "@",
  `\u2665${VS15}`, // ♥︎
  `\u2663${VS15}`, // ♣︎
  `\u2666${VS15}`, // ♦︎
  `\u2660${VS15}`, // ♠︎
  `\u25A0${VS15}`, // ■︎
  `\u25CF${VS15}`, // ●︎
  `\u2605${VS15}`, // ★︎
  `\u262F${VS15}`, // ☯︎
  `\u25CE${VS15}`, // ◎︎
  `\u2756${VS15}`, // ❖︎
  `\u26A1${VS15}`, // ⚡︎
  `\u2609${VS15}`, // ☉︎
  `\u2744${VS15}`, // ❄︎
  `\u2602${VS15}`, // ☂︎
  `\u271D${VS15}`, // ✝︎
  `\u231B${VS15}`, // ⌛︎
  `\u2620${VS15}`, // ☠︎
  `\u26E8${VS15}`, // ⛨︎
  `\u260E${VS15}`, // ☎︎
  `\u2639${VS15}`, // ☹︎
  `\u27A1${VS15}`, // ➡︎
  `\u2192${VS15}`, // →︎
  `\u2713${VS15}`, // ✓︎
  `\u2717${VS15}`, // ✗︎
  `\u263C${VS15}`, // ☼︎
  `\u26D4${VS15}`, // ⛔︎
  `\u266A${VS15}`, // ♪︎
  `\u2708${VS15}`, // ✈︎
  `\u2315${VS15}`, // ⌕︎
  `\u2699${VS15}`, // ⚙︎
];

const LETTERS = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i));
const ALL_COL_LABELS = [...LETTERS, ...SYMBOLS];

export function colLabel(i: number): string {
  if (i < 0) return "";
  if (i < ALL_COL_LABELS.length) return ALL_COL_LABELS[i];
  return "•";
}

export function rowLabel(i: number): string {
  return String(i + 1);
}

export async function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.decoding = "async";
  img.loading = "eager";
  return await new Promise((resolve, reject) => {
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (e) => reject(e);
    img.src = url;
  });
}

function clamp(n: number, a: number, b: number) {
  return Math.max(a, Math.min(b, n));
}

function colorDist(a: RGB, b: RGB): number {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return dr * dr + dg * dg + db * db;
}

export function nearestPaletteHex(rgb: RGB, palette = DEFAULT_PALETTE): string {
  let best = palette[0];
  let bestD = Infinity;
  for (const p of palette) {
    const d = colorDist(rgb, p.rgb);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best.hex.toUpperCase();
}

function getPixel(data: Uint8ClampedArray, w: number, x: number, y: number): RGB {
  const i = (y * w + x) * 4;
  return { r: data[i], g: data[i + 1], b: data[i + 2], a: data[i + 3] };
}

function luminance(c: RGB) {
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
}

/**
 * Detect candidate gridline columns/rows by finding positions with lots of dark pixels.
 * Then "regularize" those lines by snapping to a consistent spacing (prevents pixel-art
 * body shapes from being mistaken as gridlines).
 */
function detectGridLinesFromCanvas(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;

  const colScore: number[] = new Array(w).fill(0);
  const rowScore: number[] = new Array(h).fill(0);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = getPixel(d, w, x, y);
      const L = luminance(p);
      if (L < 110 && (p.a ?? 255) > 40) {
        colScore[x] += 1;
        rowScore[y] += 1;
      }
    }
  }

  const colFrac = colScore.map((c) => c / h);
  const rowFrac = rowScore.map((r) => r / w);

  function pickRuns(frac: number[], thresh: number) {
    const lines: number[] = [];
    let inRun = false;
    let runStart = 0;
    for (let i = 0; i < frac.length; i++) {
      const hit = frac[i] > thresh;
      if (hit && !inRun) {
        inRun = true;
        runStart = i;
      }
      if (!hit && inRun) {
        inRun = false;
        const runEnd = i - 1;
        lines.push(Math.round((runStart + runEnd) / 2));
      }
    }
    if (inRun) {
      lines.push(Math.round((runStart + (frac.length - 1)) / 2));
    }
    return lines;
  }

  function regularizeLines(lines: number[]) {
    if (lines.length < 6) return lines.sort((a, b) => a - b);

    const sorted = [...lines].sort((a, b) => a - b);
    const diffs: number[] = [];
    for (let i = 0; i < sorted.length - 1; i++) {
      const d = sorted[i + 1] - sorted[i];
      if (d >= 2 && d <= 120) diffs.push(d);
    }
    if (diffs.length < 4) return sorted;

    // Find most common diff (mode)
    const freq = new Map<number, number>();
    for (const d of diffs) {
      const k = Math.round(d);
      freq.set(k, (freq.get(k) ?? 0) + 1);
    }
    let step = 0;
    let best = -1;
    for (const [k, v] of freq.entries()) {
      if (v > best) {
        best = v;
        step = k;
      }
    }
    if (!step) return sorted;

    const tol = Math.max(1, Math.floor(step * 0.18));

    // choose best base among first few lines that maximizes aligned count
    let bestBase = sorted[0];
    let bestCount = 0;

    const baseCandidates = sorted.slice(0, Math.min(8, sorted.length));
    for (const base of baseCandidates) {
      let count = 0;
      for (const x of sorted) {
        const m = ((x - base) % step + step) % step;
        if (m <= tol || step - m <= tol) count++;
      }
      if (count > bestCount) {
        bestCount = count;
        bestBase = base;
      }
    }

    const filtered = sorted.filter((x) => {
      const m = ((x - bestBase) % step + step) % step;
      return m <= tol || step - m <= tol;
    });

    // ensure edges included if close
    const out = Array.from(new Set(filtered)).sort((a, b) => a - b);
    return out;
  }

  const xLines = regularizeLines(pickRuns(colFrac, 0.55));
  const yLines = regularizeLines(pickRuns(rowFrac, 0.55));

  return { xLines, yLines };
}

function mostCommonHexOnBorder(grid: string[], w: number, h: number): string {
  const freq = new Map<string, number>();

  function bump(hex: string) {
    const k = hex.toUpperCase();
    freq.set(k, (freq.get(k) ?? 0) + 1);
  }

  for (let x = 0; x < w; x++) {
    bump(grid[x]);
    bump(grid[(h - 1) * w + x]);
  }
  for (let y = 0; y < h; y++) {
    bump(grid[y * w]);
    bump(grid[y * w + (w - 1)]);
  }

  let best = "#FFFFFF";
  let bestN = -1;
  for (const [k, n] of freq.entries()) {
    if (n > bestN) {
      bestN = n;
      best = k;
    }
  }
  return best.toUpperCase();
}

function extractPixelArtGrid(img: HTMLImageElement, palette = DEFAULT_PALETTE) {
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;

  const W = img.naturalWidth || img.width;
  const H = img.naturalHeight || img.height;

  const maxSide = 1200;
  let drawW = W;
  let drawH = H;
  if (Math.max(W, H) > maxSide) {
    const s = maxSide / Math.max(W, H);
    drawW = Math.round(W * s);
    drawH = Math.round(H * s);
  }

  c.width = drawW;
  c.height = drawH;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0, drawW, drawH);

  const { xLines, yLines } = detectGridLinesFromCanvas(ctx, drawW, drawH);

  if (xLines.length < 3 || yLines.length < 3) return null;

  const xs = Array.from(new Set(xLines)).sort((a, b) => a - b);
  const ys = Array.from(new Set(yLines)).sort((a, b) => a - b);

  const cellW = xs.length - 1;
  const cellH = ys.length - 1;

  if (cellW < 4 || cellH < 4) return null;

  const imageData = ctx.getImageData(0, 0, drawW, drawH);
  const d = imageData.data;

  const cells: string[] = new Array(cellW * cellH).fill("#FFFFFF");

  for (let gy = 0; gy < cellH; gy++) {
    const y0 = ys[gy];
    const y1 = ys[gy + 1];

    for (let gx = 0; gx < cellW; gx++) {
      const x0 = xs[gx];
      const x1 = xs[gx + 1];

      const sx0 = clamp(x0 + 2, 0, drawW - 1);
      const sx1 = clamp(x1 - 2, 0, drawW - 1);
      const sy0 = clamp(y0 + 2, 0, drawH - 1);
      const sy1 = clamp(y1 - 2, 0, drawH - 1);

      let rSum = 0,
        gSum = 0,
        bSum = 0,
        n = 0;

      const stepX = Math.max(1, Math.floor((sx1 - sx0) / 5));
      const stepY = Math.max(1, Math.floor((sy1 - sy0) / 5));

      for (let y = sy0; y <= sy1; y += stepY) {
        for (let x = sx0; x <= sx1; x += stepX) {
          const p = getPixel(d, drawW, x, y);
          if ((p.a ?? 255) < 20) continue;
          rSum += p.r;
          gSum += p.g;
          bSum += p.b;
          n++;
        }
      }

      const avg: RGB =
        n > 0 ? { r: rSum / n, g: gSum / n, b: bSum / n } : { r: 255, g: 255, b: 255 };
      const hex = nearestPaletteHex(avg, palette);
      cells[gy * cellW + gx] = hex;
    }
  }

  const bgHex = mostCommonHexOnBorder(cells, cellW, cellH);
  return { w: cellW, h: cellH, cells, bgHex };
}

function resizeGridNearest(src: string[], sw: number, sh: number, tw: number, th: number) {
  const out = new Array(tw * th).fill("#FFFFFF");
  const sx = sw / tw;
  const sy = sh / th;

  for (let y = 0; y < th; y++) {
    for (let x = 0; x < tw; x++) {
      const ix = clamp(Math.floor(x * sx), 0, sw - 1);
      const iy = clamp(Math.floor(y * sy), 0, sh - 1);
      out[y * tw + x] = src[iy * sw + ix];
    }
  }
  return out;
}

function embedGridCentered(srcCells: string[], sw: number, sh: number, tw: number, th: number, bgHex: string): string[] {
  const out = new Array(tw * th).fill(bgHex.toUpperCase());
  const ox = Math.floor((tw - sw) / 2);
  const oy = Math.floor((th - sh) / 2);

  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const tx = x + ox;
      const ty = y + oy;
      if (tx < 0 || ty < 0 || tx >= tw || ty >= th) continue;
      out[ty * tw + tx] = srcCells[y * sw + x];
    }
  }
  return out;
}

function pixelatePhotoToGrid(img: HTMLImageElement, tw: number, th: number, palette: PaletteColor[], style: PhotoStyle): PixelGrid {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return { w: tw, h: th, cells: new Array(tw * th).fill("#FFFFFF"), bgHex: "#FFFFFF" };
  }

  canvas.width = tw;
  canvas.height = th;

  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;

  // contain-fit (NO CROPPING)
  const s = Math.min(tw / iw, th / ih);
  const dw = Math.max(1, Math.round(iw * s));
  const dh = Math.max(1, Math.round(ih * s));
  const dx = Math.floor((tw - dw) / 2);
  const dy = Math.floor((th - dh) / 2);

  ctx.clearRect(0, 0, tw, th);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, tw, th);

  if (style === "soft") ctx.filter = "blur(0.8px)";
  if (style === "bold") ctx.filter = "contrast(1.25) saturate(1.25)";
  if (style === "classic") ctx.filter = "none";

  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(img, dx, dy, dw, dh);
  ctx.filter = "none";

  const id = ctx.getImageData(0, 0, tw, th);
  const d = id.data;

  const cells: string[] = new Array(tw * th).fill("#FFFFFF");
  for (let y = 0; y < th; y++) {
    for (let x = 0; x < tw; x++) {
      const p = getPixel(d, tw, x, y);
      const hex = nearestPaletteHex(p, palette);
      cells[y * tw + x] = hex;
    }
  }
  return { w: tw, h: th, cells, bgHex: "#FFFFFF" };
}

export function pixelateToGrid(
  img: HTMLImageElement,
  targetW: number,
  targetH: number,
  palette = DEFAULT_PALETTE,
  opts?: Partial<PixelateOptions>
): PixelGrid {
  const options: PixelateOptions = {
    mode: opts?.mode ?? "photo",
    photoStyle: opts?.photoStyle ?? "classic",
    pixelArtStyle: opts?.pixelArtStyle ?? "edge",
    preserveIfSmaller: opts?.preserveIfSmaller ?? true,
  };

  if (options.mode === "pixelart") {
    const extracted = extractPixelArtGrid(img, palette);

    // fallback if no gridlines detected
    if (!extracted) {
      return pixelatePhotoToGrid(img, targetW, targetH, palette, options.photoStyle);
    }

    const srcW = extracted.w;
    const srcH = extracted.h;
    const srcCells = extracted.cells;

    let bgHex = extracted.bgHex.toUpperCase();
    if (options.pixelArtStyle === "white") bgHex = "#FFFFFF";
    if (options.pixelArtStyle === "teal") bgHex = DEFAULT_PALETTE.find((p) => p.id === "teal")?.hex ?? "#00A7A7";

    if (options.preserveIfSmaller && srcW <= targetW && srcH <= targetH) {
      return {
        w: targetW,
        h: targetH,
        bgHex,
        cells: embedGridCentered(srcCells, srcW, srcH, targetW, targetH, bgHex),
      };
    }

    const s = Math.min(targetW / srcW, targetH / srcH);
    const newW = Math.max(1, Math.round(srcW * s));
    const newH = Math.max(1, Math.round(srcH * s));

    const resized = resizeGridNearest(srcCells, srcW, srcH, newW, newH);
    const embedded = embedGridCentered(resized, newW, newH, targetW, targetH, bgHex);

    return { w: targetW, h: targetH, cells: embedded, bgHex };
  }

  return pixelatePhotoToGrid(img, targetW, targetH, palette, options.photoStyle);
}
