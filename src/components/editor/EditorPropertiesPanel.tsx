import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Bold,
  Copy,
  Crop,
  Italic,
  Lock,
  Maximize,
  Maximize2,
  Minimize,
  Replace,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import { toSafeHexColor } from '../../lib/editor/fabricHelpers';
import type { ImageCropPreset } from '../../types/workspace';

export interface SelectedElementSnapshot {
  count: number;
  id?: string;
  name?: string;
  type: 'none' | 'text' | 'shape' | 'line' | 'image' | 'multi';
  left: number;
  top: number;
  width: number;
  height: number;
  angle: number;
  opacity: number;
  locked: boolean;
  // Text properties
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: string;
  fontStyle?: string;
  textAlign?: 'left' | 'center' | 'right';
  fill?: string;
  charSpacing?: number;
  textBackgroundColor?: string;
  // Shape properties
  stroke?: string;
  strokeWidth?: number;
  rx?: number;
  isRect?: boolean;
  isImagePlaceholder?: boolean;
  placeholderHint?: string;
  // Image properties
  cropPreset?: ImageCropPreset;
  imageFit?: 'cover' | 'contain';
}

interface EditorPropertiesPanelProps {
  selection: SelectedElementSnapshot;
  designWidth: number;
  designHeight: number;
  aspectRatio: string;
  onUpdateProp: (patch: Record<string, unknown>) => void;
  onUpdateDimensions: (nextW: number, nextH: number) => void;
  onOpenUploadPhotoModal: (mode: 'fill-placeholder' | 'replace-image') => void;
  onSetImageFitMode: (mode: 'cover' | 'contain') => void;
  onApplyCropPreset: (preset: ImageCropPreset) => void;
  onFitImageToCanvas: () => void;
  onAlignSelection: (edge: 'left' | 'center-x' | 'right' | 'top' | 'center-y' | 'bottom') => void;
  onBringForward: () => void;
  onSendBackward: () => void;
  onDuplicate: () => void;
  onToggleLock: () => void;
  onDelete: () => void;
}

const FONT_OPTIONS = [
  { label: 'System Sans', value: 'system-ui, -apple-system, sans-serif' },
  { label: 'Plus Jakarta Sans', value: 'Plus Jakarta Sans, system-ui, sans-serif' },
  { label: 'DM Sans', value: 'DM Sans, system-ui, sans-serif' },
  { label: 'Manrope', value: 'Manrope, system-ui, sans-serif' },
  { label: 'Outfit', value: 'Outfit, system-ui, sans-serif' },
  { label: 'Noto Sans Devanagari (हिन्दी)', value: 'Noto Sans Devanagari, system-ui, sans-serif' },
  { label: 'Georgia (Serif)', value: 'Georgia, serif' },
  { label: 'Playfair Display', value: 'Playfair Display, Georgia, serif' },
  { label: 'Lora', value: 'Lora, Georgia, serif' },
  { label: 'Monospace', value: 'JetBrains Mono, ui-monospace, monospace' },
];

const CROP_PRESETS: Array<{ id: ImageCropPreset; label: string }> = [
  { id: 'original', label: 'Original' },
  { id: '1:1', label: '1:1' },
  { id: '4:3', label: '4:3' },
  { id: '16:9', label: '16:9' },
  { id: 'circle', label: 'Circle' },
];

