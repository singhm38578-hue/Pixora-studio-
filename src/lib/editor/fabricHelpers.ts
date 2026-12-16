import {
  ActiveSelection,
  Canvas,
  Circle,
  config,
  FabricImage,
  FabricObject,
  Gradient,
  Line,
  Polygon,
  Rect,
  StaticCanvas,
  Textbox,
  Triangle,
} from 'fabric';
import type {
  CanvasBackgroundConfig,
  EditorLayerItem,
  ExportFormat,
  ImageCropPreset,
  ShapeKind,
} from '../../types/workspace';
import { generateId } from '../storage';

// Ensure PIXORA custom metadata is serialized into JSON, undo/redo, and IndexedDB
const PIXORA_CUSTOM_PROPS = [
  'pixoraId',
  'pixoraName',
  'pixoraLocked',
  'pixoraCropPreset',
  'pixoraRole',
  'pixoraPlaceholderHint',
  'pixoraImageFit',
  'pixoraFrameW',
  'pixoraFrameH',
] as const;

export function configureFabricDefaults(): void {
  const existing = FabricObject.customProperties ?? [];
  const merged = Array.from(new Set([...existing, ...PIXORA_CUSTOM_PROPS]));
  FabricObject.customProperties = merged;

  // Cap interactive canvas DPR at 2x to protect GPU RAM on 3x DPR Android devices
  if (typeof window !== 'undefined') {
    const safeDpr = Math.min(window.devicePixelRatio || 1, 2);
    config.configure({ devicePixelRatio: safeDpr });
  }

  // Minimal premium selection chrome — touch-friendly for Android & mobile
  FabricObject.ownDefaults.borderColor = '#6D28D9';
  FabricObject.ownDefaults.cornerColor = '#FFFFFF';
  FabricObject.ownDefaults.cornerStrokeColor = '#6D28D9';
  FabricObject.ownDefaults.cornerStyle = 'circle';
  FabricObject.ownDefaults.cornerSize = 10;
  FabricObject.ownDefaults.touchCornerSize = 24;
  FabricObject.ownDefaults.transparentCorners = false;
  FabricObject.ownDefaults.borderScaleFactor = 1.5;
  FabricObject.ownDefaults.padding = 4;
}

/**
 * Normalizes #RGB, #RRGGBB, rgb(...), or rgba(...) into a valid 7-character
 * #RRGGBB hex string safe for native <input type="color"> controls.
 */
export function toSafeHexColor(value: string | undefined | null, fallback = '#18181B'): string {
  if (!value) return fallback;
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  const rgbMatch = trimmed.match(
    /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*[\d.]+)?\s*\)$/i
  );
  if (rgbMatch) {
    const toHex = (n: string) =>
      Math.max(0, Math.min(255, Number.parseInt(n, 10)))
        .toString(16)
        .padStart(2, '0');
    return `#${toHex(rgbMatch[1])}${toHex(rgbMatch[2])}${toHex(rgbMatch[3])}`.toUpperCase();
  }
  return fallback;
}

export type PixoraFabricObject = FabricObject & {
  pixoraId?: string;
  pixoraName?: string;
  pixoraLocked?: boolean;
  pixoraCropPreset?: ImageCropPreset;
  pixoraRole?: string;
  pixoraPlaceholderHint?: string;
  pixoraImageFit?: 'cover' | 'contain';
  pixoraFrameW?: number;
  pixoraFrameH?: number;
};

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/svg+xml',
]);

const ALLOWED_IMAGE_EXT_RE = /\.(png|jpe?g|webp|svg)$/i;

export const MAX_UPLOAD_FILE_BYTES = 10 * 1024 * 1024; // 10 MB upload cap

export function validateImageUploadFile(file: File): { ok: boolean; error?: string } {
  const mimeOk = file.type ? ALLOWED_IMAGE_MIME_TYPES.has(file.type.toLowerCase()) : false;
  const extOk = ALLOWED_IMAGE_EXT_RE.test(file.name || '');
  if (!mimeOk && !extOk) {
    return {
      ok: false,
      error: 'Unsupported file type. Please upload JPG, JPEG, PNG, or WebP images.',
    };
  }
  if (file.size > MAX_UPLOAD_FILE_BYTES) {
    return {
      ok: false,
      error: 'Image exceeds the 10 MB limit. Please choose a smaller image file.',
    };
  }
  return { ok: true };
}

