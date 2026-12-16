/**
 * Free, 100% local in-browser Background Remover engine.
 * Designed to stay fast and memory-safe on 4 GB RAM Android 10 Chrome devices
 * without downloading heavy WASM/ONNX models or calling paid external APIs.
 */

export interface RGBColor {
  r: number;
  g: number;
  b: number;
}

export interface BackgroundRemovalOptions {
  /** Tolerance 5..95 controlling perceptual color distance threshold */
  tolerance: number;
  /** Softness 0..40 controlling smooth alpha feathering band around threshold */
  softness: number;
  /** True = flood-fill only from image perimeter (preserves interior matching colors) */
  contiguous: boolean;
  /** Explicit seed colors picked by user; if empty, auto-samples border colors */
  seedColors: RGBColor[];
  /** Optional explicit seed coordinates (pixel x,y) for contiguous flood fill */
  seedPoints?: Array<{ x: number; y: number }>;
}

export interface LoadedRasterSource {
  width: number;
  height: number;
  originalDataUrl: string;
  rgba: Uint8ClampedArray;
  borderColors: RGBColor[];
}

export interface CutoutResult {
  pngDataUrl: string;
  width: number;
  height: number;
  transparentPixelCount: number;
  totalPixelCount: number;
  removedPercentage: number;
  sizeBytes: number;
}

/**
 * Perceptual weighted RGB distance (Redmean formula, 0..765 scale)
 */
function colorDistance(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  const rMean = (r1 + r2) * 0.5;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(
    (2 + rMean / 256) * dr * dr +
      4 * dg * dg +
      (2 + (255 - rMean) / 256) * db * db
  );
}

/**
 * Samples perimeter pixels and clusters them into up to 3 dominant backdrop colors
 * so uniform walls, studio paper, and mild gradients are detected automatically.
 */
export function sampleBorderColors(rgba: Uint8ClampedArray, width: number, height: number): RGBColor[] {
  const samples: RGBColor[] = [];
  const stepX = Math.max(1, Math.floor(width / 32));
  const stepY = Math.max(1, Math.floor(height / 32));

  const pushPx = (x: number, y: number) => {
    const idx = (y * width + x) * 4;
    if (rgba[idx + 3] < 20) return;
    samples.push({ r: rgba[idx], g: rgba[idx + 1], b: rgba[idx + 2] });
  };

  for (let x = 0; x < width; x += stepX) {
    pushPx(x, 0);
    pushPx(x, height - 1);
  }
  for (let y = 0; y < height; y += stepY) {
    pushPx(0, y);
    pushPx(width - 1, y);
  }

  if (samples.length === 0) {
    return [{ r: 255, g: 255, b: 255 }];
  }

  // Greedy clustering of similar border colors
  const clusters: Array<{ r: number; g: number; b: number; count: number }> = [];
  for (const s of samples) {
    let matched = false;
    for (const c of clusters) {
      if (colorDistance(s.r, s.g, s.b, c.r, c.g, c.b) < 55) {
        c.r = Math.round((c.r * c.count + s.r) / (c.count + 1));
        c.g = Math.round((c.g * c.count + s.g) / (c.count + 1));
        c.b = Math.round((c.b * c.count + s.b) / (c.count + 1));
        c.count += 1;
        matched = true;
        break;
      }
    }
    if (!matched) {
      clusters.push({ r: s.r, g: s.g, b: s.b, count: 1 });
    }
  }

  clusters.sort((a, b) => b.count - a.count);
  return clusters.slice(0, 3).map(({ r, g, b }) => ({ r, g, b }));
}

