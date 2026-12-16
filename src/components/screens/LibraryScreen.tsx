import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Cloud,
  CloudOff,
  ExternalLink,
  Folder,
  FolderOpen,
  FolderPlus,
  Heart,
  ImagePlus,
  Images,
  Layers,
  Loader2,
  Palette,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  deleteLibraryAssetFromCloud,
  fetchUserCloudLibraryAssets,
  isCloudStorageEnabled,
  uploadLibraryAssetToCloud,
} from '../../lib/cloudLibrary';
import { firebaseConfigStatus } from '../../lib/firebase';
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
  const { firebaseUser: user, signInWithGoogle } = useAuth();
  const {
    libraryTabFilter,
    setLibraryTabFilter,
    libraryAssets,
    libraryFolders,
    createLibraryFolder,
    renameLibraryFolder,
    deleteLibraryFolder,
    moveAssetToFolder,
    updateLibraryAssetCloudMeta,
    addImageAsset,
    addColorBackdropAsset,
    renameLibraryAsset,
    toggleAssetFavorite,
    deleteLibraryAsset,
    brandKit,
    saveBrandKit,
    projects,
    openProjectInEditor,
    pushToast,
  } = useWorkspace();

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [sectionView, setSectionView] = useState<'assets' | 'designs'>('assets');
  const [selectedFolderId, setSelectedFolderId] = useState<'all' | 'unfiled' | string>('all');
  const [newFolderName, setNewFolderName] = useState('');
  const [showFolderForm, setShowFolderForm] = useState(false);
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameFolderDraft, setRenameFolderDraft] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [uploadCategory, setUploadCategory] = useState<LibraryCategory>('uploaded');
  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [syncingIds, setSyncingIds] = useState<Record<string, boolean>>({});
  const [cloudBannerNotice, setCloudBannerNotice] = useState<string | null>(null);
  const [cloudOnlyAssets, setCloudOnlyAssets] = useState<LibraryAsset[]>([]);

  const [showBackdropForm, setShowBackdropForm] = useState(false);
  const [backdropName, setBackdropName] = useState('');
  const [backdropColor, setBackdropColor] = useState('#F4F4F6');

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [assetToDelete, setAssetToDelete] = useState<LibraryAsset | null>(null);
  const cloudStorageActive = isCloudStorageEnabled();

  // Fetch remote cloud metadata only when Firebase Cloud Storage is enabled
  useEffect(() => {
    if (!user?.uid || !cloudStorageActive) {
      setCloudOnlyAssets([]);
      return;
    }
    let cancelled = false;
    void fetchUserCloudLibraryAssets(user.uid).then((remote) => {
      if (cancelled) return;
      setCloudOnlyAssets(remote);
    });
    return () => {
      cancelled = true;
    };
  }, [user?.uid, cloudStorageActive]);

  // Merge local assets with any remote-only cloud assets (deduped by id)
  const mergedAssets = useMemo(() => {
    const localIds = new Set(libraryAssets.map((a) => a.id));
    const extras = cloudOnlyAssets.filter((a) => !localIds.has(a.id));
    return [...libraryAssets, ...extras];
  }, [libraryAssets, cloudOnlyAssets]);

  const folderNameMap = useMemo(() => {
    return new Map(libraryFolders.map((f) => [f.id, f.name]));
  }, [libraryFolders]);

  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mergedAssets.filter((asset) => {
      if (selectedFolderId === 'unfiled' && asset.folderId) return false;
      if (
        selectedFolderId !== 'all' &&
        selectedFolderId !== 'unfiled' &&
        asset.folderId !== selectedFolderId
      ) {
        return false;
      }

      if (libraryTabFilter === 'favorites' && !asset.favorite) return false;
      if (
        libraryTabFilter !== 'all' &&
        libraryTabFilter !== 'favorites' &&
        asset.category !== libraryTabFilter
      ) {
        return false;
      }
      if (!q) return true;
      const folderLabel = asset.folderId ? (folderNameMap.get(asset.folderId) || '') : '';
      return (
        asset.name.toLowerCase().includes(q) ||
        CATEGORY_LABELS[asset.category].toLowerCase().includes(q) ||
        folderLabel.toLowerCase().includes(q)
      );
    });
  }, [mergedAssets, selectedFolderId, libraryTabFilter, searchQuery, folderNameMap]);

  const filteredDesigns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.formatId.toLowerCase().includes(q) ||
        p.formatLabel.toLowerCase().includes(q)
    );
  }, [projects, searchQuery]);

  const syncSingleAssetToCloud = async (asset: LibraryAsset) => {
    if (!cloudStorageActive) {
      setCloudBannerNotice(
        'Cloud Library Storage uploads are paused during this zero-budget beta. Your photo is safely stored locally in browser IndexedDB on this device.'
      );
      return;
    }
    if (!user?.uid) {
      setCloudBannerNotice('Sign in with Google to sync assets to Firebase Cloud Storage.');
      return;
    }
    setSyncingIds((prev) => ({ ...prev, [asset.id]: true }));
    updateLibraryAssetCloudMeta(asset.id, { syncStatus: 'syncing' });

    const res = await uploadLibraryAssetToCloud(user.uid, asset);
    setSyncingIds((prev) => ({ ...prev, [asset.id]: false }));

    if (res.ok) {
      updateLibraryAssetCloudMeta(asset.id, {
        storagePath: res.storagePath,
        cloudUrl: res.cloudUrl,
        syncStatus: 'cloud',
      });
      setCloudBannerNotice(null);
      pushToast({
        title: 'Synced to Cloud Library',
        description: `"${asset.name}" is now stored in your private Firebase library.`,
        tone: 'success',
      });
    } else {
      updateLibraryAssetCloudMeta(asset.id, { syncStatus: 'error' });
      setCloudBannerNotice(res.error || 'Could not sync asset to Firebase Cloud.');
      pushToast({
        title: 'Saved locally only',
        description: res.error || 'Cloud sync unavailable right now.',
        tone: 'warning',
      });
    }
  };

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setIsUploading(true);

    const targetCategory: LibraryCategory =
      libraryTabFilter === 'logos' ||
      libraryTabFilter === 'backgrounds' ||
      libraryTabFilter === 'saved' ||
      libraryTabFilter === 'uploaded'
        ? libraryTabFilter
        : uploadCategory;

    const targetFolderId =
      selectedFolderId !== 'all' && selectedFolderId !== 'unfiled' ? selectedFolderId : null;

    try {
      for (const file of Array.from(files).slice(0, 6)) {
        const processed = await processImageFile(file);
        const baseName = file.name.replace(/\.[^/.]+$/, '');
        const created = addImageAsset({
          name: baseName,
          category: targetCategory,
          dataUrl: processed.dataUrl,
          width: processed.width,
          height: processed.height,
          sizeBytes: processed.sizeBytes,
          mimeType: processed.mimeType,
        });
        if (created) {
          if (targetFolderId) {
            moveAssetToFolder(created.id, targetFolderId);
          }
          if (cloudStorageActive && user?.uid) {
            void syncSingleAssetToCloud({
              ...created,
              folderId: targetFolderId,
            });
          }
        }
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
      if (selectedFolderId !== 'all' && selectedFolderId !== 'unfiled') {
        moveAssetToFolder(created.id, selectedFolderId);
      }
      if (cloudStorageActive && user?.uid) {
        void syncSingleAssetToCloud(created);
      }
      setBackdropName('');
      setShowBackdropForm(false);
    }
  };

  const handleCreateFolder = (event: React.FormEvent) => {
    event.preventDefault();
    const created = createLibraryFolder(newFolderName);
    if (created) {
      setNewFolderName('');
      setShowFolderForm(false);
      setSelectedFolderId(created.id);
    }
  };

  const handleSetAsBrandLogo = (asset: LibraryAsset) => {
    const src = asset.dataUrl || asset.cloudUrl;
    if (asset.kind !== 'image' || !src) return;
    saveBrandKit({
      brandName: brandKit.brandName,
      logoDataUrl: src,
      logoName: asset.name,
      primaryColor: brandKit.primaryColor,
      secondaryColor: brandKit.secondaryColor,
      accentColor: brandKit.accentColor,
      tagline: brandKit.tagline,
      businessDescription: brandKit.businessDescription,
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

  const handleDeleteAssetConfirmed = async (asset: LibraryAsset) => {
    deleteLibraryAsset(asset.id);
    setCloudOnlyAssets((prev) => prev.filter((a) => a.id !== asset.id));
    if (user?.uid && (asset.syncStatus === 'cloud' || asset.storagePath)) {
      await deleteLibraryAssetFromCloud(user.uid, asset);
    }
  };

  const cloudSyncedCount = useMemo(
    () => mergedAssets.filter((a) => a.syncStatus === 'cloud').length,
    [mergedAssets]
  );

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 border-b border-[#E4E4E8] pb-6 sm:flex-row sm:items-end dark:border-[#272732]">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#6D28D9] dark:text-[#A78BFA] mb-1">
            <Cloud className="h-3.5 w-3.5" />
            Creative Cloud Library
          </div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#18181B] sm:text-3xl dark:text-[#F4F4F5]">
            Creative Cloud Library
          </h1>
          <p className="mt-1.5 text-sm text-[#52525B] dark:text-[#B4B4C0]">
            Organize saved designs, uploaded product photos, logos, and reusable brand assets across custom folders.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="library-new-folder-btn"
            onClick={() => setShowFolderForm((prev) => !prev)}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#E4E4E8] bg-white px-3.5 text-xs font-medium text-[#18181B] transition-studio hover:bg-[#F4F4F6] whitespace-nowrap shrink-0 dark:border-[#272732] dark:bg-[#15151B] dark:text-[#F4F4F5] dark:hover:bg-[#1C1C24]"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            New Folder
          </button>
          <button
            type="button"
            onClick={() => setShowBackdropForm((prev) => !prev)}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#E4E4E8] bg-white px-3.5 text-xs font-medium text-[#18181B] transition-studio hover:bg-[#F4F4F6] whitespace-nowrap shrink-0 dark:border-[#272732] dark:bg-[#15151B] dark:text-[#F4F4F5] dark:hover:bg-[#1C1C24]"
          >
            <Palette className="h-3.5 w-3.5" />
            Save Color
          </button>
          <button
            type="button"
            disabled={isUploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#6D28D9] px-4 text-xs font-medium text-white transition-studio hover:bg-[#5B21B6] disabled:opacity-60 whitespace-nowrap shrink-0 dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
          >
            <Upload className="h-3.5 w-3.5" />
            {isUploading ? 'Importing...' : 'Upload Asset'}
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

      {/* Honest Local (IndexedDB) vs Cloud-Synced (Firestore) Storage Status */}
      <div className="rounded-xl border border-[#E4E4E8] bg-white p-4 space-y-2.5 dark:border-[#272732] dark:bg-[#15151B]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5 text-xs">
            {cloudStorageActive && user ? (
              <>
                <Cloud className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5 sm:mt-0" />
                <span className="text-[#3F3F46] dark:text-[#D4D4D8]">
                  Private Cloud Library connected for <strong>{user.email || user.displayName}</strong> on{' '}
                  <code className="font-mono text-[11px]">{firebaseConfigStatus.projectId || 'pixora-studio-5b8dd'}</code>{' '}
                  ({cloudSyncedCount} cloud-synced · {mergedAssets.length} total assets · {projects.length} designs).
                </span>
              </>
            ) : (
              <>
                <CloudOff className="h-4 w-4 text-amber-500 shrink-0 mt-0.5 sm:mt-0" />
                <span className="text-[#3F3F46] dark:text-[#D4D4D8]">
                  {cloudStorageActive ? (
                    'Currently saving locally in this browser. Sign in with Google to sync assets and folders to Firebase Cloud Storage.'
                  ) : (
                    <>
                      <strong>Zero-Budget Beta Storage:</strong> Cloud Storage uploads are disabled until Firebase Storage &amp;{' '}
                      <code className="font-mono text-[11px]">storage.rules</code> are configured. Uploaded photos stay private on this device in{' '}
                      <strong>IndexedDB</strong> (not synced across devices).
                    </>
                  )}
                </span>
              </>
            )}
          </div>
          {cloudStorageActive && !user && (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="inline-flex h-8 items-center justify-center rounded-lg bg-[#6D28D9] px-3 text-xs font-medium text-white hover:bg-[#5B21B6] shrink-0 dark:bg-[#7C3AED]"
            >
              Sign in for Cloud Sync
            </button>
          )}
        </div>

        {!cloudStorageActive && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-[#E4E4E8] text-[11px] dark:border-[#272732]">
            <div className="rounded-lg bg-[#FAFAFB] px-3 py-2 text-[#52525B] dark:bg-[#1C1C24] dark:text-[#B4B4C0]">
              <strong className="text-[#18181B] dark:text-[#F4F4F5]">Browser-Local (IndexedDB, this device only):</strong>{' '}
              Uploaded product/shop photos, transparent PNG cutouts, asset images, and editable canvas layers.
            </div>
            <div className="rounded-lg bg-[#FAFAFB] px-3 py-2 text-[#52525B] dark:bg-[#1C1C24] dark:text-[#B4B4C0]">
              <strong className="text-[#18181B] dark:text-[#F4F4F5]">Cloud-Synced (Firestore, signed-in accounts):</strong>{' '}
              Account profile, AI quota counters, brand kits, folder names, project metadata, and social calendar posts.
            </div>
          </div>
        )}
      </div>

      {cloudBannerNotice && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200">
          {cloudBannerNotice}
        </div>
      )}

      {/* New Folder Form */}
      {showFolderForm && (
        <form
          onSubmit={handleCreateFolder}
          className="flex flex-col gap-3 rounded-xl border border-[#E4E4E8] bg-white p-4 sm:flex-row sm:items-end dark:border-[#272732] dark:bg-[#15151B]"
        >
          <label className="flex-1">
            <span className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
              Folder Name
            </span>
            <input
              type="text"
              data-testid="library-folder-name-input"
              value={newFolderName}
              onChange={(event) => setNewFolderName(event.target.value)}
              placeholder="e.g., Diwali Campaign, Product Photos, Brand Logos"
              className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E8] bg-white px-3 text-sm text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
            />
          </label>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              data-testid="library-create-folder-submit"
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#6D28D9] px-4 text-xs font-medium text-white hover:bg-[#5B21B6] whitespace-nowrap dark:bg-[#7C3AED]"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              Create Folder
            </button>
            <button
              type="button"
              onClick={() => setShowFolderForm(false)}
              className="inline-flex h-10 items-center rounded-lg border border-[#E4E4E8] px-3 text-xs font-medium text-[#52525B] hover:bg-[#F4F4F6] dark:border-[#272732] dark:text-[#B4B4C0] dark:hover:bg-[#1C1C24]"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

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

      {/* Primary Section Toggle: Assets vs Saved Designs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[#E4E4E8] bg-white p-1 dark:border-[#272732] dark:bg-[#15151B]">
          <button
            type="button"
            onClick={() => setSectionView('assets')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-studio ${
              sectionView === 'assets'
                ? 'bg-[#6D28D9] text-white dark:bg-[#7C3AED]'
                : 'text-[#52525B] hover:text-[#18181B] dark:text-[#B4B4C0] dark:hover:text-[#F4F4F5]'
            }`}
          >
            <Images className="h-3.5 w-3.5" />
            Uploaded & Brand Assets ({mergedAssets.length})
          </button>
          <button
            type="button"
            data-testid="library-designs-tab"
            onClick={() => setSectionView('designs')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-studio ${
              sectionView === 'designs'
                ? 'bg-[#6D28D9] text-white dark:bg-[#7C3AED]'
                : 'text-[#52525B] hover:text-[#18181B] dark:text-[#B4B4C0] dark:hover:text-[#F4F4F5]'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            Saved Designs ({projects.length})
          </button>
        </div>

        <div className="relative flex-1 max-w-md min-w-[220px]">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#71717A] dark:text-[#8A8A98]"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder={
              sectionView === 'designs'
                ? 'Search saved designs...'
                : 'Search assets, folders, or categories...'
            }
            aria-label="Search cloud library"
            className="h-10 w-full rounded-lg border border-[#E4E4E8] bg-white pr-3.5 pl-10 text-sm text-[#18181B] placeholder:text-[#71717A] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#F4F4F5] dark:placeholder:text-[#8A8A98]"
          />
        </div>
      </div>

      {sectionView === 'designs' ? (
        <div className="space-y-4">
          {filteredDesigns.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#D4D4DC] bg-white px-6 py-14 text-center dark:border-[#363645] dark:bg-[#15151B]">
              <Layers className="h-8 w-8 text-[#71717A] mb-3" />
              <h2 className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                No saved designs found
              </h2>
              <p className="mt-1 text-xs text-[#71717A] dark:text-[#8A8A98] max-w-md">
                Open a starter template or create a new design to see it stored here automatically.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredDesigns.map((project) => (
                <article
                  key={project.id}
                  className="flex flex-col overflow-hidden rounded-xl border border-[#E4E4E8] bg-white dark:border-[#272732] dark:bg-[#15151B]"
                >
                  <div className="flex h-44 items-center justify-center border-b border-[#E4E4E8] bg-[#F4F4F6] p-3 dark:border-[#272732] dark:bg-[#1C1C24]">
                    {project.thumbnailDataUrl ? (
                      <img
                        src={project.thumbnailDataUrl}
                        alt={project.title}
                        className="max-h-full max-w-full rounded object-contain"
                      />
                    ) : (
                      <Layers className="h-8 w-8 text-[#71717A]" />
                    )}
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <h3 className="truncate font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                        {project.title}
                      </h3>
                      <p className="mt-1 text-xs text-[#71717A] dark:text-[#8A8A98]">
                        {project.formatLabel} · {project.width} × {project.height}
                      </p>
                    </div>
                    <div className="mt-4 pt-3 border-t border-[#E4E4E8] dark:border-[#272732] flex justify-end">
                      <button
                        type="button"
                        onClick={() => openProjectInEditor(project.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#6D28D9] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#5B21B6] dark:bg-[#7C3AED]"
                      >
                        Open in Editor
                        <ExternalLink className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Folders Strip */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedFolderId('all')}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium whitespace-nowrap shrink-0 transition-studio ${
                  selectedFolderId === 'all'
                    ? 'border-[#6D28D9] bg-[#6D28D9]/10 text-[#6D28D9] dark:border-[#8B5CF6] dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD]'
                    : 'border-[#E4E4E8] bg-white text-[#52525B] hover:bg-[#F4F4F6] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#B4B4C0]'
                }`}
              >
                <FolderOpen className="h-3.5 w-3.5" />
                All Folders ({mergedAssets.length})
              </button>

              <button
                type="button"
                onClick={() => setSelectedFolderId('unfiled')}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium whitespace-nowrap shrink-0 transition-studio ${
                  selectedFolderId === 'unfiled'
                    ? 'border-[#6D28D9] bg-[#6D28D9]/10 text-[#6D28D9] dark:border-[#8B5CF6] dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD]'
                    : 'border-[#E4E4E8] bg-white text-[#52525B] hover:bg-[#F4F4F6] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#B4B4C0]'
                }`}
              >
                <Folder className="h-3.5 w-3.5" />
                Unfiled ({mergedAssets.filter((a) => !a.folderId).length})
              </button>

              {libraryFolders.map((folder) => {
                const count = mergedAssets.filter((a) => a.folderId === folder.id).length;
                const active = selectedFolderId === folder.id;
                const isEditingFolder = renamingFolderId === folder.id;

                return (
                  <div
                    key={folder.id}
                    data-testid={`library-folder-chip-${folder.id}`}
                    className={`inline-flex h-9 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                      active
                        ? 'border-[#6D28D9] bg-[#6D28D9]/10 text-[#6D28D9] dark:border-[#8B5CF6] dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD]'
                        : 'border-[#E4E4E8] bg-white text-[#52525B] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#B4B4C0]'
                    }`}
                  >
                    {isEditingFolder ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (renameFolderDraft.trim()) {
                            renameLibraryFolder(folder.id, renameFolderDraft);
                          }
                          setRenamingFolderId(null);
                        }}
                      >
                        <input
                          type="text"
                          value={renameFolderDraft}
                          onChange={(e) => setRenameFolderDraft(e.target.value)}
                          onBlur={() => {
                            if (renameFolderDraft.trim()) {
                              renameLibraryFolder(folder.id, renameFolderDraft);
                            }
                            setRenamingFolderId(null);
                          }}
                          autoFocus
                          className="w-28 rounded bg-transparent px-1 text-xs outline-none border border-violet-500"
                        />
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setSelectedFolderId(folder.id)}
                        className="inline-flex items-center gap-1.5"
                      >
                        <Folder className="h-3.5 w-3.5" />
                        <span>
                          {folder.name} ({count})
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      title={`Rename folder ${folder.name}`}
                      onClick={() => {
                        setRenamingFolderId(folder.id);
                        setRenameFolderDraft(folder.name);
                      }}
                      className="p-0.5 opacity-70 hover:opacity-100"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      title={`Delete folder ${folder.name}`}
                      onClick={() => {
                        deleteLibraryFolder(folder.id);
                        if (selectedFolderId === folder.id) {
                          setSelectedFolderId('all');
                        }
                      }}
                      className="p-0.5 opacity-70 hover:text-rose-500 hover:opacity-100"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Filter Tabs + Upload Destination Selector */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div
              role="tablist"
              aria-label="Library categories"
              className="flex items-center gap-1.5 overflow-x-auto pb-1"
            >
              {LIBRARY_TABS.map((tab) => {
                const active = libraryTabFilter === tab.id;
                const count =
                  tab.id === 'all'
                    ? mergedAssets.length
                    : tab.id === 'favorites'
                      ? mergedAssets.filter((a) => a.favorite).length
                      : mergedAssets.filter((a) => a.category === tab.id).length;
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

            <label className="flex items-center gap-2 text-xs text-[#52525B] dark:text-[#B4B4C0] shrink-0">
              <span className="whitespace-nowrap">Import into:</span>
              <select
                value={uploadCategory}
                onChange={(event) => setUploadCategory(event.target.value as LibraryCategory)}
                className="h-9 rounded-lg border border-[#E4E4E8] bg-white px-3 text-xs font-medium text-[#18181B] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#F4F4F5]"
              >
                <option value="uploaded">Uploaded Images</option>
                <option value="logos">Logos</option>
                <option value="backgrounds">Backgrounds</option>
                <option value="saved">Saved Assets</option>
              </select>
            </label>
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
                    : selectedFolderId !== 'all'
                      ? 'No assets in this folder yet'
                      : libraryTabFilter === 'favorites'
                        ? 'No favorite assets yet'
                        : 'Your creative library is empty'}
                </h2>
                <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#71717A] dark:text-[#8A8A98]">
                  {searchQuery.trim()
                    ? 'Try another search term or switch back to All Assets.'
                    : 'Drag and drop PNG, JPG, WebP, or SVG files here, or upload from your device. Photos are stored privately in this browser using IndexedDB (device-local).'}
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  {searchQuery.trim() || selectedFolderId !== 'all' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setLibraryTabFilter('all');
                        setSelectedFolderId('all');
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
                  const imgSrc = asset.dataUrl || asset.cloudUrl;
                  const isSyncing = Boolean(syncingIds[asset.id]) || asset.syncStatus === 'syncing';
                  const isCloud = asset.syncStatus === 'cloud';

                  return (
                    <article
                      key={asset.id}
                      className="flex flex-col overflow-hidden rounded-xl border border-[#E4E4E8] bg-white dark:border-[#272732] dark:bg-[#15151B]"
                    >
                      <div className="relative flex h-44 items-center justify-center border-b border-[#E4E4E8] bg-[#F4F4F6] p-4 dark:border-[#272732] dark:bg-[#1C1C24]">
                        {asset.kind === 'image' && imgSrc ? (
                          <img
                            src={imgSrc}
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

                        <span
                          className={`absolute top-3 left-3 inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-medium border ${
                            isCloud
                              ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'border-[#E4E4E8] bg-white/90 text-[#52525B] dark:border-[#272732] dark:bg-[#15151B]/90 dark:text-[#B4B4C0]'
                          }`}
                        >
                          {isSyncing ? (
                            <>
                              <Loader2 className="h-3 w-3 animate-spin" />
                              Syncing
                            </>
                          ) : isCloud ? (
                            <>
                              <Cloud className="h-3 w-3" />
                              Cloud
                            </>
                          ) : (
                            <>
                              <CloudOff className="h-3 w-3" />
                              Local (IndexedDB)
                            </>
                          )}
                        </span>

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
                        <div className="space-y-2">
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

                          <p className="font-mono-tabular text-xs text-[#71717A] dark:text-[#8A8A98]">
                            {CATEGORY_LABELS[asset.category]}
                            {asset.width && asset.height ? ` · ${asset.width} × ${asset.height}` : ''}
                            {' · '}
                            {formatBytes(asset.sizeBytes)}
                          </p>

                          {/* Folder selector */}
                          <div className="flex items-center gap-1.5 pt-1">
                            <Folder className="h-3.5 w-3.5 text-[#71717A] shrink-0" />
                            <select
                              aria-label={`Folder for ${asset.name}`}
                              value={asset.folderId || ''}
                              onChange={(e) => moveAssetToFolder(asset.id, e.target.value || null)}
                              className="h-7 flex-1 rounded-md border border-[#E4E4E8] bg-[#FAFAFB] px-2 text-[11px] text-[#3F3F46] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#D4D4D8]"
                            >
                              <option value="">Unfiled</option>
                              {libraryFolders.map((f) => (
                                <option key={f.id} value={f.id}>
                                  {f.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E4E8] pt-3 dark:border-[#272732]">
                          <div className="flex flex-wrap items-center gap-1">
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
                            {asset.kind === 'image' && imgSrc && (
                              <button
                                type="button"
                                onClick={() => handleSetAsBrandLogo(asset)}
                                className="inline-flex h-8 items-center rounded-md px-2 text-xs font-medium text-[#6D28D9] hover:bg-[#F5F3FF] dark:text-[#A78BFA] dark:hover:bg-[#7C3AED]/15"
                              >
                                Use as Logo
                              </button>
                            )}
                            {cloudStorageActive && user && !isCloud && !isSyncing && (
                              <button
                                type="button"
                                onClick={() => void syncSingleAssetToCloud(asset)}
                                className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                              >
                                <Cloud className="h-3.5 w-3.5" />
                                Sync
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
        </>
      )}

      <ConfirmDialog
        open={Boolean(assetToDelete)}
        title="Remove asset?"
        description={
          assetToDelete
            ? `"${assetToDelete.name}" will be removed from your Creative Library${
                assetToDelete.syncStatus === 'cloud' ? ' and Firebase Cloud Storage' : ''
              }.`
            : ''
        }
        confirmLabel="Remove asset"
        destructive
        onCancel={() => setAssetToDelete(null)}
        onConfirm={() => {
          if (assetToDelete) {
            void handleDeleteAssetConfirmed(assetToDelete);
          }
          setAssetToDelete(null);
        }}
      />
    </div>
  );
}