/**
 * Prevents accidental stretching/distortion when resizing photos on desktop or mobile
 * by locking uniform aspect scaling and hiding middle edge stretch handles.
 */
export function lockImageAspectControls(image: FabricImage): void {
  image.set({ lockUniScaling: true });
  image.setControlsVisibility({
    mt: false,
    mb: false,
    ml: false,
    mr: false,
  });
}

export function ensureObjectMetadata(obj: FabricObject, fallbackName?: string): PixoraFabricObject {
  const target = obj as PixoraFabricObject;
  if (!target.pixoraId) {
    target.pixoraId = generateId('el');
  }
  if (!target.pixoraName) {
    target.pixoraName = fallbackName ?? deriveDefaultLayerName(obj);
  }
  if (typeof target.pixoraLocked !== 'boolean') {
    target.pixoraLocked = Boolean(
      target.lockMovementX && target.lockMovementY && target.lockScalingX
    );
  }
  return target;
}

export function deriveDefaultLayerName(obj: FabricObject): string {
  const type = (obj.type || 'element').toLowerCase();
  if (type === 'textbox' || type === 'i-text' || type === 'text') {
    const textVal = ((obj as Textbox).text || '').trim().split('\n')[0];
    return textVal ? textVal.slice(0, 26) : 'Text';
  }
  if (type === 'image') return 'Image';
  if (type === 'rect') return 'Rectangle';
  if (type === 'circle') return 'Circle';
  if (type === 'triangle') return 'Triangle';
  if (type === 'line') return 'Line';
  if (type === 'polygon') return 'Shape';
  return 'Element';
}

export function applyLockState(obj: FabricObject, locked: boolean): void {
  const target = obj as PixoraFabricObject;
  target.pixoraLocked = locked;
  target.set({
    lockMovementX: locked,
    lockMovementY: locked,
    lockScalingX: locked,
    lockScalingY: locked,
    lockRotation: locked,
    hasControls: !locked,
    editable: obj instanceof Textbox ? !locked : undefined,
  });
}

export function extractLayers(canvas: Canvas): EditorLayerItem[] {
  const objects = canvas.getObjects();
  // Return top-most layer first for standard design editor layer ordering
  return objects
    .map((obj, index) => {
      const meta = ensureObjectMetadata(obj);
      return {
        id: meta.pixoraId!,
        name: meta.pixoraName || deriveDefaultLayerName(obj),
        type: (obj.type || 'object').toLowerCase(),
        visible: obj.visible !== false,
        locked: Boolean(meta.pixoraLocked),
        index,
      };
    })
    .reverse();
}

export function findObjectByPixoraId(canvas: Canvas, id: string): PixoraFabricObject | undefined {
  return canvas
    .getObjects()
    .find((obj) => (obj as PixoraFabricObject).pixoraId === id) as PixoraFabricObject | undefined;
}

export function createTextElement(
  variant: 'heading' | 'subheading' | 'body',
  canvasWidth: number,
  canvasHeight: number,
  options?: { fontFamily?: string; color?: string }
): Textbox {
  const baseScale = Math.max(0.65, Math.min(canvasWidth, canvasHeight) / 1080);

  const presets = {
    heading: {
      text: 'Add a heading',
      fontSize: Math.round(72 * baseScale),
      fontWeight: '700' as const,
      width: Math.round(canvasWidth * 0.72),
      name: 'Heading',
    },
    subheading: {
      text: 'Add a subheading',
      fontSize: Math.round(42 * baseScale),
      fontWeight: '600' as const,
      width: Math.round(canvasWidth * 0.65),
      name: 'Subheading',
    },
    body: {
      text: 'Add clean body text to tell your story clearly.',
      fontSize: Math.round(28 * baseScale),
      fontWeight: '400' as const,
      width: Math.round(canvasWidth * 0.6),
      name: 'Body Text',
    },
  };

  const spec = presets[variant];
  const textbox = new Textbox(spec.text, {
    left: Math.round(canvasWidth / 2),
    top: Math.round(canvasHeight / 2),
    originX: 'center',
    originY: 'center',
    width: Math.max(220, spec.width),
    fontSize: Math.max(18, spec.fontSize),
    fontWeight: spec.fontWeight,
    fontFamily: options?.fontFamily || 'Plus Jakarta Sans, system-ui, sans-serif',
    fill: options?.color || '#18181B',
    textAlign: 'center',
    lineHeight: 1.25,
    charSpacing: 0,
    backgroundColor: '',
  });

  ensureObjectMetadata(textbox, spec.name);
  return textbox;
}

