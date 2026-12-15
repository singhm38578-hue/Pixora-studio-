import { useEffect, useState } from 'react';
import { Download, Share2, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { ExportFormat } from '../../types/workspace';
import { formatBytes } from '../../lib/storage';
import { sanitizeFileName } from '../../lib/editor/fabricHelpers';

interface ExportModalProps {
  open: boolean;
  projectTitle: string;
  width: number;
  height: number;
  aspectRatio: string;
  onClose: () => void;
  onExport: (
    format: ExportFormat,
    quality: number,
    fileName: string,
    options?: { includeAttribution?: boolean; mode?: 'download' | 'share' }
  ) => Promise<{ sizeBytes: number; shared?: boolean }>;
}

export function ExportModal({
  open,
  projectTitle,
  width,
  height,
  aspectRatio,
  onClose,
  onExport,
}: ExportModalProps) {
  const { quotaSummary } = useAuth();
  const [format, setFormat] = useState<ExportFormat>('png');
  const [quality, setQuality] = useState(92);
  // Attribution is strictly optional — never forced on Pro or Free
  const [includeAttribution, setIncludeAttribution] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastExportInfo, setLastExportInfo] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setLastExportInfo(null);
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isExporting) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, isExporting, onClose]);

  if (!open) return null;

  const fileName = sanitizeFileName(projectTitle, format);

  const handleAction = async (mode: 'download' | 'share') => {
    setErrorMsg(null);
    setIsExporting(true);
    try {
      const result = await onExport(format, quality / 100, fileName, {
        includeAttribution,
        mode,
      });
      setLastExportInfo(
        mode === 'share' && result.shared
          ? `Shared ${fileName} (${width} × ${height} px · ${formatBytes(result.sizeBytes)})`
          : `Exported ${fileName} (${width} × ${height} px · ${formatBytes(result.sizeBytes)})`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Export failed. Check that all images loaded properly and try again.'
      );
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      onClick={() => {
        if (!isExporting) onClose();
      }}
    >
      <div
        className="w-full max-w-md rounded-xl border border-[#E4E4E8] bg-white p-6 shadow-xl dark:border-[#272732] dark:bg-[#15151B]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="export-modal-title"
              className="font-display text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]"
            >
              Export &amp; Share Design
            </h2>
            <p className="mt-0.5 font-mono-tabular text-xs text-[#71717A] dark:text-[#8A8A98]">
              Exact output: {width} × {height} px · {aspectRatio}
            </p>
          </div>

          <button
            type="button"
            disabled={isExporting}
            onClick={onClose}
            aria-label="Close export modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#71717A] hover:bg-[#F4F4F6] dark:text-[#8A8A98] dark:hover:bg-[#24242F]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Format Picker */}
        <div className="mt-5 space-y-2">
          <p className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">File Format</p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setFormat('png')}
              aria-pressed={format === 'png'}
              className={`rounded-lg border p-3 text-left transition-studio ${
                format === 'png'
                  ? 'border-[#6D28D9] bg-[#F5F3FF] dark:border-[#8B5CF6] dark:bg-[#7C3AED]/15'
                  : 'border-[#E4E4E8] bg-white hover:border-[#D4D4DC] dark:border-[#272732] dark:bg-[#1C1C24]'
              }`}
            >
              <p className="text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">PNG</p>
              <p className="mt-0.5 text-[11px] text-[#71717A] dark:text-[#8A8A98]">
                Crisp lossless quality
              </p>
            </button>

            <button
              type="button"
              onClick={() => setFormat('jpeg')}
              aria-pressed={format === 'jpeg'}
              className={`rounded-lg border p-3 text-left transition-studio ${
                format === 'jpeg'
                  ? 'border-[#6D28D9] bg-[#F5F3FF] dark:border-[#8B5CF6] dark:bg-[#7C3AED]/15'
                  : 'border-[#E4E4E8] bg-white hover:border-[#D4D4DC] dark:border-[#272732] dark:bg-[#1C1C24]'
              }`}
            >
              <p className="text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">JPG</p>
              <p className="mt-0.5 text-[11px] text-[#71717A] dark:text-[#8A8A98]">
                Smaller photo file size
              </p>
            </button>
          </div>
        </div>

        {format === 'jpeg' && (
          <label className="mt-4 block">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#52525B] dark:text-[#B4B4C0]">JPG Quality</span>
              <span className="font-mono-tabular text-[#18181B] dark:text-[#F4F4F5]">
                {quality}%
              </span>
            </div>
            <input
              type="range"
              min={60}
              max={100}
              step={2}
              value={quality}
              onChange={(event) => setQuality(Number(event.target.value))}
              className="mt-1.5 w-full accent-[#6D28D9]"
            />
          </label>
        )}

        {/* Optional Subtle Attribution Toggle */}
        <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] p-3 text-xs dark:border-[#272732] dark:bg-[#1C1C24]">
          <input
            type="checkbox"
            checked={includeAttribution}
            onChange={(e) => setIncludeAttribution(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-[#D4D4DC] accent-[#6D28D9]"
          />
          <span className="leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
            <strong className="font-medium text-[#18181B] dark:text-[#F4F4F5]">
              Add subtle &ldquo;Created with PIXORA STUDIO&rdquo; credit
            </strong>{' '}
            (optional — never forced{quotaSummary.plan !== 'free' ? ' on paid plans' : ''}).
          </span>
        </label>

        <dl className="mt-4 divide-y divide-[#E4E4E8] border-y border-[#E4E4E8] text-xs dark:divide-[#272732] dark:border-[#272732]">
          <div className="flex items-center justify-between py-2.5">
            <dt className="text-[#71717A] dark:text-[#8A8A98]">Filename</dt>
            <dd className="max-w-[210px] truncate font-mono-tabular text-[#18181B] dark:text-[#F4F4F5]">
              {fileName}
            </dd>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <dt className="text-[#71717A] dark:text-[#8A8A98]">Editor controls</dt>
            <dd className="text-[#18181B] dark:text-[#F4F4F5]">Excluded automatically</dd>
          </div>
        </dl>

        {errorMsg && (
          <p
            role="alert"
            className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#DC2626] dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-400"
          >
            {errorMsg}
          </p>
        )}

        {lastExportInfo && (
          <p className="mt-3 rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] px-3 py-2 text-xs text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]">
            {lastExportInfo}
          </p>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            disabled={isExporting}
            onClick={() => void handleAction('share')}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#E4E4E8] bg-white px-3.5 text-xs font-medium text-[#18181B] hover:bg-[#F4F4F6] disabled:opacity-60 whitespace-nowrap dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
          >
            <Share2 className="h-3.5 w-3.5" />
            Share
          </button>
          <button
            type="button"
            disabled={isExporting}
            onClick={() => void handleAction('download')}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#6D28D9] px-5 text-xs font-medium text-white transition-studio hover:bg-[#5B21B6] disabled:opacity-60 whitespace-nowrap dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
          >
            <Download className="h-3.5 w-3.5" />
            {isExporting ? 'Rendering...' : `Download ${format === 'jpeg' ? 'JPG' : 'PNG'}`}
          </button>
        </div>
      </div>
    </div>
  );
}
