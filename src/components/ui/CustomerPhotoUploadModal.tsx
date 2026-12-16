import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Image as ImageIcon,
  Loader2,
  Maximize,
  Minimize,
  Replace,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { validateImageUploadFile } from '../../lib/editor/fabricHelpers';
import { processImageFile } from '../../lib/storage';

export interface CustomerPhotoSelection {
  name: string;
  dataUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
  mimeType: string;
  fitMode: 'cover' | 'contain';
}

interface CustomerPhotoUploadModalProps {
  open: boolean;
  title?: string;
  subtitle?: string;
  frameAspectRatio?: number;
  initialPhoto?: Omit<CustomerPhotoSelection, 'fitMode'> | null;
  initialFitMode?: 'cover' | 'contain';
  confirmLabel?: string;
  onClose: () => void;
  onConfirm: (selection: CustomerPhotoSelection) => void | Promise<void>;
  onRemove?: () => void;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function CustomerPhotoUploadModal({
  open,
  title = 'Upload Your Photo',
  subtitle = 'Select an image from your gallery or capture a photo with your camera. Preview how it fits before inserting.',
  frameAspectRatio = 1,
  initialPhoto = null,
  initialFitMode = 'cover',
  confirmLabel = 'Insert Photo',
  onClose,
  onConfirm,
  onRemove,
}: CustomerPhotoUploadModalProps) {
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [photo, setPhoto] = useState<Omit<CustomerPhotoSelection, 'fitMode'> | null>(initialPhoto);
  const [fitMode, setFitMode] = useState<'cover' | 'contain'>(initialFitMode);
  const [isReading, setIsReading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setPhoto(initialPhoto);
    setFitMode(initialFitMode);
    setErrorMsg(null);
    setIsReading(false);
    setIsSubmitting(false);

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, initialPhoto, initialFitMode, isSubmitting, onClose]);

  if (!open) return null;

  const safeRatio = Math.max(0.45, Math.min(2.2, frameAspectRatio || 1));

