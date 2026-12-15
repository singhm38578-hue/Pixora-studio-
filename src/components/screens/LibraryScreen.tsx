import { useMemo, useRef, useState } from 'react';
import {
  Heart,
  ImagePlus,
  Images,
  Palette,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { formatBytes, processImageFile } from '../../lib/storage';
import type { LibraryAsset, LibraryCategory, LibraryFilterTab } from '../../types/workspace';
import { ConfirmDialog } from '../ui/ConfirmDialog';

const LIBRARY_TABS: Array<{ id: LibraryFilterTab; label: string }> = [
  { id: 'all', label: 'All Assets' },
  { id: 'uploaded', label: 'Uploaded Images' },
  { id: 'logos', label: 'Logos' },
  { id: 'backgrounds', label: 'Backgrounds' },
  { id: 'saved', label: 'Saved Assets' },
  { id: 'favorites', label: 'Favorites' },
];

const CATEGORY_LABELS: Record<LibraryCategory, string> = {
  uploaded: 'Uploaded Image',
  logos: 'Logo',
  backgrounds: 'Background',
  saved: 'Saved Asset',
};

export function LibraryScreen() {
  const {
    libraryTabFilter,
    setLibraryTabFilter,
    libraryAssets,
    addImageAsset,
    addColorBackdropAsset,
    renameLibraryAsset,
    toggleAssetFavorite,
    deleteLibraryAsset,
    brandKit,
    saveBrandKit,
    pushToast,
  } = useWorkspace();

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [uploadCategory, setUploadCategory] = useState<LibraryCategory>('uploaded');
  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const [showBackdropForm, setShowBackdropForm] = useState(false);
  const [backdropName, setBackdropName] = useState('');
  const [backdropColor, setBackdropColor] = useState('#F4F4F6');

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [assetToDelete, setAssetToDelete] = useState<LibraryAsset | null>(null);

  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return libraryAssets.filter((asset) => {
      if (libraryTabFilter === 'favorites' && !asset.favorite) return false;
      if (
        libraryTabFilter !== 'all' &&
        libraryTabFilter !== 'favorites' &&
        asset.category !== libraryTabFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        asset.name.toLowerCase().includes(q) ||
        CATEGORY_LABELS[asset.category].toLowerCase().includes(q)
      );
    });
  }, [libraryAssets, libraryTabFilter, searchQuery]);

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setIsUploading(true);

    // Infer destination category if user is already viewing a specific category tab
    const targetCategory: LibraryCategory =
      libraryTabFilter === 'logos' ||
      libraryTabFilter === 'backgrounds' ||
      libraryTabFilter === 'saved' ||
      libraryTabFilter === 'uploaded'
        ? libraryTabFilter
        : uploadCategory;

    try {
      for (const file of Array.from(files).slice(0, 6)) {
        const processed = await processImageFile(file);
        const baseName = file.name.replace(/\.[^/.]+$/, '');
        addImageAsset({
          name: baseName,
          category: targetCategory,
          dataUrl: processed.dataUrl,
          width: processed.width,
          height: processed.height,
          sizeBytes: processed.sizeBytes,
          mimeType: processed.mimeType,
        });
      }
    } catch (error) {
      pushToast({
        title: 'Could not import file',
        description: error instanceof Error ? error.message : 'Unsupported image file.',
        tone: 'warning',
      });
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    void handleFilesSelected(event.dataTransfer.files);
  };

  const handleAddBackdrop = (event: React.FormEvent) => {
    event.preventDefault();
    const created = addColorBackdropAsset(
      backdropName.trim() || `Backdrop ${backdropColor.toUpperCase()}`,
      backdropColor
    );
    if (created) {
      setBackdropName('');
      setShowBackdropForm(false);
    }
  };

  const handleSetAsBrandLogo = (asset: LibraryAsset) => {
    if (asset.kind !== 'image' || !asset.dataUrl) return;
    saveBrandKit({
      brandName: brandKit.brandName,
      logoDataUrl: asset.dataUrl,
      logoName: asset.name,
      primaryColor: brandKit.primaryColor,
      secondaryColor: brandKit.secondaryColor,
      headingFont: brandKit.headingFont,
      bodyFont: brandKit.bodyFont,
    });
  };

  const commitRename = (id: string) => {
    if (renameDraft.trim()) {
      renameLibraryAsset(id, renameDraft);
    }
    setRenamingId(null);
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 border-b border-[#E4E4E8] pb-6 sm:flex-row sm:items-end dark:border-[#272732]">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#18181B] sm:text-3xl dark:text-[#F4F4F5]">
            Creative Library
          </h1>
          <p className="mt-1.5 text-sm text-[#52525B] dark:text-[#B4B4C0]">
            Keep uploaded images, brand logos, backgrounds, and saved assets organized in local browser storage.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowBackdropForm((prev) => !prev)}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#E4E4E8] bg-white px-3.5 text-xs font-medium text-[#18181B] transition-studio hover:bg-[#F4F4F6] whitespace-nowrap shrink-0 dark:border-[#272732] dark:bg-[#15151B] dark:text-[#F4F4F5] dark:hover:bg-[#1C1C24]"
          >
            <Palette className="h-3.5 w-3.5" />
            Save Color Backdrop
          </button>
          <button
            type="button"
            disabled={isUploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#6D28D9] px-4 text-xs font-medium text-white transition-studio hover:bg-[#5B21B6] disabled:opacity-60 whitespace-nowrap shrink-0 dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
          >
            <Upload className="h-3.5 w-3.5" />
            {isUploading ? 'Importing...' : 'Upload Image'}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            multiple
            className="hidden"
            onChange={(event) => void handleFilesSelected(event.target.files)}
          />
        </div>
      </header>

      {/* Optional Save Solid Backdrop Bar */}
      {showBackdropForm && (
        <form
          onSubmit={handleAddBackdrop}
          className="flex flex-col gap-3 rounded-xl border border-[#E4E4E8] bg-white p-4 sm:flex-row sm:items-end dark:border-[#272732] dark:bg-[#15151B]"
        >
          <label className="flex-1">
            <span className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
              Backdrop Name
            </span>
            <input
              type="text"
              value={backdropName}
              onChange={(event) => setBackdropName(event.target.value)}
              placeholder="Warm Studio Stone"
              className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E8] bg-white px-3 text-sm text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">Color</span>
            <div className="mt-1 flex h-10 items-center gap-2 rounded-lg border border-[#E4E4E8] bg-white px-2.5 dark:border-[#272732] dark:bg-[#1C1C24]">
              <input
                type="color"
                value={backdropColor}
                onChange={(event) => setBackdropColor(event.target.value)}
                aria-label="Pick backdrop color"
                className="h-6 w-6 cursor-pointer border-0 bg-transparent p-0"
              />
              <span className="font-mono-tabular text-xs text-[#18181B] dark:text-[#F4F4F5]">
                {backdropColor.toUpperCase()}
              </span>
            </div>
          </label>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#6D28D9] px-4 text-xs font-medium text-white hover:bg-[#5B21B6] whitespace-nowrap dark:bg-[#7C3AED]"
            >
              <Plus className="h-3.5 w-3.5" />
              Save Backdrop
            </button>
            <button
              type="button"
              onClick={() => setShowBackdropForm(false)}
              className="inline-flex h-10 items-center rounded-lg border border-[#E4E4E8] px-3 text-xs font-medium text-[#52525B] hover:bg-[#F4F4F6] dark:border-[#272732] dark:text-[#B4B4C0] dark:hover:bg-[#1C1C24]"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Filter Tabs + Search + Upload Destination Selector */}
      <div className="space-y-3">
        <div
          role="tablist"
          aria-label="Library categories"
          className="flex items-center gap-1.5 overflow-x-auto pb-1"
        >
          {LIBRARY_TABS.map((tab) => {
            const active = libraryTabFilter === tab.id;
            const count =
              tab.id === 'all'
                ? libraryAssets.length
                : tab.id === 'favorites'
                  ? libraryAssets.filter((a) => a.favorite).length
                  : libraryAssets.filter((a) => a.category === tab.id).length;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setLibraryTabFilter(tab.id)}
                className={`h-9 rounded-lg px-3.5 text-xs font-medium transition-studio whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#18181B] text-white dark:bg-[#F4F4F5] dark:text-[#18181B]'
                    : 'bg-[#F4F4F6] text-[#52525B] hover:bg-[#EFEFF2] hover:text-[#18181B] dark:bg-[#1C1C24] dark:text-[#B4B4C0] dark:hover:bg-[#24242F] dark:hover:text-[#F4F4F5]'
                }`}
              >
                {tab.label} ({count})
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#71717A] dark:text-[#8A8A98]"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search library assets..."
              aria-label="Search library assets"
              className="h-10 w-full rounded-lg border border-[#E4E4E8] bg-white pr-3.5 pl-10 text-sm text-[#18181B] placeholder:text-[#71717A] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#F4F4F5] dark:placeholder:text-[#8A8A98]"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-[#52525B] dark:text-[#B4B4C0]">
            <span className="whitespace-nowrap">Import into:</span>
            <select
              value={uploadCategory}
              onChange={(event) => setUploadCategory(event.target.value as LibraryCategory)}
              className="h-10 rounded-lg border border-[#E4E4E8] bg-white px-3 text-xs font-medium text-[#18181B] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#F4F4F5]"
            >
              <option value="uploaded">Uploaded Images</option>
              <option value="logos">Logos</option>
              <option value="backgrounds">Backgrounds</option>
              <option value="saved">Saved Assets</option>
            </select>
          </label>
        </div>
      </div>

      {/* Drag-and-Drop Zone + Grid */}
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`rounded-xl transition-studio ${
          isDragging
            ? 'ring-2 ring-[#6D28D9] ring-offset-2 ring-offset-[#FAFAFB] dark:ring-[#8B5CF6] dark:ring-offset-[#0D0D11]'
            : ''
        }`}
      >
        {filteredAssets.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#D4D4DC] bg-white px-6 py-14 text-center dark:border-[#363645] dark:bg-[#15151B]">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#F4F4F6] text-[#71717A] dark:bg-[#1C1C24] dark:text-[#8A8A98]">
              {libraryTabFilter === 'favorites' ? (
                <Heart className="h-5 w-5" />
              ) : (
                <Images className="h-5 w-5" />
              )}
            </div>
            <h2 className="mt-4 font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              {searchQuery.trim()
                ? 'No assets match your search'
                : libraryTabFilter === 'favorites'
                  ? 'No favorite assets yet'
                  : 'Your creative library is empty'}
            </h2>
            <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#71717A] dark:text-[#8A8A98]">
              {searchQuery.trim()
                ? 'Try another search term or switch back to All Assets.'
                : 'Drag and drop PNG, JPG, WebP, or SVG files here, or upload from your device. Everything is stored locally on this browser.'}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              {searchQuery.trim() ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setLibraryTabFilter('all');
                  }}
                  className="inline-flex h-9 items-center rounded-lg border border-[#E4E4E8] bg-white px-4 text-xs font-medium text-[#18181B] hover:bg-[#F4F4F6] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
                >
                  Clear filters
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#6D28D9] px-4 text-xs font-medium text-white hover:bg-[#5B21B6] dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  Upload Your First Asset
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredAssets.map((asset) => {
              const isRenaming = renamingId === asset.id;
              return (
                <article
                  key={asset.id}
                  className="flex flex-col overflow-hidden rounded-xl border border-[#E4E4E8] bg-white dark:border-[#272732] dark:bg-[#15151B]"
                >
                  <div className="relative flex h-44 items-center justify-center border-b border-[#E4E4E8] bg-[#F4F4F6] p-4 dark:border-[#272732] dark:bg-[#1C1C24]">
                    {asset.kind === 'image' && asset.dataUrl ? (
                      <img
                        src={asset.dataUrl}
                        alt={asset.name}
                        className="max-h-full max-w-full rounded-sm object-contain"
                      />
                    ) : (
                      <div
                        className="flex h-full w-full items-end justify-start rounded-lg border border-black/10 p-3 dark:border-white/15"
                        style={{ backgroundColor: asset.colorValue ?? '#F4F4F6' }}
                      >
                        <span className="rounded bg-white/90 px-2 py-0.5 font-mono-tabular text-[11px] font-medium text-[#18181B]">
                          {(asset.colorValue ?? '#F4F4F6').toUpperCase()}
                        </span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => toggleAssetFavorite(asset.id)}
                      aria-label={asset.favorite ? 'Remove from favorites' : 'Favorite asset'}
                      aria-pressed={asset.favorite}
                      className="absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4E4E8] bg-white/95 text-[#52525B] transition-studio hover:text-[#6D28D9] dark:border-[#272732] dark:bg-[#15151B]/95 dark:text-[#B4B4C0] dark:hover:text-[#C4B5FD]"
                    >
                      <Heart
                        className={`h-4 w-4 ${
                          asset.favorite
                            ? 'fill-[#6D28D9] text-[#6D28D9] dark:fill-[#A78BFA] dark:text-[#A78BFA]'
                            : ''
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      {isRenaming ? (
                        <form
                          onSubmit={(event) => {
                            event.preventDefault();
                            commitRename(asset.id);
                          }}
                        >
                          <input
                            type="text"
                            value={renameDraft}
                            onChange={(event) => setRenameDraft(event.target.value)}
                            autoFocus
                            onBlur={() => commitRename(asset.id)}
                            aria-label="Asset name"
                            className="w-full rounded-md border border-[#6D28D9] bg-white px-2 py-1 text-sm font-medium text-[#18181B] dark:border-[#8B5CF6] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
                          />
                        </form>
                      ) : (
                        <p className="truncate font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                          {asset.name}
                        </p>
                      )}

                      <p className="mt-1 font-mono-tabular text-xs text-[#71717A] dark:text-[#8A8A98]">
                        {CATEGORY_LABELS[asset.category]}
                        {asset.width && asset.height ? ` · ${asset.width} × ${asset.height}` : ''}
                        {' · '}
                        {formatBytes(asset.sizeBytes)}
                      </p>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E4E8] pt-3 dark:border-[#272732]">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(asset.id);
                            setRenameDraft(asset.name);
                          }}
                          className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs text-[#52525B] hover:bg-[#F4F4F6] hover:text-[#18181B] dark:text-[#B4B4C0] dark:hover:bg-[#1C1C24] dark:hover:text-[#F4F4F5]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Rename
                        </button>
                        {asset.kind === 'image' && asset.dataUrl && (
                          <button
                            type="button"
                            onClick={() => handleSetAsBrandLogo(asset)}
                            className="inline-flex h-8 items-center rounded-md px-2 text-xs font-medium text-[#6D28D9] hover:bg-[#F5F3FF] dark:text-[#A78BFA] dark:hover:bg-[#7C3AED]/15"
                          >
                            Use as Logo
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setAssetToDelete(asset)}
                        aria-label={`Delete ${asset.name}`}
                        className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs text-[#DC2626] hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(assetToDelete)}
        title="Remove asset?"
        description={
          assetToDelete
            ? `"${assetToDelete.name}" will be removed from your local Creative Library.`
            : ''
        }
        confirmLabel="Remove asset"
        destructive
        onCancel={() => setAssetToDelete(null)}
        onConfirm={() => {
          if (assetToDelete) {
            deleteLibraryAsset(assetToDelete.id);
          }
          setAssetToDelete(null);
        }}
      />
    </div>
  );
}