function buildStarPoints(outerRadius: number, innerRadius: number, points = 5) {
  const coords: Array<{ x: number; y: number }> = [];
  const step = Math.PI / points;
  for (let i = 0; i < points * 2; i += 1) {
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const angle = i * step - Math.PI / 2;
    coords.push({ x: Math.cos(angle) * r, y: Math.sin(angle) * r });
  }
  return coords;
}

function buildRegularPolygonPoints(radius: number, sides: number, rotationOffset = -Math.PI / 2) {
  const coords: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < sides; i += 1) {
    const angle = (i * 2 * Math.PI) / sides + rotationOffset;
    coords.push({ x: Math.cos(angle) * radius, y: Math.sin(angle) * radius });
  }
  return coords;
}

export function createShapeElement(
  kind: ShapeKind,
  canvasWidth: number,
  canvasHeight: number,
  accentColor = '#6D28D9'
): FabricObject {
  const unit = Math.round(Math.min(canvasWidth, canvasHeight) * 0.28);
  const cx = Math.round(canvasWidth / 2);
  const cy = Math.round(canvasHeight / 2);

  let obj: FabricObject;
  let label = 'Shape';

  switch (kind) {
    case 'rectangle':
      label = 'Rectangle';
      obj = new Rect({
        left: cx,
        top: cy,
        originX: 'center',
        originY: 'center',
        width: Math.round(unit * 1.2),
        height: Math.round(unit * 0.85),
        fill: accentColor,
        stroke: '#18181B',
        strokeWidth: 0,
        rx: 0,
        ry: 0,
      });
      break;
    case 'rounded-rect':
      label = 'Rounded Card';
      obj = new Rect({
        left: cx,
        top: cy,
        originX: 'center',
        originY: 'center',
        width: Math.round(unit * 1.25),
        height: Math.round(unit * 0.85),
        fill: '#F4F4F6',
        stroke: '#D4D4DC',
        strokeWidth: 3,
        rx: 24,
        ry: 24,
      });
      break;
    case 'pill':
      label = 'Capsule Frame';
      obj = new Rect({
        left: cx,
        top: cy,
        originX: 'center',
        originY: 'center',
        width: Math.round(unit * 1.35),
        height: Math.round(unit * 0.48),
        fill: accentColor,
        stroke: '#18181B',
        strokeWidth: 0,
        rx: Math.round(unit * 0.24),
        ry: Math.round(unit * 0.24),
      });
      break;
    case 'circle':
      label = 'Circle';
      obj = new Circle({
        left: cx,
        top: cy,
        originX: 'center',
        originY: 'center',
        radius: Math.round(unit * 0.5),
        fill: accentColor,
        stroke: '#18181B',
        strokeWidth: 0,
      });
      break;
    case 'triangle':
      label = 'Triangle';
      obj = new Triangle({
        left: cx,
        top: cy,
        originX: 'center',
        originY: 'center',
        width: unit,
        height: Math.round(unit * 0.9),
        fill: accentColor,
        stroke: '#18181B',
        strokeWidth: 0,
      });
      break;
    case 'line':
      label = 'Line';
      obj = new Line([-Math.round(unit * 0.8), 0, Math.round(unit * 0.8), 0], {
        left: cx,
        top: cy,
        originX: 'center',
        originY: 'center',
        stroke: '#18181B',
        strokeWidth: 6,
        strokeLineCap: 'round',
      });
      break;
    case 'star':
      label = 'Star';
      obj = new Polygon(buildStarPoints(unit * 0.52, unit * 0.24, 5), {
        left: cx,
        top: cy,
        originX: 'center',
        originY: 'center',
        fill: accentColor,
        stroke: '#18181B',
        strokeWidth: 0,
      });
      break;
    case 'diamond':
      label = 'Diamond';
      obj = new Polygon(buildRegularPolygonPoints(unit * 0.5, 4, -Math.PI / 2), {
        left: cx,
        top: cy,
        originX: 'center',
        originY: 'center',
        fill: accentColor,
        stroke: '#18181B',
        strokeWidth: 0,
      });
      break;
    case 'hexagon':
    default:
      label = 'Hexagon';
      obj = new Polygon(buildRegularPolygonPoints(unit * 0.5, 6, -Math.PI / 6), {
        left: cx,
        top: cy,
        originX: 'center',
        originY: 'center',
        fill: accentColor,
        stroke: '#18181B',
        strokeWidth: 0,
      });
      break;
  }

  ensureObjectMetadata(obj, label);
  return obj;
}