export function loadImageForBackgroundRemoval(
  file: File,
  maxDimension = 1400
): Promise<LoadedRasterSource> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please choose a valid JPG, PNG, or WebP image.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        reject(new Error('Selected image file was empty.'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Unable to decode this image file.'));
      img.onload = () => {
        const natW = img.naturalWidth || 800;
        const natH = img.naturalHeight || 800;
        let w = natW;
        let h = natH;
        if (natW > maxDimension || natH > maxDimension) {
          const scale = maxDimension / Math.max(natW, natH);
          w = Math.max(1, Math.round(natW * scale));
          h = Math.max(1, Math.round(natH * scale));
        }

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          reject(new Error('Canvas 2D context is unavailable in this browser.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const imageData = ctx.getImageData(0, 0, w, h);
        const borderColors = sampleBorderColors(imageData.data, w, h);

        resolve({
          width: w,
          height: h,
          originalDataUrl: canvas.toDataURL('image/png'),
          rgba: new Uint8ClampedArray(imageData.data),
          borderColors,
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Generates transparent PNG cutout using local pixel segmentation + optional manual refine mask.
 * manualMask values: 0 = auto, 1 = force erase (transparent), 2 = force keep (opaque).
 */
export function processLocalBackgroundRemoval(
  source: LoadedRasterSource,
  options: BackgroundRemovalOptions,
  manualMask?: Uint8Array | null
): CutoutResult {
  const { width, height, rgba } = source;
  const totalPixels = width * height;
  const out = new Uint8ClampedArray(rgba);

  const targets =
    options.seedColors.length > 0 ? options.seedColors : source.borderColors;

  // Map tolerance 5..95 -> Redmean distance ~24..260
  const threshold = Math.max(12, Math.min(280, options.tolerance * 2.75));
  const featherBand = Math.max(0, options.softness * 2.2);
  const outerThreshold = threshold + featherBand;

  const minDistToTargets = (r: number, g: number, b: number): number => {
    let best = Number.POSITIVE_INFINITY;
    for (let i = 0; i < targets.length; i += 1) {
      const t = targets[i];
      const d = colorDistance(r, g, b, t.r, t.g, t.b);
      if (d < best) best = d;
    }
    return best;
  };

  // 0 = foreground, 1 = background removed
  const bgFlags = new Uint8Array(totalPixels);

  if (options.contiguous) {
    // Iterative BFS flood-fill from image edges + user clicked seed points
    const visited = new Uint8Array(totalPixels);
    const queue = new Int32Array(totalPixels);
    let head = 0;
    let tail = 0;

    const tryEnqueue = (x: number, y: number) => {
      if (x < 0 || x >= width || y < 0 || y >= height) return;
      const p = y * width + x;
      if (visited[p]) return;
      visited[p] = 1;
      const idx = p * 4;
      if (rgba[idx + 3] < 16) {
        bgFlags[p] = 1;
        queue[tail++] = p;
        return;
      }
      const dist = minDistToTargets(rgba[idx], rgba[idx + 1], rgba[idx + 2]);
      if (dist <= outerThreshold) {
        queue[tail++] = p;
      }
    };

    // Enqueue entire border
    for (let x = 0; x < width; x += 1) {
      tryEnqueue(x, 0);
      tryEnqueue(x, height - 1);
    }
    for (let y = 1; y < height - 1; y += 1) {
      tryEnqueue(0, y);
      tryEnqueue(width - 1, y);
    }
    if (options.seedPoints && options.seedPoints.length > 0) {
      for (const pt of options.seedPoints) {
        tryEnqueue(Math.round(pt.x), Math.round(pt.y));
      }
    }

    while (head < tail) {
      const p = queue[head++];
      const idx = p * 4;
      const dist = minDistToTargets(rgba[idx], rgba[idx + 1], rgba[idx + 2]);

      if (dist <= threshold || rgba[idx + 3] < 16) {
        bgFlags[p] = 1;
        out[idx + 3] = 0;
      } else if (featherBand > 0 && dist <= outerThreshold) {
        // Soft anti-aliased edge transition
        const ratio = (dist - threshold) / featherBand;
        out[idx + 3] = Math.round(rgba[idx + 3] * Math.max(0, Math.min(1, ratio)));
        // Do not expand flood-fill past soft border pixels
        continue;
      }

      const x = p % width;
      const y = (p - x) / width;
      if (x > 0) tryEnqueue(x - 1, y);
      if (x + 1 < width) tryEnqueue(x + 1, y);
      if (y > 0) tryEnqueue(x, y - 1);
      if (y + 1 < height) tryEnqueue(x, y + 1);
    }
  } else {
    // Global color key across entire image
    for (let p = 0; p < totalPixels; p += 1) {
      const idx = p * 4;
      if (rgba[idx + 3] < 16) {
        bgFlags[p] = 1;
        out[idx + 3] = 0;
        continue;
      }
      const dist = minDistToTargets(rgba[idx], rgba[idx + 1], rgba[idx + 2]);
      if (dist <= threshold) {
        bgFlags[p] = 1;
        out[idx + 3] = 0;
      } else if (featherBand > 0 && dist <= outerThreshold) {
        const ratio = (dist - threshold) / featherBand;
        out[idx + 3] = Math.round(rgba[idx + 3] * Math.max(0, Math.min(1, ratio)));
      }
    }
  }

  // Apply 1px alpha edge softening pass for cleaner cutouts when softness > 0
  if (options.softness >= 8) {
    const alphaCopy = new Uint8Array(totalPixels);
    for (let p = 0; p < totalPixels; p += 1) {
      alphaCopy[p] = out[p * 4 + 3];
    }
    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        const p = y * width + x;
        const a = alphaCopy[p];
        if (a === 0) continue;
        // Only smooth pixels directly touching transparency
        const nTop = alphaCopy[p - width];
        const nBot = alphaCopy[p + width];
        const nLeft = alphaCopy[p - 1];
        const nRight = alphaCopy[p + 1];
        if (nTop === 0 || nBot === 0 || nLeft === 0 || nRight === 0) {
          out[p * 4 + 3] = Math.round((a * 2 + nTop + nBot + nLeft + nRight) / 6);
        }
      }
    }
  }

  // Apply manual brush overrides (1 = force erase, 2 = force restore)
  if (manualMask && manualMask.length === totalPixels) {
    for (let p = 0; p < totalPixels; p += 1) {
      const override = manualMask[p];
      if (override === 1) {
        out[p * 4 + 3] = 0;
      } else if (override === 2) {
        out[p * 4 + 3] = rgba[p * 4 + 3];
      }
    }
  }

  let transparentPixelCount = 0;
  for (let p = 0; p < totalPixels; p += 1) {
    if (out[p * 4 + 3] < 24) transparentPixelCount += 1;
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize export canvas.');
  }
  ctx.putImageData(new ImageData(out, width, height), 0, 0);
  const pngDataUrl = canvas.toDataURL('image/png');
  const sizeBytes = Math.round((pngDataUrl.length * 3) / 4);

  return {
    pngDataUrl,
    width,
    height,
    transparentPixelCount,
    totalPixelCount: totalPixels,
    removedPercentage: Math.round((transparentPixelCount / Math.max(1, totalPixels)) * 100),
    sizeBytes,
  };
}

export function paintBrushOnMask(params: {
  mask: Uint8Array;
  width: number;
  height: number;
  cx: number;
  cy: number;
  radius: number;
  value: 1 | 2;
}): void {
  const { mask, width, height, cx, cy, radius, value } = params;
  const r2 = radius * radius;
  const minX = Math.max(0, Math.floor(cx - radius));
  const maxX = Math.min(width - 1, Math.ceil(cx + radius));
  const minY = Math.max(0, Math.floor(cy - radius));
  const maxY = Math.min(height - 1, Math.ceil(cy + radius));

  for (let y = minY; y <= maxY; y += 1) {
    const dy = y - cy;
    for (let x = minX; x <= maxX; x += 1) {
      const dx = x - cx;
      if (dx * dx + dy * dy <= r2) {
        mask[y * width + x] = value;
      }
    }
  }
}
