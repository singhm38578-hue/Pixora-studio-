import {
  Canvas,
  Circle,
  FabricImage,
  FabricObject,
  Gradient,
  Line,
  Rect,
  StaticCanvas,
  Textbox,
  Triangle,
} from 'fabric';
import type {
  AIDesignBackgroundSpec,
  AIDesignElementSpec,
  AIDesignSpec,
  AIEditPlan,
  CanvasLayerSnapshot,
  CanvasSnapshotPayload,
  LocalQualityMetrics,
  SmartResizePlan,
} from '../../types/ai';
import type { CanvasBackgroundConfig, ProjectDocument } from '../../types/workspace';
import { generateId, getContrastRatio } from '../storage';
import {
  applyCanvasBackground,
  configureFabricDefaults,
  ensureObjectMetadata,
  findObjectByPixoraId,
  fitImageIntoFrame,
  generateThumbnailDataUrl,
  serializeCanvasState,
  toSafeHexColor,
  type PixoraFabricObject,
} from './fabricHelpers';

const FONT_STACK_MAP: Record<string, string> = {
  'plus jakarta sans': "'Plus Jakarta Sans', system-ui, sans-serif",
  'dm sans': "'DM Sans', system-ui, sans-serif",
  'playfair display': "'Playfair Display', Georgia, serif",
  manrope: "'Manrope', system-ui, sans-serif",
  outfit: "'Outfit', system-ui, sans-serif",
  lora: "'Lora', Georgia, serif",
  'noto sans devanagari': "'Noto Sans Devanagari', 'DM Sans', system-ui, sans-serif",
};

const DEVANAGARI_REGEX = /[\u0900-\u097F]/;

export function containsDevanagari(text: string | undefined | null): boolean {
  if (!text) return false;
  return DEVANAGARI_REGEX.test(text);
}