export async function createImageElementFromUrl(
  url: string,
  canvasWidth: number,
  canvasHeight: number,
  name = 'Image'
): Promise<FabricImage> {
  const image = await FabricImage.fromURL(url, { crossOrigin: 'anonymous' });
  const imgW = image.width || 400;
  const imgH = image.height || 400;
  const maxW = canvasWidth * 0.65;
  const maxH = canvasHeight * 0.65;
  const scale = Math.min(maxW / imgW, maxH / imgH, 1);

  image.set({
    left: Math.round(canvasWidth / 2),
    top: Math.round(canvasHeight / 2),
    originX: 'center',
    originY: 'center',
    scaleX: scale,
    scaleY: scale,
  });

  const meta = ensureObjectMetadata(image, name);
  meta.pixoraCropPreset = 'original';
  meta.pixoraImageFit = 'contain';
  meta.pixoraFrameW = Math.round(imgW * scale);
  meta.pixoraFrameH = Math.round(imgH * scale);
  lockImageAspectControls(image);
  return image;
}

/**
 * Fits a FabricImage into an exact target visual frame (targetW x targetH)
 * without stretching or distorting aspect ratio. Uses centered cover-crop by default
 * and optional rounded-corner clipPath when borderRadius > 0.
 */
export function fitImageIntoFrame(
  image: FabricImage,
  targetW: number,
  targetH: number,
  options?: {
    borderRadius?: number;
    fit?: 'cover' | 'contain';
  }
): void {
  const safeTargetW = Math.max(16, targetW);
  const safeTargetH = Math.max(16, targetH);
  const orig = image.getOriginalSize();
  const natW = Math.max(1, orig.width || image.width || 400);
  const natH = Math.max(1, orig.height || image.height || 400);
  const fit = options?.fit === 'contain' ? 'contain' : 'cover';
  const radiusPx = Math.max(0, Number(options?.borderRadius ?? 0));

  if (fit === 'contain') {
    const scale = Math.min(safeTargetW / natW, safeTargetH / natH);
    const localRadius = radiusPx > 0 ? radiusPx / Math.max(0.01, scale) : 0;
    const clipPath =
      localRadius > 0
        ? new Rect({
            width: natW,
            height: natH,
            rx: localRadius,
            ry: localRadius,
            left: 0,
            top: 0,
            originX: 'center',
            originY: 'center',
          })
        : undefined;

    image.set({
      cropX: 0,
      cropY: 0,
      width: natW,
      height: natH,
      scaleX: Math.max(0.02, scale),
      scaleY: Math.max(0.02, scale),
      clipPath,
    });
    const meta = image as PixoraFabricObject;
    meta.pixoraImageFit = 'contain';
    meta.pixoraFrameW = Math.round(safeTargetW);
    meta.pixoraFrameH = Math.round(safeTargetH);
    lockImageAspectControls(image);
    image.setCoords();
    return;
  }

  // Cover-crop: compute centered source rectangle matching target aspect ratio
  const targetRatio = safeTargetW / safeTargetH;
  const sourceRatio = natW / natH;

  let cropW = natW;
  let cropH = natH;
  if (sourceRatio > targetRatio) {
    cropH = natH;
    cropW = Math.max(1, Math.round(natH * targetRatio));
  } else {
    cropW = natW;
    cropH = Math.max(1, Math.round(natW / targetRatio));
  }

  const cropX = Math.max(0, Math.round((natW - cropW) / 2));
  const cropY = Math.max(0, Math.round((natH - cropH) / 2));
  const uniformScale = Math.max(0.02, safeTargetW / cropW);

  const localRadius = radiusPx > 0 ? radiusPx / uniformScale : 0;
  const clipPath =
    localRadius > 0
      ? new Rect({
          width: cropW,
          height: cropH,
          rx: localRadius,
          ry: localRadius,
          left: 0,
          top: 0,
          originX: 'center',
          originY: 'center',
        })
      : undefined;

  image.set({
    cropX,
    cropY,
    width: cropW,
    height: cropH,
    scaleX: uniformScale,
    scaleY: uniformScale,
    clipPath,
  });
  const meta = image as PixoraFabricObject;
  meta.pixoraImageFit = 'cover';
  meta.pixoraFrameW = Math.round(safeTargetW);
  meta.pixoraFrameH = Math.round(safeTargetH);
  lockImageAspectControls(image);
  image.setCoords();
}

