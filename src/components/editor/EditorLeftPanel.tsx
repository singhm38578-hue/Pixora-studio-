import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Circle as CircleIcon,
  Copy,
  Diamond,
  Eye,
  EyeOff,
  Hexagon,
  Image as ImageIcon,
  Layers,
  Lock,
  Minus,
  Pencil,
  RotateCcw,
  Square,
  Star,
  Trash2,
  Triangle as TriangleIcon,
  Type,
  Unlock,
  Upload,
} from 'lucide-react';
import { STARTER_TEMPLATES } from '../../data/starterTemplates';
import type {
  BrandKit,
  CanvasBackgroundConfig,
  EditorLayerItem,
  EditorToolTab,
  LibraryAsset,
  ShapeKind,
  StarterTemplate,
} from '../../types/workspace';
import { TemplateArtboard } from '../ui/TemplateArtboard';

interface EditorLeftPanelProps {
  activeTab: EditorToolTab;
  brandKit: BrandKit;
  libraryAssets: LibraryAsset[];
  background: CanvasBackgroundConfig;
  layers: EditorLayerItem[];
  selectedLayerIds: string[];
  onAddText: (variant: 'heading' | 'subheading' | 'body', customFont?: string, color?: string) => void;
  onAddShape: (kind: ShapeKind) => void;
  onUploadImageFile: (file: File) => void;
  onOpenUploadPhotoModal?: () => void;
  onInsertImageUrl: (url: string, name: string) => void;
  onUpdateBackground: (next: CanvasBackgroundConfig) => void;
  onUploadBackgroundFile: (file: File) => void;
  onResetBackground: () => void;
  onApplyTemplate: (template: StarterTemplate) => void;
  onSelectLayer: (id: string) => void;
  onRenameLayer: (id: string, nextName: string) => void;
  onToggleLayerVisible: (id: string) => void;
  onToggleLayerLock: (id: string) => void;
  onBringLayerForward: (id: string) => void;
  onSendLayerBackward: (id: string) => void;
  onDuplicateLayer: (id: string) => void;
  onDeleteLayer: (id: string) => void;
}

const SOLID_BG_SWATCHES = [
  '#FFFFFF',
  '#FAF9F6',
  '#F4F4F6',
  '#EFEAF8',
  '#E4E4E8',
  '#18181B',
  '#14141A',
  '#0F172A',
  '#6D28D9',
  '#1E293B',
  '#27272A',
  '#0F766E',
];

const GRADIENT_PRESETS: Array<{ label: string; start: string; end: string; angle: number }> = [
  { label: 'Soft Mist', start: '#FFFFFF', end: '#ECEBF5', angle: 135 },
  { label: 'Studio Violet', start: '#F5F3FF', end: '#DDD6FE', angle: 135 },
  { label: 'Warm Alabaster', start: '#FAF8F5', end: '#E7E2D8', angle: 150 },
  { label: 'Obsidian', start: '#18181B', end: '#2E2A3B', angle: 135 },
  { label: 'Deep Indigo', start: '#1E1B4B', end: '#6D28D9', angle: 125 },
  { label: 'Slate Dusk', start: '#0F172A', end: '#334155', angle: 160 },
];

const SHAPE_OPTIONS: Array<{
  kind: ShapeKind;
  label: string;
  icon: typeof Square;
}> = [
  { kind: 'rectangle', label: 'Rectangle', icon: Square },
  { kind: 'rounded-rect', label: 'Rounded Card', icon: Square },
  { kind: 'circle', label: 'Circle', icon: CircleIcon },
  { kind: 'triangle', label: 'Triangle', icon: TriangleIcon },
  { kind: 'line', label: 'Line', icon: Minus },
  { kind: 'star', label: 'Star', icon: Star },
  { kind: 'diamond', label: 'Diamond', icon: Diamond },
  { kind: 'hexagon', label: 'Hexagon', icon: Hexagon },
  { kind: 'pill', label: 'Capsule', icon: Square },
];

