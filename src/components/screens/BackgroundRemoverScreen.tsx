import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Camera,
  Download,
  Eraser,
  FolderPlus,
  Info,
  Loader2,
  Paintbrush,
  Pipette,
  RotateCcw,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { calculateAspectRatio } from '../../data/presets';
import { buildProjectDocumentFromGeneratedImage } from '../../lib/editor/aiCanvasEngine';
import {
  loadImageForBackgroundRemoval,
  paintBrushOnMask,
  processLocalBackgroundRemoval,
  type CutoutResult,
  type LoadedRasterSource,
  type RGBColor,
} from '../../lib/editor/backgroundRemover';
import { formatBytes, generateId } from '../../lib/storage';

type ToolMode = 'auto' | 'pick-color' | 'erase' | 'restore';
type PreviewBackdrop = 'checker' | 'white' | 'dark' | 'violet';

export function BackgroundRemoverScreen() {
  const { addImageAsset, createProjectFromDocument, openProjectInEditor, pushToast } =
    useWorkspace();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const manualMaskRef = useRef<Uint8Array | null>(null);
  const isPaintingRef = useRef(false);

  const [sourceName, setSourceName] = useState('');
  const [source, setSource] = useState<LoadedRasterSource | null>(null);
  const [cutout, setCutout] = useState<CutoutResult | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const [toolMode, setToolMode] = useState<ToolMode>('auto');
  const [tolerance, setTolerance] = useState(28);
  const [softness, setSoftness] = useState(10);
  const [contiguous, setContiguous] = useState(true);
  const [brushSize, setBrushSize] = useState(24);
  const [pickedColors, setPickedColors] = useState<RGBColor[]>([]);
  const [seedPoints, setSeedPoints] = useState<Array<{ x: number; y: number }>>([]);
  const [maskRevision, setMaskRevision] = useState(0);

  const [compareSplit, setCompareSplit] = useState(50);
  const [showSplitCompare, setShowSplitCompare] = useState(true);
  const [previewBackdrop, setPreviewBackdrop] = useState<PreviewBackdrop>('checker');
  const [isOpeningEditor, setIsOpeningEditor] = useState(false);

  const runCutout = useCallback(
    (
      src: LoadedRasterSource,
      opts: {
        tol: number;
        soft: number;
        contig: boolean;
        colors: RGBColor[];
        points: Array<{ x: number; y: number }>;
      }
    ) => {
      try {
        const res = processLocalBackgroundRemoval(
          src,
          {
            tolerance: opts.tol,
            softness: opts.soft,
            contiguous: opts.contig,
            seedColors: opts.colors,
            seedPoints: opts.points,
          },
          manualMaskRef.current
        );
        setCutout(res);
      } catch (err) {
        pushToast({
          title: 'Background removal error',
          description: err instanceof Error ? err.message : 'Unable to process this image.',
          tone: 'warning',
        });
      }
    },
    [pushToast]
  );

  // Recompute cutout cleanly whenever sliders or mask update
  useEffect(() => {
    if (!source) return;
    const timer = window.setTimeout(() => {
      runCutout(source, {
        tol: tolerance,
        soft: softness,
        contig: contiguous,
        colors: pickedColors,
        points: seedPoints,
      });
    }, 35);
    return () => window.clearTimeout(timer);
  }, [source, tolerance, softness, contiguous, pickedColors, seedPoints, maskRevision, runCutout]);

  const handleSelectFile = async (file: File | undefined) => {
    if (!file) return;
    setIsProcessing(true);
    try {
      const loaded = await loadImageForBackgroundRemoval(file, 1400);
      manualMaskRef.current = new Uint8Array(loaded.width * loaded.height);
      setSourceName(file.name.replace(/\.[^/.]+$/, '') || 'cutout-photo');
      setSource(loaded);
      setPickedColors([]);
      setSeedPoints([]);
      setTolerance(28);
      setSoftness(10);
      setContiguous(true);
      setToolMode('auto');
      setMaskRevision((r) => r + 1);
      pushToast({
        title: 'Background cutout generated locally',
        description: 'Adjust tolerance, click backdrop areas, or refine with Erase/Restore.',
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Could not load image',
        description: err instanceof Error ? err.message : 'Please choose a JPG, PNG, or WebP file.',
        tone: 'warning',
      });
    } finally {
      setIsProcessing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (cameraInputRef.current) cameraInputRef.current.value = '';
    }
  };

  const mapPointerToImageCoords = (clientX: number, clientY: number): { x: number; y: number } | null => {
    if (!source || !previewContainerRef.current) return null;
    const imgEl = previewContainerRef.current.querySelector('img[data-cutout-img="true"]');
    if (!imgEl) return null;
    const rect = imgEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const relX = (clientX - rect.left) / rect.width;
    const relY = (clientY - rect.top) / rect.height;
    if (relX < 0 || relX > 1 || relY < 0 || relY > 1) return null;
    return {
      x: Math.round(relX * (source.width - 1)),
      y: Math.round(relY * (source.height - 1)),
    };
  };

  const handleCanvasPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!source) return;
    const coords = mapPointerToImageCoords(event.clientX, event.clientY);
    if (!coords) return;

    if (toolMode === 'pick-color') {
      const idx = (coords.y * source.width + coords.x) * 4;
      const color: RGBColor = {
        r: source.rgba[idx],
        g: source.rgba[idx + 1],
        b: source.rgba[idx + 2],
      };
      setPickedColors((prev) => [...prev.slice(-4), color]);
      setSeedPoints((prev) => [...prev.slice(-6), coords]);
      pushToast({
        title: 'Background color sampled',
        description: `RGB(${color.r}, ${color.g}, ${color.b}) added to cutout target.`,
        tone: 'neutral',
      });
      return;
    }

    if (toolMode === 'erase' || toolMode === 'restore') {
      if (!manualMaskRef.current) {
        manualMaskRef.current = new Uint8Array(source.width * source.height);
      }
      isPaintingRef.current = true;
      const scaledRadius = Math.max(4, Math.round((brushSize / 500) * Math.max(source.width, source.height)));
      paintBrushOnMask({
        mask: manualMaskRef.current,
        width: source.width,
        height: source.height,
        cx: coords.x,
        cy: coords.y,
        radius: scaledRadius,
        value: toolMode === 'erase' ? 1 : 2,
      });
      setMaskRevision((r) => r + 1);
    }
  };

  const handleCanvasPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isPaintingRef.current || !source || !manualMaskRef.current) return;
    if (toolMode !== 'erase' && toolMode !== 'restore') return;
    const coords = mapPointerToImageCoords(event.clientX, event.clientY);
    if (!coords) return;
    const scaledRadius = Math.max(4, Math.round((brushSize / 500) * Math.max(source.width, source.height)));
    paintBrushOnMask({
      mask: manualMaskRef.current,
      width: source.width,
      height: source.height,
      cx: coords.x,
      cy: coords.y,
      radius: scaledRadius,
      value: toolMode === 'erase' ? 1 : 2,
    });
  };

  const handleCanvasPointerUp = () => {
    if (isPaintingRef.current) {
      isPaintingRef.current = false;
      setMaskRevision((r) => r + 1);
    }
  };

  const handleResetAdjustments = () => {
    if (!source) return;
    manualMaskRef.current = new Uint8Array(source.width * source.height);
    setPickedColors([]);
    setSeedPoints([]);
    setTolerance(28);
    setSoftness(10);
    setContiguous(true);
    setToolMode('auto');
    setMaskRevision((r) => r + 1);
  };

  const handleDownloadPng = () => {
    if (!cutout) return;
    const link = document.createElement('a');
    link.href = cutout.pngDataUrl;
    link.download = `${sourceName || 'pixora-cutout'}-transparent.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleSaveToLibrary = () => {
    if (!cutout) return;
    addImageAsset({
      name: `${sourceName || 'Cutout'} (No BG)`,
      category: 'uploaded',
      dataUrl: cutout.pngDataUrl,
      width: cutout.width,
      height: cutout.height,
      sizeBytes: cutout.sizeBytes,
      mimeType: 'image/png',
    });
  };

  const handleOpenInEditor = async () => {
    if (!cutout || isOpeningEditor) return;
    setIsOpeningEditor(true);
    try {
      const projectId = generateId('proj');
      const canvasW = Math.max(1080, cutout.width);
      const canvasH = Math.max(1080, cutout.height);
      const built = await buildProjectDocumentFromGeneratedImage({
        projectId,
        imageDataUrl: cutout.pngDataUrl,
        width: canvasW,
        height: canvasH,
        layerName: `${sourceName || 'Cutout'} (Transparent)`,
      });
      const created = await createProjectFromDocument({
        projectId,
        title: `${sourceName || 'Product Cutout'} Design`,
        formatId: 'instagram-post',
        formatLabel: 'Instagram Post',
        width: canvasW,
        height: canvasH,
        aspectRatio: calculateAspectRatio(canvasW, canvasH),
        backdropColor: '#FFFFFF',
        thumbnailDataUrl: built.thumbnailDataUrl,
        document: built.document,
      });
      if (created) {
        openProjectInEditor(created.id);
      }
    } catch (err) {
      pushToast({
        title: 'Could not open cutout in editor',
        description: err instanceof Error ? err.message : 'Please try again.',
        tone: 'warning',
      });
    } finally {
      setIsOpeningEditor(false);
    }
  };

  const backdropStyle: React.CSSProperties =
    previewBackdrop === 'checker'
      ? {
          backgroundImage:
            'linear-gradient(45deg, #e5e7eb 25%, transparent 25%), linear-gradient(-45deg, #e5e7eb 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e5e7eb 75%), linear-gradient(-45deg, transparent 75%, #e5e7eb 75%)',
          backgroundSize: '18px 18px',
          backgroundPosition: '0 0, 0 9px, 9px -9px, -9px 0px',
          backgroundColor: '#ffffff',
        }
      : previewBackdrop === 'white'
        ? { backgroundColor: '#FFFFFF' }
        : previewBackdrop === 'dark'
          ? { backgroundColor: '#18181B' }
          : { backgroundColor: '#6D28D9' };

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 border-b border-[#E4E4E8] pb-5 sm:flex-row sm:items-end dark:border-[#272732]">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#18181B] sm:text-3xl dark:text-[#F4F4F5]">
            Background Remover
          </h1>
          <p className="mt-1 text-sm text-[#52525B] dark:text-[#B4B4C0]">
            Remove image backgrounds 100% locally in your browser with real alpha transparency, before/after preview, and PNG export.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#6D28D9] px-4 text-xs font-medium text-white hover:bg-[#5B21B6] dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
          >
            <Upload className="h-3.5 w-3.5" />
            {source ? 'Upload New Photo' : 'Upload Photo'}
          </button>
          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#E4E4E8] bg-white px-3.5 text-xs font-medium text-[#18181B] hover:bg-[#F4F4F6] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#F4F4F5]"
          >
            <Camera className="h-3.5 w-3.5" />
            Camera
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => void handleSelectFile(e.target.files?.[0])}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => void handleSelectFile(e.target.files?.[0])}
          />
        </div>
      </header>

      {/* Honest Free/Local Capability Disclosure */}
      <div className="flex items-start gap-2.5 rounded-xl border border-[#E4E4E8] bg-white px-4 py-3 text-xs text-[#52525B] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#B4B4C0]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#6D28D9] dark:text-[#A78BFA]" />
        <p className="leading-relaxed">
          <strong className="font-medium text-[#18181B] dark:text-[#F4F4F5]">
            100% Free Local Processing:
          </strong>{' '}
          Runs directly on your device without external paid APIs or heavy model downloads (safe on 4 GB RAM phones). Works best on clean studio, wall, paper, or contrasting backgrounds. For complex cluttered photos, use <strong>Pick Background</strong> and the <strong>Erase / Restore</strong> brushes to refine edges.
        </p>
      </div>

      {!source ? (
        <div className="rounded-xl border border-dashed border-[#D4D4DC] bg-white p-10 text-center dark:border-[#363645] dark:bg-[#15151B]">
          {isProcessing ? (
            <div className="flex flex-col items-center gap-3">
              <Loader2 className="h-7 w-7 animate-spin text-[#6D28D9]" />
              <p className="text-sm font-medium text-[#18181B] dark:text-[#F4F4F5]">
                Analyzing edges locally...
              </p>
            </div>
          ) : (
            <div className="mx-auto max-w-md space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#F5F3FF] text-[#6D28D9] dark:bg-[#7C3AED]/15 dark:text-[#C4B5FD]">
                <Eraser className="h-6 w-6" />
              </div>
              <div>
                <h2 className="font-display text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                  Upload a product photo, logo, or portrait
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
                  PIXORA automatically samples the outer backdrop, removes matching background pixels with feathered transparency, and lets you inspect Before/After before saving.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#6D28D9] px-5 text-xs font-medium text-white hover:bg-[#5B21B6]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Choose Image (JPG / PNG / WebP)
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Preview Stage */}
          <section className="space-y-3 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4E4E8] bg-white px-4 py-2.5 text-xs dark:border-[#272732] dark:bg-[#15151B]">
              <div className="flex items-center gap-2">
                <span className="font-medium text-[#18181B] dark:text-[#F4F4F5]">Preview:</span>
                {(['checker', 'white', 'dark', 'violet'] as PreviewBackdrop[]).map((bg) => (
                  <button
                    key={bg}
                    type="button"
                    onClick={() => setPreviewBackdrop(bg)}
                    className={`rounded-md border px-2 py-1 text-[11px] capitalize ${
                      previewBackdrop === bg
                        ? 'border-[#6D28D9] bg-[#F5F3FF] font-semibold text-[#5B21B6] dark:border-[#8B5CF6] dark:bg-[#7C3AED]/20 dark:text-[#DDD6FE]'
                        : 'border-[#E4E4E8] text-[#52525B] dark:border-[#272732] dark:text-[#B4B4C0]'
                    }`}
                  >
                    {bg === 'checker' ? 'Transparent' : bg}
                  </button>
                ))}
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs text-[#52525B] dark:text-[#B4B4C0]">
                <input
                  type="checkbox"
                  checked={showSplitCompare}
                  onChange={(e) => setShowSplitCompare(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#6D28D9]"
                />
                Before / After Split
              </label>
            </div>

            <div
              ref={previewContainerRef}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerLeave={handleCanvasPointerUp}
              style={backdropStyle}
              className={`relative flex min-h-[340px] max-h-[540px] select-none items-center justify-center overflow-hidden rounded-xl border border-[#E4E4E8] p-4 dark:border-[#272732] ${
                toolMode === 'pick-color'
                  ? 'cursor-crosshair'
                  : toolMode === 'erase' || toolMode === 'restore'
                    ? 'cursor-cell'
                    : ''
              }`}
            >
              {cutout && (
                <div className="relative inline-flex max-h-[490px] max-w-full items-center justify-center">
                  {/* After (Transparent Cutout) */}
                  <img
                    src={cutout.pngDataUrl}
                    data-cutout-img="true"
                    alt="Background removed preview"
                    draggable={false}
                    className="max-h-[480px] max-w-full object-contain"
                  />

                  {/* Before Overlay Clipped by Split Slider */}
                  {showSplitCompare && toolMode === 'auto' && (
                    <img
                      src={source.originalDataUrl}
                      alt="Original before removal"
                      draggable={false}
                      style={{
                        clipPath: `inset(0 ${100 - compareSplit}% 0 0)`,
                      }}
                      className="pointer-events-none absolute inset-0 h-full w-full object-contain"
                    />
                  )}
                </div>
              )}

              {showSplitCompare && toolMode === 'auto' && (
                <div className="pointer-events-none absolute top-3 left-3 flex gap-2 text-[10px] font-semibold">
                  <span className="rounded bg-black/70 px-2 py-0.5 text-white">BEFORE</span>
                  <span className="rounded bg-[#6D28D9]/90 px-2 py-0.5 text-white">AFTER (PNG)</span>
                </div>
              )}
            </div>

            {showSplitCompare && toolMode === 'auto' && (
              <div className="flex items-center gap-3 rounded-xl border border-[#E4E4E8] bg-white px-4 py-2.5 text-xs dark:border-[#272732] dark:bg-[#15151B]">
                <span className="shrink-0 font-medium text-[#52525B] dark:text-[#B4B4C0]">
                  Before / After
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={compareSplit}
                  onChange={(e) => setCompareSplit(Number(e.target.value))}
                  aria-label="Before and after comparison slider"
                  className="w-full accent-[#6D28D9]"
                />
                <span className="w-9 text-right font-mono-tabular text-[#71717A]">
                  {compareSplit}%
                </span>
              </div>
            )}

            {cutout && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#71717A] dark:text-[#8A8A98]">
                <span>
                  Output: <strong className="text-[#18181B] dark:text-[#F4F4F5]">{cutout.width} × {cutout.height}px</strong> Transparent PNG ({formatBytes(cutout.sizeBytes)})
                </span>
                <span data-testid="bg-removed-pct" className="font-mono-tabular">
                  {cutout.removedPercentage}% transparent pixels
                </span>
              </div>
            )}
          </section>

          {/* Right Controls & Export */}
          <aside className="space-y-4 lg:col-span-4">
            <div className="space-y-4 rounded-xl border border-[#E4E4E8] bg-white p-5 dark:border-[#272732] dark:bg-[#15151B]">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-1.5 font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                  <SlidersHorizontal className="h-4 w-4 text-[#6D28D9]" />
                  Cutout Controls
                </h2>
                <button
                  type="button"
                  onClick={handleResetAdjustments}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#71717A] hover:text-[#18181B] dark:hover:text-[#F4F4F5]"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </button>
              </div>

              {/* Tool Mode Switch */}
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: 'auto' as const, label: 'Auto Cutout', icon: SlidersHorizontal },
                  { id: 'pick-color' as const, label: 'Pick Backdrop', icon: Pipette },
                  { id: 'erase' as const, label: 'Erase Brush', icon: Eraser },
                  { id: 'restore' as const, label: 'Restore Brush', icon: Paintbrush },
                ].map((item) => {
                  const Icon = item.icon;
                  const active = toolMode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setToolMode(item.id)}
                      className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-studio ${
                        active
                          ? 'border-[#6D28D9] bg-[#F5F3FF] text-[#5B21B6] dark:border-[#8B5CF6] dark:bg-[#7C3AED]/15 dark:text-[#DDD6FE]'
                          : 'border-[#E4E4E8] bg-white text-[#52525B] hover:border-[#D4D4DC] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#B4B4C0]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {item.label}
                    </button>
                  );
                })}
              </div>

              {toolMode === 'pick-color' && (
                <p className="rounded-lg bg-[#F5F3FF] px-3 py-2 text-[11px] text-[#5B21B6] dark:bg-[#7C3AED]/15 dark:text-[#DDD6FE]">
                  Click directly on any remaining background area in the preview to remove that color.
                </p>
              )}
              {(toolMode === 'erase' || toolMode === 'restore') && (
                <div className="space-y-1.5 rounded-lg bg-[#FAFAFB] p-3 dark:bg-[#1C1C24]">
                  <div className="flex justify-between text-[11px]">
                    <span className="font-medium text-[#18181B] dark:text-[#F4F4F5]">
                      {toolMode === 'erase' ? 'Erase Brush Size' : 'Restore Brush Size'}
                    </span>
                    <span className="font-mono-tabular text-[#71717A]">{brushSize}px</span>
                  </div>
                  <input
                    type="range"
                    min={8}
                    max={64}
                    value={brushSize}
                    onChange={(e) => setBrushSize(Number(e.target.value))}
                    className="w-full accent-[#6D28D9]"
                  />
                </div>
              )}

              {/* Sliders */}
              <div className="space-y-3 border-t border-[#E4E4E8] pt-3 dark:border-[#272732]">
                <div>
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-[#52525B] dark:text-[#B4B4C0]">
                      Color Tolerance
                    </span>
                    <span className="font-mono-tabular text-[#71717A]">{tolerance}</span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={90}
                    value={tolerance}
                    onChange={(e) => setTolerance(Number(e.target.value))}
                    aria-label="Color tolerance"
                    className="mt-1 w-full accent-[#6D28D9]"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-[#52525B] dark:text-[#B4B4C0]">
                      Edge Softness
                    </span>
                    <span className="font-mono-tabular text-[#71717A]">{softness}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={36}
                    value={softness}
                    onChange={(e) => setSoftness(Number(e.target.value))}
                    aria-label="Edge softness"
                    className="mt-1 w-full accent-[#6D28D9]"
                  />
                </div>

                <label className="flex cursor-pointer items-start gap-2 pt-1 text-xs text-[#52525B] dark:text-[#B4B4C0]">
                  <input
                    type="checkbox"
                    checked={contiguous}
                    onChange={(e) => setContiguous(e.target.checked)}
                    className="mt-0.5 h-3.5 w-3.5 accent-[#6D28D9]"
                  />
                  <span>
                    <strong className="font-medium text-[#18181B] dark:text-[#F4F4F5]">
                      Protect interior subject colors
                    </strong>{' '}
                    (flood-fill from edges only; uncheck to also clear interior holes)
                  </span>
                </label>
              </div>

              {/* Export Actions */}
              <div className="space-y-2 border-t border-[#E4E4E8] pt-4 dark:border-[#272732]">
                <button
                  type="button"
                  disabled={!cutout}
                  onClick={handleDownloadPng}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#6D28D9] px-4 text-xs font-medium text-white hover:bg-[#5B21B6] disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download Transparent PNG
                </button>
                <button
                  type="button"
                  disabled={!cutout}
                  onClick={handleSaveToLibrary}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#E4E4E8] bg-white px-4 text-xs font-medium text-[#18181B] hover:bg-[#F4F4F6] disabled:opacity-50 dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
                >
                  <FolderPlus className="h-3.5 w-3.5" />
                  Save Cutout to Local Library
                </button>
                <button
                  type="button"
                  disabled={!cutout || isOpeningEditor}
                  onClick={() => void handleOpenInEditor()}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#6D28D9]/40 bg-[#F5F3FF] px-4 text-xs font-medium text-[#5B21B6] hover:bg-[#EDE9FE] disabled:opacity-50 dark:border-[#8B5CF6]/40 dark:bg-[#7C3AED]/15 dark:text-[#DDD6FE]"
                >
                  {isOpeningEditor ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Opening Editor...
                    </>
                  ) : (
                    <>
                      Use Cutout in Design Editor
                      <ArrowRight className="h-3.5 w-3.5" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