export function setImageFitMode(image: FabricImage, mode: 'cover' | 'contain'): void {
  const meta = image as PixoraFabricObject;
  const prevCenter = image.getCenterPoint();
  const prevClip = image.clipPath;

  let prevRadiusPx = 0;
  if (prevClip && prevClip instanceof Rect && (prevClip.rx ?? 0) > 0) {
    prevRadiusPx = (prevClip.rx ?? 0) * Math.max(0.01, image.scaleX ?? 1);
  }

  const frameW = Math.max(24, meta.pixoraFrameW || image.getScaledWidth());
  const frameH = Math.max(24, meta.pixoraFrameH || image.getScaledHeight());

  fitImageIntoFrame(image, frameW, frameH, {
    borderRadius: prevRadiusPx,
    fit: mode,
  });
  meta.pixoraCropPreset = 'original';
  image.setPositionByOrigin(prevCenter, 'center', 'center');
  image.setCoords();
}

export async function replaceImageSource(
  image: FabricImage,
  newUrl: string,
  options?: { fit?: 'cover' | 'contain' }
): Promise<void> {
  const meta = image as PixoraFabricObject;
  const prevDisplayedW = Math.max(24, meta.pixoraFrameW || image.getScaledWidth());
  const prevDisplayedH = Math.max(24, meta.pixoraFrameH || image.getScaledHeight());
  const prevCenter = image.getCenterPoint();
  const prevClip = image.clipPath;
  const prevPreset = meta.pixoraCropPreset;
  const nextFit = options?.fit ?? meta.pixoraImageFit ?? 'cover';

  // Estimate displayed corner radius if previous clipPath was a rounded Rect
  let prevRadiusPx = 0;
  if (prevClip && prevClip instanceof Rect && (prevClip.rx ?? 0) > 0) {
    prevRadiusPx = (prevClip.rx ?? 0) * Math.max(0.01, image.scaleX ?? 1);
  }

  await image.setSrc(newUrl, { crossOrigin: 'anonymous' });

  fitImageIntoFrame(image, prevDisplayedW, prevDisplayedH, {
    borderRadius: prevRadiusPx,
    fit: nextFit,
  });

  if (prevPreset === 'circle') {
    const side = Math.min(image.width || 1, image.height || 1);
    image.set({
      clipPath: new Circle({
        radius: side / 2,
        left: 0,
        top: 0,
        originX: 'center',
        originY: 'center',
      }),
    });
  } else {
    meta.pixoraCropPreset = 'original';
  }

  image.setPositionByOrigin(prevCenter, 'center', 'center');
  lockImageAspectControls(image);
  image.setCoords();
}

export function applyImageCropPreset(image: FabricImage, preset: ImageCropPreset): void {
  const orig = image.getOriginalSize();
  const natW = orig.width || image.width || 1;
  const natH = orig.height || image.height || 1;

  const currentCenter = image.getCenterPoint();
  const currentRenderedMax = Math.max(image.getScaledWidth(), image.getScaledHeight());

  let cropW = natW;
  let cropH = natH;
  let clipPath: FabricObject | undefined;

  if (preset === '1:1' || preset === 'circle') {
    const side = Math.min(natW, natH);
    cropW = side;
    cropH = side;
    if (preset === 'circle') {
      clipPath = new Circle({
        radius: side / 2,
        left: 0,
        top: 0,
        originX: 'center',
        originY: 'center',
      });
    }
  } else if (preset === '4:3') {
    const targetRatio = 4 / 3;
    if (natW / natH > targetRatio) {
      cropH = natH;
      cropW = Math.round(natH * targetRatio);
    } else {
      cropW = natW;
      cropH = Math.round(natW / targetRatio);
    }
  } else if (preset === '16:9') {
    const targetRatio = 16 / 9;
    if (natW / natH > targetRatio) {
      cropH = natH;
      cropW = Math.round(natH * targetRatio);
    } else {
      cropW = natW;
      cropH = Math.round(natW / targetRatio);
    }
  }

  const cropX = Math.max(0, Math.round((natW - cropW) / 2));
  const cropY = Math.max(0, Math.round((natH - cropH) / 2));
  const nextScale = currentRenderedMax / Math.max(cropW, cropH);

  image.set({
    cropX,
    cropY,
    width: cropW,
    height: cropH,
    clipPath,
    scaleX: nextScale,
    scaleY: nextScale,
  });

  image.setPositionByOrigin(currentCenter, 'center', 'center');
  const meta = image as PixoraFabricObject;
  meta.pixoraCropPreset = preset;
  meta.pixoraFrameW = Math.round(image.getScaledWidth());
  meta.pixoraFrameH = Math.round(image.getScaledHeight());
  lockImageAspectControls(image);
  image.setCoords();
}