export function EditorLeftPanel({
  activeTab,
  brandKit,
  libraryAssets,
  background,
  layers,
  selectedLayerIds,
  onAddText,
  onAddShape,
  onUploadImageFile,
  onOpenUploadPhotoModal,
  onInsertImageUrl,
  onUpdateBackground,
  onUploadBackgroundFile,
  onResetBackground,
  onApplyTemplate,
  onSelectLayer,
  onRenameLayer,
  onToggleLayerVisible,
  onToggleLayerLock,
  onBringLayerForward,
  onSendLayerBackward,
  onDuplicateLayer,
  onDeleteLayer,
}: EditorLeftPanelProps) {
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const bgImageInputRef = useRef<HTMLInputElement | null>(null);

  const [renamingLayerId, setRenamingLayerId] = useState<string | null>(null);
  const [layerNameDraft, setLayerNameDraft] = useState('');

  const imageAssets = libraryAssets.filter(
    (asset) => asset.kind === 'image' && Boolean(asset.dataUrl)
  );

  const commitLayerRename = (id: string) => {
    if (layerNameDraft.trim()) {
      onRenameLayer(id, layerNameDraft.trim());
    }
    setRenamingLayerId(null);
  };

  if (activeTab === 'text') {
    return (
      <div className="space-y-4">
        <div>
          <h2 className="font-display text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
            Add Text
          </h2>
          <p className="mt-0.5 text-[11px] text-[#71717A] dark:text-[#8A8A98]">
            Double-click any text on the canvas to edit directly.
          </p>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => onAddText('heading')}
            className="flex w-full items-center justify-between rounded-lg border border-[#E4E4E8] bg-white px-3.5 py-3 text-left transition-studio hover:border-[#6D28D9]/50 dark:border-[#272732] dark:bg-[#1C1C24] dark:hover:border-[#8B5CF6]/50"
          >
            <span className="font-display text-base font-bold text-[#18181B] dark:text-[#F4F4F5]">
              Add Heading
            </span>
            <Type className="h-4 w-4 text-[#71717A] dark:text-[#8A8A98]" />
          </button>

          <button
            type="button"
            onClick={() => onAddText('subheading')}
            className="flex w-full items-center justify-between rounded-lg border border-[#E4E4E8] bg-white px-3.5 py-2.5 text-left transition-studio hover:border-[#6D28D9]/50 dark:border-[#272732] dark:bg-[#1C1C24] dark:hover:border-[#8B5CF6]/50"
          >
            <span className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              Add Subheading
            </span>
            <Type className="h-3.5 w-3.5 text-[#71717A] dark:text-[#8A8A98]" />
          </button>

          <button
            type="button"
            onClick={() => onAddText('body')}
            className="flex w-full items-center justify-between rounded-lg border border-[#E4E4E8] bg-white px-3.5 py-2.5 text-left transition-studio hover:border-[#6D28D9]/50 dark:border-[#272732] dark:bg-[#1C1C24] dark:hover:border-[#8B5CF6]/50"
          >
            <span className="text-xs font-normal text-[#52525B] dark:text-[#B4B4C0]">
              Add Body Text
            </span>
            <Type className="h-3.5 w-3.5 text-[#71717A] dark:text-[#8A8A98]" />
          </button>
        </div>

        {brandKit.updatedAt && (
          <div className="space-y-2 border-t border-[#E4E4E8] pt-4 dark:border-[#272732]">
            <p className="text-[11px] font-medium text-[#71717A] dark:text-[#8A8A98]">
              From Brand Workspace
            </p>
            <button
              type="button"
              onClick={() =>
                onAddText('heading', brandKit.headingFont, brandKit.secondaryColor)
              }
              className="flex w-full flex-col rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] px-3 py-2 text-left transition-studio hover:border-[#6D28D9]/50 dark:border-[#272732] dark:bg-[#1C1C24]"
            >
              <span
                style={{ fontFamily: `"${brandKit.headingFont}", sans-serif` }}
                className="text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]"
              >
                {brandKit.brandName || 'Brand Heading'}
              </span>
              <span className="text-[10px] text-[#71717A] dark:text-[#8A8A98]">
                {brandKit.headingFont}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onAddText('body', brandKit.bodyFont, brandKit.secondaryColor)}
              className="flex w-full flex-col rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] px-3 py-2 text-left transition-studio hover:border-[#6D28D9]/50 dark:border-[#272732] dark:bg-[#1C1C24]"
            >
              <span
                style={{ fontFamily: `"${brandKit.bodyFont}", sans-serif` }}
                className="text-xs text-[#18181B] dark:text-[#F4F4F5]"
              >
                Brand Body Copy
              </span>
              <span className="text-[10px] text-[#71717A] dark:text-[#8A8A98]">
                {brandKit.bodyFont}
              </span>
            </button>
          </div>
        )}
      </div>
    );
  }

  if (activeTab === 'shapes') {
    return (
      <div className="space-y-4">
        <div>
          <h2 className="font-display text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
            Shapes & Decorative Forms
          </h2>
          <p className="mt-0.5 text-[11px] text-[#71717A] dark:text-[#8A8A98]">
            Click any shape to place it on the canvas.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {SHAPE_OPTIONS.map((shape) => {
            const Icon = shape.icon;
            return (
              <button
                key={shape.kind}
                type="button"
                onClick={() => onAddShape(shape.kind)}
                className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-[#E4E4E8] bg-white px-2 py-3 text-center transition-studio hover:border-[#6D28D9]/50 dark:border-[#272732] dark:bg-[#1C1C24] dark:hover:border-[#8B5CF6]/50"
              >
                <Icon
                  className={`h-5 w-5 text-[#52525B] dark:text-[#B4B4C0] ${
                    shape.kind === 'rounded-rect' ? 'rounded-sm' : ''
                  }`}
                />
                <span className="text-[11px] font-medium text-[#18181B] dark:text-[#F4F4F5]">
                  {shape.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (activeTab === 'images') {
    return (
      <div className="space-y-4">
        <div>
          <h2 className="font-display text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
            Images
          </h2>
          <p className="mt-0.5 text-[11px] text-[#71717A] dark:text-[#8A8A98]">
            Upload JPG, JPEG, PNG, or WebP from Gallery or Camera with live preview (up to 10 MB).
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (onOpenUploadPhotoModal) {
              onOpenUploadPhotoModal();
            } else {
              imageInputRef.current?.click();
            }
          }}
          className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[#6D28D9] px-3.5 py-2.5 text-xs font-medium text-white transition-studio hover:bg-[#5B21B6] dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
        >
          <Upload className="h-3.5 w-3.5" />
          Upload Your Photo
        </button>

        <input
          ref={imageInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onUploadImageFile(file);
            event.target.value = '';
          }}
        />

        {brandKit.logoDataUrl && (
          <div className="space-y-2 border-t border-[#E4E4E8] pt-3 dark:border-[#272732]">
            <p className="text-[11px] font-medium text-[#71717A] dark:text-[#8A8A98]">
              Brand Logo
            </p>
            <button
              type="button"
              onClick={() =>
                onInsertImageUrl(brandKit.logoDataUrl!, brandKit.logoName || 'Brand Logo')
              }
              className="flex w-full items-center gap-2.5 rounded-lg border border-[#E4E4E8] bg-white p-2 text-left transition-studio hover:border-[#6D28D9]/50 dark:border-[#272732] dark:bg-[#1C1C24]"
            >
              <img
                src={brandKit.logoDataUrl}
                alt="Brand logo"
                className="h-9 w-9 shrink-0 rounded object-contain bg-[#FAFAFB] p-1 dark:bg-[#15151B]"
              />
              <span className="truncate text-xs font-medium text-[#18181B] dark:text-[#F4F4F5]">
                {brandKit.logoName || 'Insert Brand Logo'}
              </span>
            </button>
          </div>
        )}

        <div className="space-y-2 border-t border-[#E4E4E8] pt-3 dark:border-[#272732]">
          <p className="text-[11px] font-medium text-[#71717A] dark:text-[#8A8A98]">
            Creative Library ({imageAssets.length})
          </p>
          {imageAssets.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#D4D4DC] p-4 text-center dark:border-[#363645]">
              <ImageIcon className="mx-auto h-4 w-4 text-[#71717A] dark:text-[#8A8A98]" />
              <p className="mt-1.5 text-[11px] text-[#71717A] dark:text-[#8A8A98]">
                Uploaded images are also saved to your Creative Library for quick reuse.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {imageAssets.map((asset) => (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() => onInsertImageUrl(asset.dataUrl!, asset.name)}
                  title={`Add ${asset.name}`}
                  className="group overflow-hidden rounded-lg border border-[#E4E4E8] bg-[#F4F4F6] transition-studio hover:border-[#6D28D9] dark:border-[#272732] dark:bg-[#1C1C24]"
                >
                  <div className="flex h-20 items-center justify-center p-1.5">
                    <img
                      src={asset.dataUrl}
                      alt={asset.name}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                  <p className="truncate border-t border-[#E4E4E8] bg-white px-2 py-1 text-[10px] text-[#52525B] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#B4B4C0]">
                    {asset.name}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (activeTab === 'backgrounds') {
    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
            Background
          </h2>
          <button
            type="button"
            onClick={onResetBackground}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#71717A] hover:text-[#18181B] dark:text-[#8A8A98] dark:hover:text-[#F4F4F5]"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        </div>

        {/* Solid Colors */}
        <div className="space-y-2">
          <p className="text-[11px] font-medium text-[#52525B] dark:text-[#B4B4C0]">
            Solid Color
          </p>
          <div className="grid grid-cols-6 gap-1.5">
            {SOLID_BG_SWATCHES.map((hex) => {
              const active =
                background.type === 'solid' &&
                background.color.toLowerCase() === hex.toLowerCase();
              return (
                <button
                  key={hex}
                  type="button"
                  onClick={() =>
                    onUpdateBackground({
                      ...background,
                      type: 'solid',
                      color: hex,
                      imageDataUrl: null,
                    })
                  }
                  aria-label={`Solid background ${hex}`}
                  className={`h-7 w-full rounded-md border transition-studio ${
                    active
                      ? 'ring-2 ring-[#6D28D9] ring-offset-1 dark:ring-[#8B5CF6]'
                      : 'border-black/15 dark:border-white/15'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              );
            })}
          </div>

          <label className="mt-2 flex items-center justify-between rounded-lg border border-[#E4E4E8] bg-white px-2.5 py-1.5 dark:border-[#272732] dark:bg-[#1C1C24]">
            <span className="text-[11px] text-[#52525B] dark:text-[#B4B4C0]">Custom color</span>
            <div className="flex items-center gap-2">
              <span className="font-mono-tabular text-[11px] text-[#18181B] dark:text-[#F4F4F5]">
                {background.color.toUpperCase()}
              </span>
              <input
                type="color"
                value={background.color}
                onChange={(event) =>
                  onUpdateBackground({
                    ...background,
                    type: 'solid',
                    color: event.target.value.toUpperCase(),
                    imageDataUrl: null,
                  })
                }
                aria-label="Custom solid background color"
                className="h-6 w-6 cursor-pointer border-0 bg-transparent p-0"
              />
            </div>
          </label>
        </div>

        {/* Basic Gradients */}
        <div className="space-y-2 border-t border-[#E4E4E8] pt-4 dark:border-[#272732]">
          <p className="text-[11px] font-medium text-[#52525B] dark:text-[#B4B4C0]">
            Gradients
          </p>
          <div className="grid grid-cols-3 gap-2">
            {GRADIENT_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() =>
                  onUpdateBackground({
                    ...background,
                    type: 'gradient',
                    gradientStart: preset.start,
                    gradientEnd: preset.end,
                    gradientAngle: preset.angle,
                    imageDataUrl: null,
                  })
                }
                title={preset.label}
                aria-label={`Apply ${preset.label} gradient`}
                className="h-10 rounded-lg border border-black/10 transition-studio hover:scale-[1.03] dark:border-white/15"
                style={{
                  backgroundImage: `linear-gradient(${preset.angle}deg, ${preset.start}, ${preset.end})`,
                }}
              />
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <label className="flex items-center justify-between rounded-lg border border-[#E4E4E8] bg-white px-2 py-1.5 dark:border-[#272732] dark:bg-[#1C1C24]">
              <span className="text-[10px] text-[#71717A]">Start</span>
              <input
                type="color"
                value={background.gradientStart}
                onChange={(event) =>
                  onUpdateBackground({
                    ...background,
                    type: 'gradient',
                    gradientStart: event.target.value.toUpperCase(),
                    imageDataUrl: null,
                  })
                }
                aria-label="Gradient start color"
                className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
              />
            </label>
            <label className="flex items-center justify-between rounded-lg border border-[#E4E4E8] bg-white px-2 py-1.5 dark:border-[#272732] dark:bg-[#1C1C24]">
              <span className="text-[10px] text-[#71717A]">End</span>
              <input
                type="color"
                value={background.gradientEnd}
                onChange={(event) =>
                  onUpdateBackground({
                    ...background,
                    type: 'gradient',
                    gradientEnd: event.target.value.toUpperCase(),
                    imageDataUrl: null,
                  })
                }
                aria-label="Gradient end color"
                className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
              />
            </label>
          </div>
        </div>

        {/* Upload Background Image */}
        <div className="space-y-2 border-t border-[#E4E4E8] pt-4 dark:border-[#272732]">
          <p className="text-[11px] font-medium text-[#52525B] dark:text-[#B4B4C0]">
            Background Image
          </p>
          <button
            type="button"
            onClick={() => bgImageInputRef.current?.click()}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#E4E4E8] bg-white px-3 py-2 text-xs font-medium text-[#18181B] transition-studio hover:bg-[#F4F4F6] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5] dark:hover:bg-[#24242F]"
          >
            <Upload className="h-3.5 w-3.5" />
            Upload Background Image
          </button>
          <input
            ref={bgImageInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) onUploadBackgroundFile(file);
              event.target.value = '';
            }}
          />
          {background.type === 'image' && background.imageDataUrl && (
            <p className="text-[11px] text-[#52525B] dark:text-[#B4B4C0]">
              Image background active. Click Reset above to clear.
            </p>
          )}
        </div>
      </div>
    );
  }

  if (activeTab === 'templates') {
    return (
      <div className="space-y-3">
        <div>
          <h2 className="font-display text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
            Sample Starter Templates
          </h2>
          <p className="mt-0.5 text-[11px] text-[#71717A] dark:text-[#8A8A98]">
            Apply editable starter layers onto your current canvas.
          </p>
        </div>

        <div className="space-y-2.5">
          {STARTER_TEMPLATES.map((template) => (
            <button
              key={template.id}
              type="button"
              onClick={() => onApplyTemplate(template)}
              className="group flex w-full items-center gap-3 rounded-lg border border-[#E4E4E8] bg-white p-2 text-left transition-studio hover:border-[#6D28D9]/50 dark:border-[#272732] dark:bg-[#1C1C24] dark:hover:border-[#8B5CF6]/50"
            >
              <div className="h-16 w-14 shrink-0 overflow-hidden rounded bg-[#F4F4F6] dark:bg-[#15151B]">
                <TemplateArtboard
                  template={template}
                  compact
                  fillContainer
                  className="h-full w-full"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-[#18181B] group-hover:text-[#6D28D9] dark:text-[#F4F4F5] dark:group-hover:text-[#C4B5FD]">
                  {template.title}
                </p>
                <p className="mt-0.5 truncate text-[10px] text-[#71717A] dark:text-[#8A8A98]">
                  Sample Starter · {template.formatLabel}
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  // Layers Panel
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
          Layers ({layers.length})
        </h2>
        <span className="text-[10px] text-[#71717A] dark:text-[#8A8A98]">Top to bottom</span>
      </div>

      {layers.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#D4D4DC] p-5 text-center dark:border-[#363645]">
          <Layers className="mx-auto h-4 w-4 text-[#71717A] dark:text-[#8A8A98]" />
          <p className="mt-2 text-xs font-medium text-[#18181B] dark:text-[#F4F4F5]">
            No layers yet
          </p>
          <p className="mt-0.5 text-[11px] text-[#71717A] dark:text-[#8A8A98]">
            Add text, shapes, or images to see and reorder layers here.
          </p>
        </div>
      ) : (
        <div className="space-y-1.5">
          {layers.map((layer, visualIdx) => {
            const isSelected = selectedLayerIds.includes(layer.id);
            const isRenaming = renamingLayerId === layer.id;
            const isTop = visualIdx === 0;
            const isBottom = visualIdx === layers.length - 1;

            return (
              <div
                key={layer.id}
                className={`rounded-lg border p-2 transition-studio ${
                  isSelected
                    ? 'border-[#6D28D9] bg-[#F5F3FF]/60 dark:border-[#8B5CF6] dark:bg-[#7C3AED]/15'
                    : 'border-[#E4E4E8] bg-white hover:border-[#D4D4DC] dark:border-[#272732] dark:bg-[#1C1C24] dark:hover:border-[#363645]'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  {isRenaming ? (
                    <form
                      onSubmit={(event) => {
                        event.preventDefault();
                        commitLayerRename(layer.id);
                      }}
                      className="flex-1"
                    >
                      <input
                        type="text"
                        value={layerNameDraft}
                        onChange={(event) => setLayerNameDraft(event.target.value)}
                        onBlur={() => commitLayerRename(layer.id)}
                        autoFocus
                        aria-label="Layer name"
                        className="w-full rounded border border-[#6D28D9] bg-white px-1.5 py-0.5 text-xs text-[#18181B] dark:bg-[#15151B] dark:text-[#F4F4F5]"
                      />
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSelectLayer(layer.id)}
                      onDoubleClick={() => {
                        setRenamingLayerId(layer.id);
                        setLayerNameDraft(layer.name);
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p
                        className={`truncate text-xs font-medium ${
                          layer.visible
                            ? 'text-[#18181B] dark:text-[#F4F4F5]'
                            : 'text-[#71717A] line-through dark:text-[#8A8A98]'
                        }`}
                      >
                        {layer.name}
                      </p>
                      <p className="text-[10px] capitalize text-[#71717A] dark:text-[#8A8A98]">
                        {layer.type}
                      </p>
                    </button>
                  )}

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleLayerVisible(layer.id)}
                      title={layer.visible ? 'Hide layer' : 'Show layer'}
                      aria-label={layer.visible ? `Hide ${layer.name}` : `Show ${layer.name}`}
                      className="flex h-7 w-7 items-center justify-center rounded text-[#52525B] hover:bg-black/5 dark:text-[#B4B4C0] dark:hover:bg-white/10"
                    >
                      {layer.visible ? (
                        <Eye className="h-3.5 w-3.5" />
                      ) : (
                        <EyeOff className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleLayerLock(layer.id)}
                      title={layer.locked ? 'Unlock layer' : 'Lock layer'}
                      aria-label={layer.locked ? `Unlock ${layer.name}` : `Lock ${layer.name}`}
                      className={`flex h-7 w-7 items-center justify-center rounded hover:bg-black/5 dark:hover:bg-white/10 ${
                        layer.locked
                          ? 'text-[#6D28D9] dark:text-[#C4B5FD]'
                          : 'text-[#52525B] dark:text-[#B4B4C0]'
                      }`}
                    >
                      {layer.locked ? (
                        <Lock className="h-3.5 w-3.5" />
                      ) : (
                        <Unlock className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Secondary quick actions bar */}
                <div className="mt-1.5 flex items-center justify-between border-t border-black/5 pt-1.5 dark:border-white/5">
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      disabled={isTop}
                      onClick={() => onBringLayerForward(layer.id)}
                      title="Bring forward"
                      aria-label={`Bring ${layer.name} forward`}
                      className="flex h-6 w-6 items-center justify-center rounded text-[#52525B] hover:bg-black/5 disabled:opacity-35 dark:text-[#B4B4C0] dark:hover:bg-white/10"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={isBottom}
                      onClick={() => onSendLayerBackward(layer.id)}
                      title="Send backward"
                      aria-label={`Send ${layer.name} backward`}
                      className="flex h-6 w-6 items-center justify-center rounded text-[#52525B] hover:bg-black/5 disabled:opacity-35 dark:text-[#B4B4C0] dark:hover:bg-white/10"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingLayerId(layer.id);
                        setLayerNameDraft(layer.name);
                      }}
                      title="Rename layer"
                      aria-label={`Rename ${layer.name}`}
                      className="flex h-6 w-6 items-center justify-center rounded text-[#52525B] hover:bg-black/5 dark:text-[#B4B4C0] dark:hover:bg-white/10"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateLayer(layer.id)}
                      title="Duplicate layer"
                      aria-label={`Duplicate ${layer.name}`}
                      className="flex h-6 w-6 items-center justify-center rounded text-[#52525B] hover:bg-black/5 dark:text-[#B4B4C0] dark:hover:bg-white/10"
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteLayer(layer.id)}
                    title="Delete layer"
                    aria-label={`Delete ${layer.name}`}
                    className="flex h-6 w-6 items-center justify-center rounded text-[#DC2626] hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