export function resolveSafeFontFamily(
  requestedFont: string | undefined | null,
  text?: string
): string {
  if (containsDevanagari(text)) {
    return FONT_STACK_MAP['noto sans devanagari'];
  }
  const normalized = (requestedFont || '').toLowerCase().replace(/['"]/g, '').split(',')[0].trim();
  if (normalized && FONT_STACK_MAP[normalized]) {
    return FONT_STACK_MAP[normalized];
  }
  return FONT_STACK_MAP['plus jakarta sans'];
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export function toCanvasBackgroundConfig(
  bg: AIDesignBackgroundSpec | undefined | null
): CanvasBackgroundConfig {
  const color = toSafeHexColor(bg?.color, '#FFFFFF');
  const start = toSafeHexColor(bg?.gradientStart, color);
  const end = toSafeHexColor(bg?.gradientEnd, '#ECEBF5');
  const angle = Number.isFinite(bg?.gradientAngle) ? clamp(bg!.gradientAngle!, 0, 360) : 135;

  return {
    type: bg?.type === 'gradient' ? 'gradient' : 'solid',
    color,
    gradientStart: start,
    gradientEnd: end,
    gradientAngle: angle,
    imageDataUrl: null,
  };
}

function hexToRgba(hex: string, alpha: number): string {
  const safe = toSafeHexColor(hex, '#18181B').replace('#', '');
  const r = Number.parseInt(safe.slice(0, 2), 16) || 0;
  const g = Number.parseInt(safe.slice(2, 4), 16) || 0;
  const b = Number.parseInt(safe.slice(4, 6), 16) || 0;
  const a = clamp(alpha, 0, 1);
  return `rgba(${r}, ${g}, ${b}, ${Number(a.toFixed(3))})`;
}

function buildLinearGradientFill(
  width: number,
  height: number,
  startHex: string,
  endHex: string,
  angleDeg: number,
  startOpacity = 1,
  endOpacity = 0
): Gradient<'linear'> {
  const rad = ((angleDeg % 360) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const cx = width / 2;
  const cy = height / 2;
  const halfSpanX = (Math.abs(cos) * width + Math.abs(sin) * height) / 2;
  const x1 = cx - cos * halfSpanX;
  const y1 = cy - sin * halfSpanX;
  const x2 = cx + cos * halfSpanX;
  const y2 = cy + sin * halfSpanX;

  return new Gradient({
    type: 'linear',
    gradientUnits: 'pixels',
    coords: { x1, y1, x2, y2 },
    colorStops: [
      { offset: 0, color: hexToRgba(startHex, startOpacity) },
      { offset: 1, color: hexToRgba(endHex, endOpacity) },
    ],
  });
}

export function createFabricObjectFromAISpec(
  el: AIDesignElementSpec,
  canvasWidth: number,
  canvasHeight: number
): FabricObject {
  const left = Math.round((clamp(el.leftPct, 0, 96) / 100) * canvasWidth);
  const top = Math.round((clamp(el.topPct, 0, 96) / 100) * canvasHeight);
  const width = Math.max(24, Math.round((clamp(el.widthPct, 2, 100) / 100) * canvasWidth));
  const height = Math.max(6, Math.round((clamp(el.heightPct, 1, 100) / 100) * canvasHeight));
  const rawFill = (el.fill || '').trim().toLowerCase();
  const isTransparentFill =
    el.kind !== 'text' && (rawFill === 'transparent' || rawFill === 'none' || rawFill === '');
  const fill = isTransparentFill ? 'transparent' : toSafeHexColor(el.fill, '#18181B');
  const stroke = el.stroke ? toSafeHexColor(el.stroke, fill === 'transparent' ? '#D4AF37' : fill) : undefined;
  const strokeWidth = clamp(Number(el.strokeWidth ?? 0), 0, 24);
  const opacity = clamp(Number(el.opacity ?? 1), 0.08, 1);
  const angle = Number.isFinite(el.angle) ? clamp(el.angle!, -360, 360) : 0;

  let obj: FabricObject;

  if (el.kind === 'text') {
    const textContent = (el.text || el.name || 'Editable Text').trim();
    const isDevanagari = containsDevanagari(textContent);
    const baseMinSize = Math.max(16, Math.round(Math.min(canvasWidth, canvasHeight) * 0.018));
    const fontSize = clamp(
      Math.round(Number(el.fontSize || 42) + (isDevanagari ? 2 : 0)),
      baseMinSize,
      Math.round(canvasWidth * 0.18)
    );

    const fontWeight = el.fontWeight || (el.role === 'headline' ? '700' : '500');
    const fontStyle = el.fontStyle === 'italic' ? 'italic' : 'normal';
    const textAlign =
      el.textAlign === 'center' || el.textAlign === 'right' ? el.textAlign : 'left';
    const lineHeight = clamp(Number(el.lineHeight ?? (isDevanagari ? 1.28 : 1.18)), 1.0, 1.8);

    obj = new Textbox(textContent, {
      left,
      top,
      width: Math.min(width, canvasWidth - left - 16),
      originX: 'left',
      originY: 'top',
      fontFamily: resolveSafeFontFamily(el.fontFamily, textContent),
      fontSize,
      fontWeight,
      fontStyle,
      textAlign,
      fill,
      opacity,
      angle,
      lineHeight,
      charSpacing: clamp(Number(el.charSpacing ?? 0), -100, 400),
      backgroundColor: el.textBackgroundColor
        ? toSafeHexColor(el.textBackgroundColor, '')
        : '',
      splitByGrapheme: false,
    });
  } else if (el.kind === 'gradient-rect') {
    const radius = clamp(Number(el.borderRadius ?? 0), 0, 80);
    const gradStart = toSafeHexColor(el.gradientStart, fill);
    const gradEnd = toSafeHexColor(el.gradientEnd, gradStart);
    const gradAngle = Number.isFinite(el.gradientAngle) ? el.gradientAngle! : 0;
    const startAlpha = clamp(Number(el.gradientStartOpacity ?? 0.92), 0, 1);
    const endAlpha = clamp(Number(el.gradientEndOpacity ?? 0), 0, 1);

    obj = new Rect({
      left,
      top,
      originX: 'left',
      originY: 'top',
      width,
      height,
      rx: radius,
      ry: radius,
      fill: buildLinearGradientFill(
        width,
        height,
        gradStart,
        gradEnd,
        gradAngle,
        startAlpha,
        endAlpha
      ),
      stroke,
      strokeWidth,
      opacity,
      angle,
    });
  } else if (el.kind === 'circle') {
    const diameter = Math.max(24, Math.min(width, height));
    obj = new Circle({
      left,
      top,
      originX: 'left',
      originY: 'top',
      radius: diameter / 2,
      fill,
      stroke,
      strokeWidth,
      opacity,
      angle,
    });
  } else if (el.kind === 'line') {
    obj = new Line([0, 0, width, 0], {
      left,
      top,
      originX: 'left',
      originY: 'top',
      stroke: stroke || fill,
      strokeWidth: Math.max(2, strokeWidth || 3),
      opacity,
      angle,
    });
  } else if (el.kind === 'triangle') {
    obj = new Triangle({
      left,
      top,
      originX: 'left',
      originY: 'top',
      width,
      height,
      fill,
      stroke,
      strokeWidth,
      opacity,
      angle,
    });
  } else if (el.kind === 'image-placeholder') {
    const radius = clamp(Number(el.borderRadius ?? 20), 0, 80);
    obj = new Rect({
      left,
      top,
      originX: 'left',
      originY: 'top',
      width,
      height,
      rx: radius,
      ry: radius,
      fill: toSafeHexColor(el.fill, '#27272A'),
      stroke: toSafeHexColor(el.stroke, '#D4AF37'),
      strokeWidth: Math.max(2, strokeWidth || 3),
      strokeDashArray: [14, 10],
      opacity: clamp(opacity, 0.35, 1),
      angle,
    });
  } else {
    const radius =
      el.kind === 'pill'
        ? Math.round(height / 2)
        : el.kind === 'rounded-rect'
          ? clamp(Number(el.borderRadius ?? 18), 4, 80)
          : clamp(Number(el.borderRadius ?? 0), 0, 80);

    obj = new Rect({
      left,
      top,
      originX: 'left',
      originY: 'top',
      width,
      height,
      rx: radius,
      ry: radius,
      fill,
      stroke,
      strokeWidth,
      opacity,
      angle,
    });
  }

  const tagged = obj as PixoraFabricObject;
  tagged.pixoraId = (el.id || '').trim() || generateId('el');
  tagged.pixoraName = (el.name || el.text || el.kind).trim().slice(0, 36);
  tagged.pixoraLocked = false;
  tagged.pixoraRole = el.kind === 'image-placeholder' ? 'image-placeholder' : el.role;
  if (el.kind === 'image-placeholder') {
    tagged.pixoraPlaceholderHint =
      el.placeholderHint || el.imagePrompt?.slice(0, 120) || 'Upload photo into this frame';
  }
  return tagged;
}

/**
 * Async variant that resolves real FabricImage elements (from AI image generation
 * or user-uploaded product/model photos) cleanly cropped into their exact layout bounds.
 */
export async function createFabricObjectFromAISpecAsync(
  el: AIDesignElementSpec,
  canvasWidth: number,
  canvasHeight: number
): Promise<FabricObject> {
  if ((el.kind === 'image' || el.kind === 'image-placeholder') && el.imageDataUrl) {
    const left = Math.round((clamp(el.leftPct, 0, 96) / 100) * canvasWidth);
    const top = Math.round((clamp(el.topPct, 0, 96) / 100) * canvasHeight);
    const width = Math.max(32, Math.round((clamp(el.widthPct, 2, 100) / 100) * canvasWidth));
    const height = Math.max(32, Math.round((clamp(el.heightPct, 2, 100) / 100) * canvasHeight));
    const opacity = clamp(Number(el.opacity ?? 1), 0.08, 1);
    const angle = Number.isFinite(el.angle) ? clamp(el.angle!, -360, 360) : 0;
    const borderRadius = clamp(Number(el.borderRadius ?? 0), 0, 80);

    try {
      const img = await FabricImage.fromURL(el.imageDataUrl, { crossOrigin: 'anonymous' });
      fitImageIntoFrame(img, width, height, {
        borderRadius,
        fit: el.imageFit === 'contain' ? 'contain' : 'cover',
      });
      img.set({
        originX: 'center',
        originY: 'center',
        left: left + width / 2,
        top: top + height / 2,
        opacity,
        angle,
      });
      img.setCoords();

      const tagged = img as PixoraFabricObject;
      tagged.pixoraId = (el.id || '').trim() || generateId('el');
      tagged.pixoraName = (el.name || 'Hero Image').trim().slice(0, 36);
      tagged.pixoraLocked = false;
      tagged.pixoraRole = el.role || 'hero-image';
      tagged.pixoraCropPreset = 'original';
      return tagged;
    } catch {
      // Fall back to editable placeholder frame only if image decoding fails
    }
  }

  return createFabricObjectFromAISpec(el, canvasWidth, canvasHeight);
}

export async function buildProjectDocumentFromAISpec(
  projectId: string,
  spec: AIDesignSpec,
  options?: {
    uploadedHeroImageDataUrl?: string | null;
    uploadedHeroImageFit?: 'cover' | 'contain';
  }
): Promise<{
  document: Omit<ProjectDocument, 'sizeBytes'>;
  thumbnailDataUrl: string;
  backdropColor: string;
  insertedImageCount: number;
}> {
  configureFabricDefaults();

  const offscreen = new StaticCanvas(undefined, {
    width: spec.width,
    height: spec.height,
    enableRetinaScaling: false,
  });

  try {
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      await document.fonts.ready;
    }

    const bgConfig = toCanvasBackgroundConfig(spec.background);
    await applyCanvasBackground(offscreen, bgConfig, spec.width, spec.height);

    const usedIds = new Set<string>();
    let userImageConsumed = false;
    let insertedImageCount = 0;

    for (const rawEl of spec.elements) {
      let el = rawEl;
      if (
        options?.uploadedHeroImageDataUrl &&
        !userImageConsumed &&
        (el.kind === 'image-placeholder' || el.kind === 'image')
      ) {
        el = {
          ...el,
          kind: 'image',
          role: 'hero-image',
          imageDataUrl: options.uploadedHeroImageDataUrl,
          imageFit: options.uploadedHeroImageFit || el.imageFit || 'cover',
        };
        userImageConsumed = true;
      }

      const rawObj = await createFabricObjectFromAISpecAsync(
        el,
        spec.width,
        spec.height
      );

      if (rawObj instanceof FabricImage) {
        insertedImageCount += 1;
      }

      const fabricObj = rawObj as PixoraFabricObject;
      if (fabricObj.pixoraId && usedIds.has(fabricObj.pixoraId)) {
        fabricObj.pixoraId = generateId('el');
      }
      if (fabricObj.pixoraId) usedIds.add(fabricObj.pixoraId);
      offscreen.add(fabricObj);
    }

    offscreen.renderAll();

    const canvasJson = serializeCanvasState(offscreen);
    const thumbnailDataUrl = await generateThumbnailDataUrl(
      canvasJson,
      bgConfig,
      spec.width,
      spec.height
    );

    return {
      document: {
        projectId,
        canvasJson,
        background: bgConfig,
        width: spec.width,
        height: spec.height,
        thumbnailDataUrl,
        updatedAt: new Date().toISOString(),
      },
      thumbnailDataUrl,
      backdropColor: bgConfig.type === 'gradient' ? bgConfig.gradientStart : bgConfig.color,
      insertedImageCount,
    };
  } finally {
    await offscreen.dispose();
  }
}

/**
 * Creates a real editable Fabric.js project document containing an AI-generated image
 * fitted cleanly onto the canvas so users can add text, shapes, overlays, and export.
 */
export async function buildProjectDocumentFromGeneratedImage(params: {
  projectId: string;
  imageDataUrl: string;
  width: number;
  height: number;
  layerName?: string;
}): Promise<{
  document: Omit<ProjectDocument, 'sizeBytes'>;
  thumbnailDataUrl: string;
  backdropColor: string;
}> {
  configureFabricDefaults();

  const offscreen = new StaticCanvas(undefined, {
    width: params.width,
    height: params.height,
    enableRetinaScaling: false,
  });

  try {
    const bgConfig: CanvasBackgroundConfig = {
      type: 'solid',
      color: '#18181B',
      gradientStart: '#18181B',
      gradientEnd: '#27272A',
      gradientAngle: 135,
      imageDataUrl: null,
    };
    await applyCanvasBackground(offscreen, bgConfig, params.width, params.height);

    const img = await FabricImage.fromURL(params.imageDataUrl, { crossOrigin: 'anonymous' });
    const natW = img.width || params.width;
    const natH = img.height || params.height;
    const coverScale = Math.max(params.width / natW, params.height / natH);
    img.set({
      left: params.width / 2,
      top: params.height / 2,
      originX: 'center',
      originY: 'center',
      scaleX: coverScale,
      scaleY: coverScale,
    });
    ensureObjectMetadata(img, params.layerName || 'AI Generated Image');
    offscreen.add(img);
    offscreen.renderAll();

    const canvasJson = serializeCanvasState(offscreen);
    const thumbnailDataUrl = await generateThumbnailDataUrl(
      canvasJson,
      bgConfig,
      params.width,
      params.height
    );

    return {
      document: {
        projectId: params.projectId,
        canvasJson,
        background: bgConfig,
        width: params.width,
        height: params.height,
        thumbnailDataUrl,
        updatedAt: new Date().toISOString(),
      },
      thumbnailDataUrl,
      backdropColor: '#18181B',
    };
  } finally {
    await offscreen.dispose();
  }
}

export function extractCanvasSnapshot(
  canvas: Canvas,
  width: number,
  height: number,
  formatLabel: string,
  background: CanvasBackgroundConfig
): CanvasSnapshotPayload {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);

  const layers: CanvasLayerSnapshot[] = canvas.getObjects().map((rawObj) => {
    const obj = ensureObjectMetadata(rawObj);
    const bounds = obj.getBoundingRect();
    const rawType = (obj.type || '').toLowerCase();
    const isText = obj instanceof Textbox || rawType === 'textbox' || rawType === 'i-text';
    const isImage = obj instanceof FabricImage || rawType === 'image';
    const isLine = rawType === 'line';
    const isPlaceholder = obj.pixoraRole === 'image-placeholder';

    const layerType: CanvasLayerSnapshot['type'] = isText
      ? 'text'
      : isImage
        ? 'image'
        : isPlaceholder
          ? 'image-placeholder'
          : isLine
            ? 'line'
            : 'shape';

    const snap: CanvasLayerSnapshot = {
      id: obj.pixoraId!,
      name: obj.pixoraName || 'Layer',
      type: layerType,
      role: obj.pixoraRole,
      leftPct: Number(((bounds.left / safeW) * 100).toFixed(1)),
      topPct: Number(((bounds.top / safeH) * 100).toFixed(1)),
      widthPct: Number(((bounds.width / safeW) * 100).toFixed(1)),
      heightPct: Number(((bounds.height / safeH) * 100).toFixed(1)),
      angle: Math.round(obj.angle ?? 0),
      opacity: Number((obj.opacity ?? 1).toFixed(2)),
      locked: Boolean(obj.pixoraLocked),
      visible: obj.visible !== false,
      fill: typeof obj.fill === 'string' ? toSafeHexColor(obj.fill, '#18181B') : undefined,
      stroke: typeof obj.stroke === 'string' ? toSafeHexColor(obj.stroke, '') : undefined,
      strokeWidth: Number(obj.strokeWidth ?? 0),
    };

    if (isText) {
      const tb = obj as Textbox;
      snap.text = tb.text ?? '';
      snap.fontFamily = String(tb.fontFamily || '').split(',')[0].replace(/['"]/g, '').trim();
      snap.fontSize = Math.round(Number(tb.fontSize ?? 32));
      snap.fontWeight = String(tb.fontWeight ?? '400');
      snap.fontStyle = String(tb.fontStyle ?? 'normal');
      snap.textAlign = (tb.textAlign as 'left' | 'center' | 'right') || 'left';
      snap.charSpacing = Number(tb.charSpacing ?? 0);
      if (tb.backgroundColor) {
        snap.textBackgroundColor = toSafeHexColor(String(tb.backgroundColor), '');
      }
    }

    if (isImage && bounds.height > 0) {
      snap.aspectRatio = Number((bounds.width / bounds.height).toFixed(2));
    }

    return snap;
  });

  return {
    width,
    height,
    formatLabel,
    background: {
      type: background.type,
      color: background.color,
      gradientStart: background.gradientStart,
      gradientEnd: background.gradientEnd,
      gradientAngle: background.gradientAngle,
    },
    layers,
  };
}

export function computeLocalQualityMetrics(
  snapshot: CanvasSnapshotPayload
): LocalQualityMetrics {
  const visibleLayers = snapshot.layers.filter((l) => l.visible);
  const textLayers = visibleLayers.filter((l) => l.type === 'text');

  const bgColor =
    snapshot.background.type === 'gradient'
      ? snapshot.background.gradientStart || snapshot.background.color
      : snapshot.background.color;

  const lowContrastLayerIds: LocalQualityMetrics['lowContrastLayerIds'] = [];
  const smallTextLayerIds: LocalQualityMetrics['smallTextLayerIds'] = [];
  const outOfBoundsLayerIds: LocalQualityMetrics['outOfBoundsLayerIds'] = [];
  const overlappingPairs: LocalQualityMetrics['overlappingPairs'] = [];
  const fontSet = new Set<string>();

  const minReadablePx = Math.max(16, Math.round(Math.min(snapshot.width, snapshot.height) * 0.017));

  for (const layer of visibleLayers) {
    if (
      layer.leftPct < -1 ||
      layer.topPct < -1 ||
      layer.leftPct + layer.widthPct > 101 ||
      layer.topPct + layer.heightPct > 101
    ) {
      outOfBoundsLayerIds.push({ id: layer.id, name: layer.name });
    }
  }

  for (const textLayer of textLayers) {
    if (textLayer.fontFamily) fontSet.add(textLayer.fontFamily);
    if ((textLayer.fontSize ?? 32) < minReadablePx) {
      smallTextLayerIds.push({
        id: textLayer.id,
        name: textLayer.name,
        fontSize: textLayer.fontSize ?? 14,
      });
    }

    // Check contrast against text background highlight if set, otherwise canvas background
    const surfaceColor = textLayer.textBackgroundColor || bgColor;
    if (textLayer.fill && surfaceColor && snapshot.background.type !== 'image') {
      const ratio = getContrastRatio(textLayer.fill, surfaceColor);
      const threshold = (textLayer.fontSize ?? 24) >= 36 ? 3.0 : 4.5;
      if (ratio < threshold) {
        lowContrastLayerIds.push({
          id: textLayer.id,
          name: textLayer.name,
          ratio: Number(ratio.toFixed(2)),
        });
      }
    }
  }

  // Pairwise overlap check between visible text layers
  for (let i = 0; i < textLayers.length; i += 1) {
    for (let j = i + 1; j < textLayers.length; j += 1) {
      const a = textLayers[i];
      const b = textLayers[j];
      const xOverlap = Math.max(
        0,
        Math.min(a.leftPct + a.widthPct, b.leftPct + b.widthPct) - Math.max(a.leftPct, b.leftPct)
      );
      const yOverlap = Math.max(
        0,
        Math.min(a.topPct + a.heightPct, b.topPct + b.heightPct) - Math.max(a.topPct, b.topPct)
      );
      const intersection = xOverlap * yOverlap;
      const minArea = Math.max(1, Math.min(a.widthPct * a.heightPct, b.widthPct * b.heightPct));
      if (intersection / minArea > 0.12) {
        overlappingPairs.push({
          aId: a.id,
          aName: a.name,
          bId: b.id,
          bName: b.name,
        });
      }
    }
  }

  return {
    layerCount: visibleLayers.length,
    textLayerCount: textLayers.length,
    lowContrastLayerIds,
    overlappingPairs,
    outOfBoundsLayerIds,
    smallTextLayerIds,
    distinctFonts: Array.from(fontSet),
  };
}

function repositionObjectToTargetRect(
  obj: FabricObject,
  targetLeft: number,
  targetTop: number,
  targetWidth?: number,
  targetHeight?: number,
  preserveAspectRatio = false
): void {
  if (typeof targetWidth === 'number' && typeof targetHeight === 'number') {
    const safeW = Math.max(16, targetWidth);
    const safeH = Math.max(6, targetHeight);
    if (obj instanceof Textbox) {
      obj.set({ width: safeW, scaleX: 1, scaleY: 1 });
    } else if (preserveAspectRatio || obj instanceof FabricImage || obj instanceof Circle) {
      const baseW = Math.max(1, obj.width || 1);
      const baseH = Math.max(1, obj.height || 1);
      const uniformScale = Math.max(0.05, Math.min(safeW / baseW, safeH / baseH));
      obj.set({ scaleX: uniformScale, scaleY: uniformScale });
    } else {
      const baseW = Math.max(1, obj.width || 1);
      const baseH = Math.max(1, obj.height || 1);
      obj.set({
        scaleX: Math.max(0.05, safeW / baseW),
        scaleY: Math.max(0.05, safeH / baseH),
      });
    }
  } else if (typeof targetWidth === 'number' && obj instanceof Textbox) {
    obj.set({ width: Math.max(40, targetWidth), scaleX: 1, scaleY: 1 });
  }

  obj.setCoords();
  const rect = obj.getBoundingRect();
  const dx = targetLeft - rect.left;
  const dy = targetTop - rect.top;
  obj.set({
    left: (obj.left ?? 0) + dx,
    top: (obj.top ?? 0) + dy,
  });
  obj.setCoords();
}

export async function applyAIEditPlanToCanvas(
  canvas: Canvas,
  plan: AIEditPlan,
  width: number,
  height: number,
  currentBg: CanvasBackgroundConfig
): Promise<{
  nextBackground: CanvasBackgroundConfig;
  updatedCount: number;
  addedCount: number;
  removedCount: number;
}> {
  let nextBackground = { ...currentBg };
  let updatedCount = 0;
  let addedCount = 0;
  let removedCount = 0;

  if (plan.backgroundUpdate) {
    nextBackground = toCanvasBackgroundConfig(plan.backgroundUpdate);
    await applyCanvasBackground(canvas, nextBackground, width, height);
  }

  for (const patch of plan.elementUpdates ?? []) {
    const obj = findObjectByPixoraId(canvas, patch.targetId);
    if (!obj || obj.pixoraLocked) continue;

    const isText = obj instanceof Textbox;

    if (isText) {
      if (typeof patch.text === 'string') {
        obj.set({ text: patch.text });
        const firstLine = patch.text.trim().split('\n')[0];
        if (firstLine) (obj as PixoraFabricObject).pixoraName = firstLine.slice(0, 32);
        if (containsDevanagari(patch.text)) {
          obj.set({
            fontFamily: resolveSafeFontFamily('Noto Sans Devanagari', patch.text),
            lineHeight: Math.max(Number(obj.lineHeight ?? 1.15), 1.25),
          });
        }
      }
      if (typeof patch.fontFamily === 'string' && patch.fontFamily.trim()) {
        obj.set({ fontFamily: resolveSafeFontFamily(patch.fontFamily, obj.text) });
      }
      if (typeof patch.fontSize === 'number' && Number.isFinite(patch.fontSize)) {
        obj.set({ fontSize: clamp(Math.round(patch.fontSize), 14, Math.round(width * 0.2)) });
      }
      if (patch.fontWeight) {
        obj.set({ fontWeight: patch.fontWeight });
      }
      if (patch.fontStyle === 'italic' || patch.fontStyle === 'normal') {
        obj.set({ fontStyle: patch.fontStyle });
      }
      if (
        patch.textAlign === 'left' ||
        patch.textAlign === 'center' ||
        patch.textAlign === 'right'
      ) {
        obj.set({ textAlign: patch.textAlign });
      }
      if (typeof patch.charSpacing === 'number' && Number.isFinite(patch.charSpacing)) {
        obj.set({ charSpacing: clamp(patch.charSpacing, -100, 400) });
      }
      if (typeof patch.textBackgroundColor === 'string') {
        obj.set({
          backgroundColor: patch.textBackgroundColor
            ? toSafeHexColor(patch.textBackgroundColor, '')
            : '',
        });
      }
    }

    if (typeof patch.fill === 'string' && patch.fill.trim()) {
      const safeFill = toSafeHexColor(patch.fill, '#18181B');
      if ((obj.type || '').toLowerCase() === 'line') {
        obj.set({ stroke: safeFill });
      } else {
        obj.set({ fill: safeFill });
      }
    }
    if (typeof patch.stroke === 'string' && patch.stroke.trim()) {
      obj.set({ stroke: toSafeHexColor(patch.stroke, '#18181B') });
    }
    if (typeof patch.strokeWidth === 'number' && Number.isFinite(patch.strokeWidth)) {
      obj.set({ strokeWidth: clamp(patch.strokeWidth, 0, 24) });
    }
    if (typeof patch.opacity === 'number' && Number.isFinite(patch.opacity)) {
      obj.set({ opacity: clamp(patch.opacity, 0.05, 1) });
    }
    if (typeof patch.angle === 'number' && Number.isFinite(patch.angle)) {
      obj.set({ angle: clamp(patch.angle, -360, 360) });
    }

    const hasPosOrSize =
      typeof patch.leftPct === 'number' ||
      typeof patch.topPct === 'number' ||
      typeof patch.widthPct === 'number' ||
      typeof patch.heightPct === 'number';

    if (hasPosOrSize) {
      const currentRect = obj.getBoundingRect();
      const targetLeft =
        typeof patch.leftPct === 'number'
          ? (clamp(patch.leftPct, 0, 96) / 100) * width
          : currentRect.left;
      const targetTop =
        typeof patch.topPct === 'number'
          ? (clamp(patch.topPct, 0, 96) / 100) * height
          : currentRect.top;
      const targetW =
        typeof patch.widthPct === 'number'
          ? (clamp(patch.widthPct, 2, 100) / 100) * width
          : undefined;
      const targetH =
        typeof patch.heightPct === 'number'
          ? (clamp(patch.heightPct, 1, 100) / 100) * height
          : undefined;

      repositionObjectToTargetRect(obj, targetLeft, targetTop, targetW, targetH, false);
    } else {
      obj.setCoords();
    }

    updatedCount += 1;
  }

  for (const el of plan.addElements ?? []) {
    const newObj = await createFabricObjectFromAISpecAsync(el, width, height);
    canvas.add(newObj);
    addedCount += 1;
  }

  for (const removeId of plan.removeIds ?? []) {
    const obj = findObjectByPixoraId(canvas, removeId);
    if (obj && !obj.pixoraLocked) {
      canvas.remove(obj);
      removedCount += 1;
    }
  }

  canvas.requestRenderAll();
  return { nextBackground, updatedCount, addedCount, removedCount };
}

/**
 * Reflows an existing serialized Fabric.js document into new target dimensions using
 * SmartResizePlan placements while preserving uploaded images without aspect distortion.
 */
export async function buildResizedProjectDocument(params: {
  targetProjectId: string;
  sourceCanvasJson: Record<string, unknown>;
  sourceBackground: CanvasBackgroundConfig;
  sourceWidth: number;
  sourceHeight: number;
  targetWidth: number;
  targetHeight: number;
  plan: SmartResizePlan;
}): Promise<{
  document: Omit<ProjectDocument, 'sizeBytes'>;
  thumbnailDataUrl: string;
}> {
  configureFabricDefaults();

  const {
    targetProjectId,
    sourceCanvasJson,
    sourceBackground,
    sourceWidth,
    sourceHeight,
    targetWidth,
    targetHeight,
    plan,
  } = params;

  const offscreen = new StaticCanvas(undefined, {
    width: targetWidth,
    height: targetHeight,
    enableRetinaScaling: false,
  });

  try {
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      await document.fonts.ready;
    }

    await offscreen.loadFromJSON(sourceCanvasJson);
    await applyCanvasBackground(offscreen, sourceBackground, targetWidth, targetHeight);

    const placementMap = new Map(plan.placements.map((p) => [p.targetId, p]));
    const fallbackScaleX = targetWidth / Math.max(1, sourceWidth);
    const fallbackScaleY = targetHeight / Math.max(1, sourceHeight);
    const fallbackUniform = Math.min(fallbackScaleX, fallbackScaleY);

    for (const rawObj of offscreen.getObjects()) {
      const obj = ensureObjectMetadata(rawObj);
      const placement = obj.pixoraId ? placementMap.get(obj.pixoraId) : undefined;

      if (placement) {
        const targetLeft = (clamp(placement.leftPct, 0, 96) / 100) * targetWidth;
        const targetTop = (clamp(placement.topPct, 0, 96) / 100) * targetHeight;
        const targetW = (clamp(placement.widthPct, 2, 100) / 100) * targetWidth;
        const targetH = (clamp(placement.heightPct, 1, 100) / 100) * targetHeight;

        if (obj instanceof Textbox) {
          if (typeof placement.fontSize === 'number' && Number.isFinite(placement.fontSize)) {
            obj.set({
              fontSize: clamp(Math.round(placement.fontSize), 14, Math.round(targetWidth * 0.18)),
            });
          }
          if (
            placement.textAlign === 'left' ||
            placement.textAlign === 'center' ||
            placement.textAlign === 'right'
          ) {
            obj.set({ textAlign: placement.textAlign });
          }
        }

        repositionObjectToTargetRect(
          obj,
          targetLeft,
          targetTop,
          targetW,
          targetH,
          obj instanceof FabricImage || obj instanceof Circle
        );
      } else {
        // Proportionally reposition any unmentioned layer without distorting aspect ratio
        const currentRect = obj.getBoundingRect();
        const targetLeft = currentRect.left * fallbackScaleX;
        const targetTop = currentRect.top * fallbackScaleY;
        const targetW = currentRect.width * fallbackUniform;
        const targetH = currentRect.height * fallbackUniform;
        if (obj instanceof Textbox) {
          obj.set({
            fontSize: clamp(Math.round((obj.fontSize ?? 32) * fallbackUniform), 14, 160),
          });
        }
        repositionObjectToTargetRect(obj, targetLeft, targetTop, targetW, targetH, true);
      }
    }

    offscreen.renderAll();
    const resizedJson = serializeCanvasState(offscreen);
    const thumbnailDataUrl = await generateThumbnailDataUrl(
      resizedJson,
      sourceBackground,
      targetWidth,
      targetHeight
    );

    return {
      document: {
        projectId: targetProjectId,
        canvasJson: resizedJson,
        background: { ...sourceBackground },
        width: targetWidth,
        height: targetHeight,
        thumbnailDataUrl,
        updatedAt: new Date().toISOString(),
      },
      thumbnailDataUrl,
    };
  } finally {
    await offscreen.dispose();
  }
}