export function buildLinearGradient(
  width: number,
  height: number,
  startColor: string,
  endColor: string,
  angleDeg: number
): Gradient<'linear'> {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  const cx = width / 2;
  const cy = height / 2;
  const halfLen = (Math.abs(width * Math.cos(rad)) + Math.abs(height * Math.sin(rad))) / 2;
  const dx = Math.cos(rad) * halfLen;
  const dy = Math.sin(rad) * halfLen;

  return new Gradient({
    type: 'linear',
    gradientUnits: 'pixels',
    coords: {
      x1: cx - dx,
      y1: cy - dy,
      x2: cx + dx,
      y2: cy + dy,
    },
    colorStops: [
      { offset: 0, color: startColor },
      { offset: 1, color: endColor },
    ],
  });
}

export async function applyCanvasBackground(
  canvas: StaticCanvas,
  background: CanvasBackgroundConfig,
  designWidth: number,
  designHeight: number
): Promise<void> {
  if (background.type === 'image' && background.imageDataUrl) {
    const bgImg = await FabricImage.fromURL(background.imageDataUrl, {
      crossOrigin: 'anonymous',
    });
    const natW = bgImg.width || designWidth;
    const natH = bgImg.height || designHeight;
    const coverScale = Math.max(designWidth / natW, designHeight / natH);
    bgImg.set({
      left: designWidth / 2,
      top: designHeight / 2,
      originX: 'center',
      originY: 'center',
      scaleX: coverScale,
      scaleY: coverScale,
      selectable: false,
      evented: false,
    });
    canvas.backgroundColor = background.color || '#FFFFFF';
    canvas.backgroundImage = bgImg;
  } else if (background.type === 'gradient') {
    canvas.backgroundImage = undefined;
    canvas.backgroundColor = buildLinearGradient(
      designWidth,
      designHeight,
      background.gradientStart,
      background.gradientEnd,
      background.gradientAngle
    );
  } else {
    canvas.backgroundImage = undefined;
    canvas.backgroundColor = background.color || '#FFFFFF';
  }
  canvas.requestRenderAll();
}

export function serializeCanvasState(canvas: Canvas | StaticCanvas): Record<string, unknown> {
  configureFabricDefaults();
  const raw = canvas.toObject([...PIXORA_CUSTOM_PROPS]) as Record<string, unknown>;
  // Background image/gradient is persisted in ProjectDocument.background to avoid doubling storage size
  if ('backgroundImage' in raw) {
    delete raw.backgroundImage;
  }
  return raw;
}

export function getSelectedObjectsList(canvas: Canvas): FabricObject[] {
  const active = canvas.getActiveObject();
  if (!active) return [];
  if (active instanceof ActiveSelection) {
    return active.getObjects();
  }
  return [active];
}

export async function generateThumbnailDataUrl(
  canvasJson: Record<string, unknown>,
  background: CanvasBackgroundConfig,
  designWidth: number,
  designHeight: number
): Promise<string> {
  const maxEdge = 440;
  const scale = Math.min(maxEdge / designWidth, maxEdge / designHeight, 1);
  const outW = Math.max(1, Math.round(designWidth * scale));
  const outH = Math.max(1, Math.round(designHeight * scale));

  const tempCanvas = new StaticCanvas(undefined, {
    width: designWidth,
    height: designHeight,
    enableRetinaScaling: false,
  });

  try {
    await tempCanvas.loadFromJSON(canvasJson);
    await applyCanvasBackground(tempCanvas, background, designWidth, designHeight);
    tempCanvas.renderAll();

    const dataUrl = tempCanvas.toDataURL({
      format: 'jpeg',
      quality: 0.78,
      multiplier: outW / designWidth,
      enableRetinaScaling: false,
    });
    return dataUrl;
  } finally {
    await tempCanvas.dispose();
  }
}