  const handleSelectedFile = async (file: File) => {
    setErrorMsg(null);
    const validation = validateImageUploadFile(file);
    if (!validation.ok) {
      setErrorMsg(validation.error || 'Unsupported image file. Use JPG, PNG, or WebP.');
      return;
    }

    setIsReading(true);
    try {
      const processed = await processImageFile(file, 1400);
      setPhoto({
        name: file.name || 'uploaded-photo.jpg',
        dataUrl: processed.dataUrl,
        width: processed.width,
        height: processed.height,
        sizeBytes: processed.sizeBytes,
        mimeType: processed.mimeType,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load selected photo.');
    } finally {
      setIsReading(false);
    }
  };

  const handleConfirmClick = async () => {
    if (!photo || isSubmitting) return;
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      await onConfirm({
        ...photo,
        fitMode,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not insert photo into design.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="customer-photo-upload-title"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-[#E4E4E8] bg-white shadow-2xl sm:rounded-2xl dark:border-[#272732] dark:bg-[#15151B]"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E4E4E8] px-5 py-4 dark:border-[#272732]">
          <div className="min-w-0">
            <h2
              id="customer-photo-upload-title"
              className="font-display text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]"
            >
              {title}
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
              {subtitle}
            </p>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Close photo upload dialog"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#71717A] transition-studio hover:bg-[#F4F4F6] hover:text-[#18181B] dark:text-[#8A8A98] dark:hover:bg-[#24242F] dark:hover:text-[#F4F4F5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Hidden Inputs — Gallery & Rear Camera */}
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/jpeg,image/jpg,image/png,image/webp"
          aria-label="Choose photo from gallery"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void handleSelectedFile(file);
            event.target.value = '';
          }}
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          aria-label="Capture photo with camera"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void handleSelectedFile(file);
            event.target.value = '';
          }}
        />

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {!photo ? (
            <div
              onDragOver={(event) => {
                event.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setIsDragging(false);
                const file = event.dataTransfer.files?.[0];
                if (file) void handleSelectedFile(file);
              }}
              className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-5 py-8 text-center transition-studio ${
                isDragging
                  ? 'border-[#6D28D9] bg-[#F5F3FF] dark:border-[#8B5CF6] dark:bg-[#7C3AED]/15'
                  : 'border-[#D4D4DC] bg-[#FAFAFB] dark:border-[#363645] dark:bg-[#1C1C24]'
              }`}
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white text-[#6D28D9] shadow-xs ring-1 ring-[#E4E4E8] dark:bg-[#15151B] dark:text-[#A78BFA] dark:ring-[#272732]">
                {isReading ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <ImageIcon className="h-5 w-5" />
                )}
              </div>

              <p className="mt-3 font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                {isReading ? 'Preparing photo preview...' : 'Upload your shop, product, or model photo'}
              </p>
              <p className="mt-1 max-w-xs text-xs text-[#71717A] dark:text-[#8A8A98]">
                Supports JPG, JPEG, PNG, and WebP up to 10 MB. Your exact photo is preserved without AI replacement.
              </p>

              <div className="mt-5 grid w-full max-w-sm grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={isReading}
                  onClick={() => galleryInputRef.current?.click()}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#6D28D9] px-4 text-xs font-medium text-white transition-studio hover:bg-[#5B21B6] disabled:opacity-60 dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
                >
                  <Upload className="h-4 w-4 shrink-0" />
                  <span>Choose from Gallery</span>
                </button>
                <button
                  type="button"
                  disabled={isReading}
                  onClick={() => cameraInputRef.current?.click()}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#E4E4E8] bg-white px-4 text-xs font-medium text-[#18181B] transition-studio hover:bg-[#F4F4F6] disabled:opacity-60 dark:border-[#363645] dark:bg-[#15151B] dark:text-[#F4F4F5] dark:hover:bg-[#24242F]"
                >
                  <Camera className="h-4 w-4 shrink-0 text-[#6D28D9] dark:text-[#A78BFA]" />
                  <span>Take Photo</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Live Frame Preview Before Insertion */}
              <div className="flex flex-col items-center justify-center rounded-xl border border-[#E4E4E8] bg-[#F4F4F6] p-4 dark:border-[#272732] dark:bg-[#1C1C24]">
                <div
                  className="relative flex max-h-[260px] w-full max-w-[300px] items-center justify-center overflow-hidden rounded-lg border border-black/10 bg-[#18181B]/10 shadow-sm dark:border-white/15 dark:bg-black/35"
                  style={{ aspectRatio: String(safeRatio) }}
                >
                  <img
                    src={photo.dataUrl}
                    alt={`Preview of ${photo.name}`}
                    className={`h-full w-full transition-all duration-150 ${
                      fitMode === 'cover' ? 'object-cover' : 'object-contain'
                    }`}
                  />
                </div>
                <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] text-[#52525B] dark:text-[#B4B4C0]">
                  <span className="max-w-[200px] truncate font-medium text-[#18181B] dark:text-[#F4F4F5]">
                    {photo.name}
                  </span>
                  <span className="font-mono-tabular">
                    {photo.width} × {photo.height} px
                  </span>
                  {photo.sizeBytes > 0 && (
                    <span className="font-mono-tabular">{formatBytes(photo.sizeBytes)}</span>
                  )}
                </div>
              </div>

              {/* Fit vs Fill Preview Toggle */}
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
                  Framing Mode
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFitMode('cover')}
                    aria-pressed={fitMode === 'cover'}
                    className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg border px-3 text-xs font-medium transition-studio ${
                      fitMode === 'cover'
                        ? 'border-[#6D28D9] bg-[#F5F3FF] text-[#5B21B6] dark:border-[#8B5CF6] dark:bg-[#7C3AED]/15 dark:text-[#DDD6FE]'
                        : 'border-[#E4E4E8] bg-white text-[#52525B] hover:bg-[#F4F4F6] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#B4B4C0]'
                    }`}
                  >
                    <Maximize className="h-3.5 w-3.5 shrink-0" />
                    <span>Fill Frame (Crop)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFitMode('contain')}
                    aria-pressed={fitMode === 'contain'}
                    className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg border px-3 text-xs font-medium transition-studio ${
                      fitMode === 'contain'
                        ? 'border-[#6D28D9] bg-[#F5F3FF] text-[#5B21B6] dark:border-[#8B5CF6] dark:bg-[#7C3AED]/15 dark:text-[#DDD6FE]'
                        : 'border-[#E4E4E8] bg-white text-[#52525B] hover:bg-[#F4F4F6] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#B4B4C0]'
                    }`}
                  >
                    <Minimize className="h-3.5 w-3.5 shrink-0" />
                    <span>Fit Inside (Full)</span>
                  </button>
                </div>
              </div>

              {/* Quick Replace / Camera / Remove Row */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isReading || isSubmitting}
                  onClick={() => galleryInputRef.current?.click()}
                  className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#E4E4E8] bg-white px-3 text-xs font-medium text-[#18181B] transition-studio hover:bg-[#F4F4F6] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5] dark:hover:bg-[#24242F]"
                >
                  <Replace className="h-3.5 w-3.5 shrink-0" />
                  <span>Choose Another</span>
                </button>
                <button
                  type="button"
                  disabled={isReading || isSubmitting}
                  onClick={() => cameraInputRef.current?.click()}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-[#E4E4E8] bg-white px-3 text-xs font-medium text-[#18181B] transition-studio hover:bg-[#F4F4F6] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5] dark:hover:bg-[#24242F]"
                >
                  <Camera className="h-3.5 w-3.5 shrink-0" />
                  <span>Camera</span>
                </button>
                <button
                  type="button"
                  disabled={isReading || isSubmitting}
                  onClick={() => setPhoto(null)}
                  aria-label="Clear selected photo"
                  className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 text-xs font-medium text-[#DC2626] transition-studio hover:bg-red-100 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
                >
                  <Trash2 className="h-3.5 w-3.5 shrink-0" />
                  <span>Clear</span>
                </button>
              </div>
            </div>
          )}

          {errorMsg && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#991B1B] dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200"
            >
              {errorMsg}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E4E8] bg-[#FAFAFB] px-5 py-3.5 dark:border-[#272732] dark:bg-[#1C1C24]">
          {onRemove ? (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => {
                onRemove();
                onClose();
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-[#DC2626] transition-studio hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/35"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove Photo
            </button>
          ) : (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="inline-flex min-h-[44px] items-center rounded-lg px-3.5 text-xs font-medium text-[#52525B] transition-studio hover:bg-[#EAEAEF] dark:text-[#B4B4C0] dark:hover:bg-[#24242F]"
            >
              Cancel
            </button>
          )}

          <button
            type="button"
            disabled={!photo || isReading || isSubmitting}
            onClick={() => void handleConfirmClick()}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#6D28D9] px-5 text-xs font-semibold text-white transition-studio hover:bg-[#5B21B6] disabled:opacity-45 dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Inserting...
              </>
            ) : (
              <>
                <Check className="h-4 w-4" />
                {confirmLabel}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