export function EditorPropertiesPanel({
  selection,
  designWidth,
  designHeight,
  aspectRatio,
  onUpdateProp,
  onUpdateDimensions,
  onOpenUploadPhotoModal,
  onSetImageFitMode,
  onApplyCropPreset,
  onFitImageToCanvas,
  onAlignSelection,
  onBringForward,
  onSendBackward,
  onDuplicate,
  onToggleLock,
  onDelete,
}: EditorPropertiesPanelProps) {

  if (selection.type === 'none') {
    return (
      <div className="space-y-4">
        <div>
          <h2 className="font-display text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
            Canvas Properties
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[#71717A] dark:text-[#8A8A98]">
            Select any element on the canvas to edit its styling, typography, fill, border, crop, or position.
          </p>
        </div>

        <dl className="divide-y divide-[#E4E4E8] border-y border-[#E4E4E8] text-xs dark:divide-[#272732] dark:border-[#272732]">
          <div className="flex items-center justify-between py-2.5">
            <dt className="text-[#71717A] dark:text-[#8A8A98]">Width</dt>
            <dd className="font-mono-tabular font-medium text-[#18181B] dark:text-[#F4F4F5]">
              {designWidth} px
            </dd>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <dt className="text-[#71717A] dark:text-[#8A8A98]">Height</dt>
            <dd className="font-mono-tabular font-medium text-[#18181B] dark:text-[#F4F4F5]">
              {designHeight} px
            </dd>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <dt className="text-[#71717A] dark:text-[#8A8A98]">Aspect ratio</dt>
            <dd className="font-mono-tabular font-medium text-[#18181B] dark:text-[#F4F4F5]">
              {aspectRatio}
            </dd>
          </div>
        </dl>

        <div className="space-y-1.5 text-[11px] text-[#71717A] dark:text-[#8A8A98]">
          <p className="font-medium text-[#52525B] dark:text-[#B4B4C0]">Shortcuts</p>
          <p>Undo / Redo: Ctrl+Z / Ctrl+Shift+Z</p>
          <p>Duplicate: Ctrl+D · Delete: Del</p>
          <p>Save Design: Ctrl+S</p>
        </div>
      </div>
    );
  }

  if (selection.type === 'multi') {
    return (
      <div className="space-y-5">
        <div>
          <h2 className="font-display text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
            Multiple Selection ({selection.count})
          </h2>
          <p className="mt-0.5 text-[11px] text-[#71717A] dark:text-[#8A8A98]">
            Align, duplicate, or remove selected elements together.
          </p>
        </div>

        <div className="space-y-2">
          <p className="text-[11px] font-medium text-[#52525B] dark:text-[#B4B4C0]">
            Align to Canvas
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                ['left', 'Left'],
                ['center-x', 'Center X'],
                ['right', 'Right'],
                ['top', 'Top'],
                ['center-y', 'Middle Y'],
                ['bottom', 'Bottom'],
              ] as const
            ).map(([edge, label]) => (
              <button
                key={edge}
                type="button"
                onClick={() => onAlignSelection(edge)}
                className="rounded-lg border border-[#E4E4E8] bg-white px-2 py-1.5 text-[11px] font-medium text-[#18181B] transition-studio hover:bg-[#F4F4F6] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5] dark:hover:bg-[#24242F]"
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 border-t border-[#E4E4E8] pt-4 dark:border-[#272732]">
          <button
            type="button"
            onClick={onDuplicate}
            className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#E4E4E8] bg-white text-xs font-medium text-[#18181B] hover:bg-[#F4F4F6] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
          >
            <Copy className="h-3.5 w-3.5" />
            Duplicate
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-red-50 text-xs font-medium text-[#DC2626] hover:bg-red-100 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-400"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </button>
        </div>
      </div>
    );
  }

  const isBold = selection.fontWeight === 'bold' || Number(selection.fontWeight) >= 600;
  const isItalic = selection.fontStyle === 'italic';
  const fillColorHex =
    selection.fill && selection.fill !== 'transparent'
      ? toSafeHexColor(selection.fill, '#18181B')
      : '#18181B';
  const strokeColorHex =
    selection.stroke && selection.stroke !== 'transparent'
      ? toSafeHexColor(selection.stroke, '#18181B')
      : '#18181B';
  const textHighlightHex = toSafeHexColor(selection.textBackgroundColor, '#F5F3FF');

  return (
    <div className="space-y-5">
      {/* Header + Quick Actions */}
      <div className="flex items-center justify-between gap-2 border-b border-[#E4E4E8] pb-3 dark:border-[#272732]">
        <div className="min-w-0">
          <p className="text-[10px] capitalize text-[#71717A] dark:text-[#8A8A98]">
            {selection.type} Element
          </p>
          <h2 className="truncate font-display text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
            {selection.name || 'Selected Element'}
          </h2>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={onToggleLock}
            title={selection.locked ? 'Unlock element' : 'Lock element'}
            aria-label={selection.locked ? 'Unlock element' : 'Lock element'}
            className={`flex h-7 w-7 items-center justify-center rounded-md hover:bg-[#F4F4F6] dark:hover:bg-[#24242F] ${
              selection.locked
                ? 'text-[#6D28D9] dark:text-[#C4B5FD]'
                : 'text-[#52525B] dark:text-[#B4B4C0]'
            }`}
          >
            {selection.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={onDuplicate}
            title="Duplicate"
            aria-label="Duplicate element"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#52525B] hover:bg-[#F4F4F6] dark:text-[#B4B4C0] dark:hover:bg-[#24242F]"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            title="Delete"
            aria-label="Delete element"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#DC2626] hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* TEXT PROPERTIES */}
      {selection.type === 'text' && (
        <div className="space-y-3.5">
          <label className="block">
            <span className="text-[11px] font-medium text-[#52525B] dark:text-[#B4B4C0]">
              Text Content
            </span>
            <textarea
              rows={2}
              value={selection.text ?? ''}
              disabled={selection.locked}
              onChange={(event) => onUpdateProp({ text: event.target.value })}
              className="mt-1 w-full rounded-lg border border-[#E4E4E8] bg-white px-2.5 py-1.5 text-xs text-[#18181B] disabled:opacity-60 dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
            />
          </label>

          <label className="block">
            <span className="text-[11px] font-medium text-[#52525B] dark:text-[#B4B4C0]">
              Font Family
            </span>
            <select
              value={selection.fontFamily ?? FONT_OPTIONS[1].value}
              disabled={selection.locked}
              onChange={(event) => onUpdateProp({ fontFamily: event.target.value })}
              className="mt-1 h-9 w-full rounded-lg border border-[#E4E4E8] bg-white px-2.5 text-xs text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
            >
              {FONT_OPTIONS.map((font) => (
                <option key={font.label} value={font.value}>
                  {font.label}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-[11px] font-medium text-[#52525B] dark:text-[#B4B4C0]">
                Size (px)
              </span>
              <input
                type="number"
                min={8}
                max={320}
                value={Math.round(selection.fontSize ?? 32)}
                disabled={selection.locked}
                onChange={(event) => {
                  const val = Number.parseInt(event.target.value, 10);
                  if (Number.isFinite(val) && val >= 8) {
                    onUpdateProp({ fontSize: Math.min(320, val) });
                  }
                }}
                className="mt-1 h-9 w-full rounded-lg border border-[#E4E4E8] bg-white px-2.5 font-mono-tabular text-xs text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
              />
            </label>

            <label className="block">
              <span className="text-[11px] font-medium text-[#52525B] dark:text-[#B4B4C0]">
                Text Color
              </span>
              <div className="mt-1 flex h-9 items-center justify-between rounded-lg border border-[#E4E4E8] bg-white px-2 dark:border-[#272732] dark:bg-[#1C1C24]">
                <span className="font-mono-tabular text-[11px] text-[#18181B] dark:text-[#F4F4F5]">
                  {fillColorHex.toUpperCase()}
                </span>
                <input
                  type="color"
                  value={fillColorHex}
                  disabled={selection.locked}
                  onChange={(event) => onUpdateProp({ fill: event.target.value.toUpperCase() })}
                  aria-label="Text color"
                  className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
                />
              </div>
            </label>
          </div>

          {/* Style & Alignment */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={selection.locked}
                onClick={() => onUpdateProp({ fontWeight: isBold ? '400' : '700' })}
                aria-label="Toggle bold"
                aria-pressed={isBold}
                className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-studio ${
                  isBold
                    ? 'border-[#6D28D9] bg-[#F5F3FF] text-[#5B21B6] dark:border-[#8B5CF6] dark:bg-[#7C3AED]/15 dark:text-[#C4B5FD]'
                    : 'border-[#E4E4E8] bg-white text-[#52525B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#B4B4C0]'
                }`}
              >
                <Bold className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={selection.locked}
                onClick={() => onUpdateProp({ fontStyle: isItalic ? 'normal' : 'italic' })}
                aria-label="Toggle italic"
                aria-pressed={isItalic}
                className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-studio ${
                  isItalic
                    ? 'border-[#6D28D9] bg-[#F5F3FF] text-[#5B21B6] dark:border-[#8B5CF6] dark:bg-[#7C3AED]/15 dark:text-[#C4B5FD]'
                    : 'border-[#E4E4E8] bg-white text-[#52525B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#B4B4C0]'
                }`}
              >
                <Italic className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1">
              {(
                [
                  ['left', AlignLeft],
                  ['center', AlignCenter],
                  ['right', AlignRight],
                ] as const
              ).map(([align, Icon]) => {
                const active = (selection.textAlign ?? 'left') === align;
                return (
                  <button
                    key={align}
                    type="button"
                    disabled={selection.locked}
                    onClick={() => onUpdateProp({ textAlign: align })}
                    aria-label={`Align ${align}`}
                    aria-pressed={active}
                    className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-studio ${
                      active
                        ? 'border-[#6D28D9] bg-[#F5F3FF] text-[#5B21B6] dark:border-[#8B5CF6] dark:bg-[#7C3AED]/15 dark:text-[#C4B5FD]'
                        : 'border-[#E4E4E8] bg-white text-[#52525B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#B4B4C0]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Letter Spacing */}
          <label className="block">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-[#52525B] dark:text-[#B4B4C0]">
                Letter Spacing
              </span>
              <span className="font-mono-tabular text-[#71717A] dark:text-[#8A8A98]">
                {Math.round(selection.charSpacing ?? 0)}
              </span>
            </div>
            <input
              type="range"
              min={-100}
              max={400}
              step={10}
              disabled={selection.locked}
              value={selection.charSpacing ?? 0}
              onChange={(event) => onUpdateProp({ charSpacing: Number(event.target.value) })}
              className="mt-1.5 w-full accent-[#6D28D9]"
            />
          </label>

          {/* Text Background */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[#52525B] dark:text-[#B4B4C0]">
              Text Highlight
            </span>
            <div className="flex items-center gap-1.5">
              {selection.textBackgroundColor ? (
                <button
                  type="button"
                  onClick={() => onUpdateProp({ backgroundColor: '' })}
                  className="text-[11px] text-[#71717A] hover:text-[#18181B] dark:text-[#8A8A98] dark:hover:text-[#F4F4F5]"
                >
                  Clear
                </button>
              ) : null}
              <input
                type="color"
                value={textHighlightHex}
                disabled={selection.locked}
                onChange={(event) =>
                  onUpdateProp({ backgroundColor: event.target.value.toUpperCase() })
                }
                aria-label="Text background color"
                className="h-6 w-6 cursor-pointer rounded border border-[#E4E4E8] bg-transparent p-0 dark:border-[#272732]"
              />
            </div>
          </div>
        </div>
      )}

      {/* SHAPE & LINE PROPERTIES */}
      {(selection.type === 'shape' || selection.type === 'line') && (
        <div className="space-y-3.5">
          {selection.isImagePlaceholder && (
            <div className="space-y-2.5 rounded-lg border border-[#DDD6FE] bg-[#F5F3FF]/70 p-3 dark:border-[#8B5CF6]/35 dark:bg-[#7C3AED]/12">
              <p className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                Customer Photo Frame
              </p>
              <p className="text-[11px] leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
                {selection.placeholderHint || 'Upload from Gallery or Camera with live preview before inserting.'}
              </p>
              <button
                type="button"
                disabled={selection.locked}
                onClick={() => onOpenUploadPhotoModal('fill-placeholder')}
                className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#6D28D9] px-3 text-xs font-medium text-white transition-studio hover:bg-[#5B21B6] disabled:opacity-50 dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload Your Photo
              </button>
            </div>
          )}

          {selection.type === 'shape' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-[#52525B] dark:text-[#B4B4C0]">
                  Fill Color
                </span>
                <button
                  type="button"
                  disabled={selection.locked}
                  onClick={() =>
                    onUpdateProp({
                      fill: selection.fill === 'transparent' ? '#6D28D9' : 'transparent',
                    })
                  }
                  className="text-[11px] text-[#6D28D9] hover:underline dark:text-[#A78BFA]"
                >
                  {selection.fill === 'transparent' ? 'Add fill' : 'No fill'}
                </button>
              </div>
              <div className="flex h-9 items-center justify-between rounded-lg border border-[#E4E4E8] bg-white px-2.5 dark:border-[#272732] dark:bg-[#1C1C24]">
                <span className="font-mono-tabular text-[11px] text-[#18181B] dark:text-[#F4F4F5]">
                  {selection.fill === 'transparent' ? 'TRANSPARENT' : fillColorHex.toUpperCase()}
                </span>
                <input
                  type="color"
                  value={fillColorHex}
                  disabled={selection.locked}
                  onChange={(event) => onUpdateProp({ fill: event.target.value.toUpperCase() })}
                  aria-label="Shape fill color"
                  className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-[11px] font-medium text-[#52525B] dark:text-[#B4B4C0]">
                Border Color
              </span>
              <div className="mt-1 flex h-9 items-center justify-between rounded-lg border border-[#E4E4E8] bg-white px-2 dark:border-[#272732] dark:bg-[#1C1C24]">
                <span className="font-mono-tabular text-[11px] text-[#18181B] dark:text-[#F4F4F5]">
                  {strokeColorHex.toUpperCase()}
                </span>
                <input
                  type="color"
                  value={strokeColorHex}
                  disabled={selection.locked}
                  onChange={(event) => onUpdateProp({ stroke: event.target.value.toUpperCase() })}
                  aria-label="Border color"
                  className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
                />
              </div>
            </label>

            <label className="block">
              <span className="text-[11px] font-medium text-[#52525B] dark:text-[#B4B4C0]">
                Border Width
              </span>
              <input
                type="number"
                min={0}
                max={48}
                disabled={selection.locked}
                value={Math.round(selection.strokeWidth ?? 0)}
                onChange={(event) => {
                  const val = Number.parseInt(event.target.value, 10);
                  if (Number.isFinite(val) && val >= 0) {
                    onUpdateProp({ strokeWidth: Math.min(48, val) });
                  }
                }}
                className="mt-1 h-9 w-full rounded-lg border border-[#E4E4E8] bg-white px-2.5 font-mono-tabular text-xs text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
              />
            </label>
          </div>

          {selection.isRect && (
            <label className="block">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-[#52525B] dark:text-[#B4B4C0]">
                  Corner Radius
                </span>
                <span className="font-mono-tabular text-[#71717A] dark:text-[#8A8A98]">
                  {Math.round(selection.rx ?? 0)} px
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={120}
                disabled={selection.locked}
                value={Math.round(selection.rx ?? 0)}
                onChange={(event) => {
                  const r = Number(event.target.value);
                  onUpdateProp({ rx: r, ry: r });
                }}
                className="mt-1.5 w-full accent-[#6D28D9]"
              />
            </label>
          )}
        </div>
      )}

      {/* IMAGE PROPERTIES */}
      {selection.type === 'image' && (
        <div className="space-y-3.5">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={selection.locked}
              onClick={() => onOpenUploadPhotoModal('replace-image')}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-[#6D28D9] px-2.5 text-xs font-medium text-white transition-studio hover:bg-[#5B21B6] disabled:opacity-50 dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
            >
              <Replace className="h-3.5 w-3.5 shrink-0" />
              <span>Replace Photo</span>
            </button>
            <button
              type="button"
              disabled={selection.locked}
              onClick={onDelete}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 text-xs font-medium text-[#DC2626] transition-studio hover:bg-red-100 disabled:opacity-50 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
            >
              <Trash2 className="h-3.5 w-3.5 shrink-0" />
              <span>Remove</span>
            </button>
          </div>

          {/* Fill Frame vs Fit Inside Controls */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-[#52525B] dark:text-[#B4B4C0]">
              Image Fit &amp; Fill
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={selection.locked}
                onClick={() => onSetImageFitMode('cover')}
                aria-pressed={(selection.imageFit ?? 'cover') === 'cover'}
                className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border px-2 text-[11px] font-medium transition-studio ${
                  (selection.imageFit ?? 'cover') === 'cover'
                    ? 'border-[#6D28D9] bg-[#F5F3FF] text-[#5B21B6] dark:border-[#8B5CF6] dark:bg-[#7C3AED]/15 dark:text-[#C4B5FD]'
                    : 'border-[#E4E4E8] bg-white text-[#52525B] hover:text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#B4B4C0]'
                }`}
              >
                <Maximize className="h-3 w-3 shrink-0" />
                <span>Fill (Cover)</span>
              </button>
              <button
                type="button"
                disabled={selection.locked}
                onClick={() => onSetImageFitMode('contain')}
                aria-pressed={selection.imageFit === 'contain'}
                className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border px-2 text-[11px] font-medium transition-studio ${
                  selection.imageFit === 'contain'
                    ? 'border-[#6D28D9] bg-[#F5F3FF] text-[#5B21B6] dark:border-[#8B5CF6] dark:bg-[#7C3AED]/15 dark:text-[#C4B5FD]'
                    : 'border-[#E4E4E8] bg-white text-[#52525B] hover:text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#B4B4C0]'
                }`}
              >
                <Minimize className="h-3 w-3 shrink-0" />
                <span>Fit (Contain)</span>
              </button>
            </div>
            <button
              type="button"
              disabled={selection.locked}
              onClick={onFitImageToCanvas}
              className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#E4E4E8] bg-white px-2.5 text-[11px] font-medium text-[#18181B] transition-studio hover:bg-[#F4F4F6] disabled:opacity-50 dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
            >
              <Maximize2 className="h-3 w-3 shrink-0" />
              <span>Fill Full Canvas</span>
            </button>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#52525B] dark:text-[#B4B4C0]">
              <Crop className="h-3.5 w-3.5" />
              <span>Crop Aspect</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {CROP_PRESETS.map((crop) => {
                const active = (selection.cropPreset ?? 'original') === crop.id;
                return (
                  <button
                    key={crop.id}
                    type="button"
                    disabled={selection.locked}
                    onClick={() => onApplyCropPreset(crop.id)}
                    className={`min-h-[34px] rounded-lg border px-2 py-1 text-[11px] font-medium transition-studio ${
                      active
                        ? 'border-[#6D28D9] bg-[#F5F3FF] text-[#5B21B6] dark:border-[#8B5CF6] dark:bg-[#7C3AED]/15 dark:text-[#C4B5FD]'
                        : 'border-[#E4E4E8] bg-white text-[#52525B] hover:text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#B4B4C0]'
                    }`}
                  >
                    {crop.label}
                  </button>
                );
              })}
            </div>
            <p className="text-[10px] leading-relaxed text-[#71717A] dark:text-[#8A8A98]">
              Drag corners on canvas to resize proportionally without distortion.
            </p>
          </div>
        </div>
      )}

      {/* UNIVERSAL TRANSFORM, OPACITY & ORDER */}
      <div className="space-y-3.5 border-t border-[#E4E4E8] pt-4 dark:border-[#272732]">
        <label className="block">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium text-[#52525B] dark:text-[#B4B4C0]">Opacity</span>
            <span className="font-mono-tabular text-[#71717A] dark:text-[#8A8A98]">
              {Math.round(selection.opacity * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={5}
            max={100}
            disabled={selection.locked}
            value={Math.round(selection.opacity * 100)}
            onChange={(event) => onUpdateProp({ opacity: Number(event.target.value) / 100 })}
            className="mt-1.5 w-full accent-[#6D28D9]"
          />
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="text-[11px] text-[#71717A] dark:text-[#8A8A98]">X (px)</span>
            <input
              type="number"
              disabled={selection.locked}
              value={Math.round(selection.left)}
              onChange={(event) => {
                const val = Number.parseInt(event.target.value, 10);
                if (Number.isFinite(val)) onUpdateProp({ left: val });
              }}
              className="mt-1 h-8 w-full rounded-lg border border-[#E4E4E8] bg-white px-2 font-mono-tabular text-xs text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
            />
          </label>
          <label className="block">
            <span className="text-[11px] text-[#71717A] dark:text-[#8A8A98]">Y (px)</span>
            <input
              type="number"
              disabled={selection.locked}
              value={Math.round(selection.top)}
              onChange={(event) => {
                const val = Number.parseInt(event.target.value, 10);
                if (Number.isFinite(val)) onUpdateProp({ top: val });
              }}
              className="mt-1 h-8 w-full rounded-lg border border-[#E4E4E8] bg-white px-2 font-mono-tabular text-xs text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
            />
          </label>
          <label className="block">
            <span className="text-[11px] text-[#71717A] dark:text-[#8A8A98]">Width (px)</span>
            <input
              type="number"
              min={8}
              disabled={selection.locked}
              value={Math.max(1, Math.round(selection.width))}
              onChange={(event) => {
                const val = Number.parseInt(event.target.value, 10);
                if (Number.isFinite(val) && val >= 8) {
                  onUpdateDimensions(val, selection.height);
                }
              }}
              className="mt-1 h-8 w-full rounded-lg border border-[#E4E4E8] bg-white px-2 font-mono-tabular text-xs text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
            />
          </label>
          <label className="block">
            <span className="text-[11px] text-[#71717A] dark:text-[#8A8A98]">Height (px)</span>
            <input
              type="number"
              min={4}
              disabled={selection.locked}
              value={Math.max(1, Math.round(selection.height))}
              onChange={(event) => {
                const val = Number.parseInt(event.target.value, 10);
                if (Number.isFinite(val) && val >= 4) {
                  onUpdateDimensions(selection.width, val);
                }
              }}
              className="mt-1 h-8 w-full rounded-lg border border-[#E4E4E8] bg-white px-2 font-mono-tabular text-xs text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
            />
          </label>
        </div>

        <label className="block">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium text-[#52525B] dark:text-[#B4B4C0]">Rotation</span>
            <span className="font-mono-tabular text-[#71717A] dark:text-[#8A8A98]">
              {Math.round(selection.angle)}°
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={360}
            disabled={selection.locked}
            value={((Math.round(selection.angle) % 360) + 360) % 360}
            onChange={(event) => onUpdateProp({ angle: Number(event.target.value) })}
            className="mt-1.5 w-full accent-[#6D28D9]"
          />
        </label>

        {/* Layer Order */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={onBringForward}
            className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-[#E4E4E8] bg-white text-[11px] font-medium text-[#18181B] hover:bg-[#F4F4F6] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
          >
            <ArrowUp className="h-3 w-3" />
            Forward
          </button>
          <button
            type="button"
            onClick={onSendBackward}
            className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-[#E4E4E8] bg-white text-[11px] font-medium text-[#18181B] hover:bg-[#F4F4F6] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
          >
            <ArrowDown className="h-3 w-3" />
            Backward
          </button>
        </div>
      </div>
    </div>
  );
}