export interface ExportResult {
  dataUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
}

/**
 * Renders the design at exact logical dimensions on an isolated offscreen StaticCanvas
 * so exported PNG/JPG images match the selected design preset pixel-for-pixel and never
 * include editor selection borders, handles, or viewport zoom distortion.
 */
export async function renderDesignForExport(params: {
  canvasJson: Record<string, unknown>;
  background: CanvasBackgroundConfig;
  width: number;
  height: number;
  format: ExportFormat;
  quality?: number;
  includeAttribution?: boolean;
}): Promise<ExportResult> {
  const {
    canvasJson,
    background,
    width,
    height,
    format,
    quality = 0.92,
    includeAttribution = false,
  } = params;

  const offscreen = new StaticCanvas(undefined, {
    width,
    height,
    enableRetinaScaling: false,
  });

  try {
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      await document.fonts.ready;
    }

    await offscreen.loadFromJSON(canvasJson);
    await applyCanvasBackground(offscreen, background, width, height);

    // Ensure JPG always has an opaque backdrop rather than rendering black
    if (format === 'jpeg' && (!offscreen.backgroundColor || offscreen.backgroundColor === 'transparent')) {
      offscreen.backgroundColor = '#FFFFFF';
    }

    // Optional subtle user-controlled attribution footer (never forced on Pro)
    if (includeAttribution) {
      const fontSize = Math.max(12, Math.min(20, Math.round(Math.min(width, height) * 0.016)));
      const padX = Math.round(fontSize * 0.85);
      const padY = Math.round(fontSize * 0.45);
      const labelText = 'Created with PIXORA STUDIO';
      const approxWidth = Math.round(labelText.length * fontSize * 0.56) + padX * 2;
      const boxHeight = fontSize + padY * 2;
      const margin = Math.max(14, Math.round(Math.min(width, height) * 0.018));

      const badgeBg = new Rect({
        left: width - approxWidth - margin,
        top: height - boxHeight - margin,
        width: approxWidth,
        height: boxHeight,
        rx: Math.round(boxHeight / 2),
        ry: Math.round(boxHeight / 2),
        fill: 'rgba(24, 24, 27, 0.72)',
        selectable: false,
        evented: false,
      });

      const badgeText = new Textbox(labelText, {
        left: width - approxWidth - margin + padX,
        top: height - boxHeight - margin + padY,
        width: approxWidth - padX * 2,
        fontSize,
        fontFamily: 'Plus Jakarta Sans',
        fontWeight: '500',
        fill: '#FAFAFA',
        textAlign: 'center',
        selectable: false,
        evented: false,
      });

      offscreen.add(badgeBg, badgeText);
    }

    offscreen.renderAll();

    if (offscreen.getWidth() !== width || offscreen.getHeight() !== height) {
      throw new Error(`Export dimension mismatch: expected ${width}×${height} px.`);
    }

    const dataUrl = offscreen.toDataURL({
      format,
      quality: format === 'jpeg' ? quality : 1,
      multiplier: 1,
      enableRetinaScaling: false,
    });

    if (!dataUrl || !dataUrl.startsWith('data:image/')) {
      throw new Error('Canvas export returned empty image data.');
    }

    const base64Part = dataUrl.split(',')[1] ?? '';
    const sizeBytes = Math.round((base64Part.length * 3) / 4);

    return { dataUrl, width, height, sizeBytes };
  } finally {
    await offscreen.dispose();
  }
}

export function dataUrlToFile(dataUrl: string, fileName: string): File | null {
  try {
    const [header, base64] = dataUrl.split(',');
    const mimeMatch = header?.match(/data:(.*?);base64/);
    const mime = mimeMatch?.[1] || 'image/png';
    const binary = atob(base64 || '');
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new File([bytes], fileName, { type: mime });
  } catch {
    return null;
  }
}

export function triggerImageDownload(dataUrl: string, fileName: string): void {
  const anchor = document.createElement('a');
  anchor.href = dataUrl;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

export function sanitizeFileName(title: string, format: ExportFormat): string {
  const clean = title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const base = clean || 'pixora-design';
  const ext = format === 'jpeg' ? 'jpg' : 'png';
  return `${base}.${ext}`;
}
