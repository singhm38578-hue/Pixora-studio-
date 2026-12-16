import type {
  BrandKit,
  BrandProfile,
  LibraryAsset,
  Project,
  StorageBreakdown,
  WorkspaceLanguage,
  WorkspaceSettings,
} from '../types/workspace';

export const STORAGE_KEYS = {
  PROJECTS: 'pixora_studio_v1_projects',
  FAVORITE_TEMPLATES: 'pixora_studio_v1_favorite_templates',
  TEMPLATE_USAGE: 'pixora_studio_v1_template_usage',
  LIBRARY_ASSETS: 'pixora_studio_v1_library_assets',
  LIBRARY_FOLDERS: 'pixora_studio_v1_library_folders',
  BRAND_KIT: 'pixora_studio_v1_brand_kit',
  BRAND_PROFILES: 'pixora_studio_v1_brand_profiles',
  ACTIVE_BRAND_ID: 'pixora_studio_v1_active_brand_id',
  SOCIAL_POSTS: 'pixora_studio_v1_social_posts',
  SETTINGS: 'pixora_studio_v1_settings',
  AI_PROMPTS: 'pixora_studio_v1_ai_prompts',
} as const;

export const DEFAULT_BRAND_KIT: BrandKit = {
  id: 'brand_default',
  brandName: '',
  businessDescription: '',
  tagline: '',
  logoDataUrl: null,
  logoName: null,
  primaryColor: '#6D28D9',
  secondaryColor: '#18181B',
  accentColor: '#F59E0B',
  headingFont: 'Plus Jakarta Sans',
  bodyFont: 'DM Sans',
  updatedAt: null,
};

export function createDefaultBrandProfile(overrides?: Partial<BrandProfile>): BrandProfile {
  const now = new Date().toISOString();
  return {
    id: overrides?.id || generateId('brand'),
    brandName: overrides?.brandName ?? '',
    businessDescription: overrides?.businessDescription ?? '',
    tagline: overrides?.tagline ?? '',
    logoDataUrl: overrides?.logoDataUrl ?? null,
    logoName: overrides?.logoName ?? null,
    primaryColor: overrides?.primaryColor || '#6D28D9',
    secondaryColor: overrides?.secondaryColor || '#18181B',
    accentColor: overrides?.accentColor || '#F59E0B',
    headingFont: overrides?.headingFont || 'Plus Jakarta Sans',
    bodyFont: overrides?.bodyFont || 'DM Sans',
    createdAt: overrides?.createdAt || now,
    updatedAt: overrides?.updatedAt ?? null,
  };
}

export function getUserScopedKey(baseKey: string, uid?: string | null): string {
  return uid ? `${baseKey}__u_${uid}` : baseKey;
}

export const DEFAULT_SETTINGS: WorkspaceSettings = {
  displayName: '',
  creatorFocus: 'creator',
  appearance: 'light',
  language: 'en-US',
  currency: 'USD',
  timezone: 'UTC',
};

const ESTIMATED_QUOTA_BYTES = 5 * 1024 * 1024; // 5 MB standard browser localStorage budget

export function safeReadStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function safeWriteStorage<T>(key: string, value: T): { ok: boolean; error?: string } {
  try {
    const serialized = JSON.stringify(value);
    window.localStorage.setItem(key, serialized);
    return { ok: true };
  } catch (err) {
    const isQuotaError =
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' || err.code === 22 || err.code === 1014);
    return {
      ok: false,
      error: isQuotaError
        ? 'Local browser storage is full. Remove unused assets in Creative Library or clear old data in Settings.'
        : 'Unable to save to browser local storage.',
    };
  }
}

function getKeyByteLength(key: string): number {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return 0;
    return new Blob([raw]).size;
  } catch {
    return 0;
  }
}

export function calculateStorageBreakdown(
  editorDocsBytes = 0,
  uid?: string | null,
  libraryDbBytes?: number
): StorageBreakdown {
  const projectsBytes = getKeyByteLength(getUserScopedKey(STORAGE_KEYS.PROJECTS, uid));
  const libraryBytes =
    typeof libraryDbBytes === 'number'
      ? libraryDbBytes
      : getKeyByteLength(getUserScopedKey(STORAGE_KEYS.LIBRARY_ASSETS, uid));
  const brandBytes = getKeyByteLength(getUserScopedKey(STORAGE_KEYS.BRAND_KIT, uid));
  const settingsBytes =
    getKeyByteLength(getUserScopedKey(STORAGE_KEYS.SETTINGS, uid)) +
    getKeyByteLength(getUserScopedKey(STORAGE_KEYS.FAVORITE_TEMPLATES, uid)) +
    getKeyByteLength(getUserScopedKey(STORAGE_KEYS.TEMPLATE_USAGE, uid));
  const totalBytes =
    projectsBytes + editorDocsBytes + libraryBytes + brandBytes + settingsBytes;

  return {
    projectsBytes,
    editorDocsBytes,
    libraryBytes,
    brandBytes,
    settingsBytes,
    totalBytes,
    quotaEstimateBytes: ESTIMATED_QUOTA_BYTES,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function formatDateTime(iso: string, locale: WorkspaceLanguage = 'en-US'): string {
  try {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return 'Unknown date';
    return new Intl.DateTimeFormat(locale, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(date);
  } catch {
    return iso.slice(0, 10);
  }
}

export function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export interface ProcessedImageFile {
  dataUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
  mimeType: string;
}

/**
 * Reads an image file from the user's device and scales down oversized photos
 * so they remain crisp while fitting comfortably within browser localStorage.
 */
export function processImageFile(file: File, maxDimension = 1200): Promise<ProcessedImageFile> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please choose a valid image file (PNG, JPG, WebP, or SVG).'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected file.'));

    reader.onload = () => {
      const originalDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!originalDataUrl) {
        reject(new Error('File data was empty.'));
        return;
      }

      // Preserve SVGs cleanly without rasterizing
      if (file.type === 'image/svg+xml') {
        const sizeBytes = new Blob([originalDataUrl]).size;
        if (sizeBytes > 600 * 1024) {
          reject(new Error('SVG file is too large for local storage (limit 600 KB).'));
          return;
        }
        resolve({
          dataUrl: originalDataUrl,
          width: 512,
          height: 512,
          sizeBytes,
          mimeType: file.type,
        });
        return;
      }

      const img = new Image();
      img.onerror = () => reject(new Error('Unable to decode image file.'));
      img.onload = () => {
        const naturalWidth = img.naturalWidth || 800;
        const naturalHeight = img.naturalHeight || 800;

        let targetWidth = naturalWidth;
        let targetHeight = naturalHeight;

        if (naturalWidth > maxDimension || naturalHeight > maxDimension) {
          const scale = maxDimension / Math.max(naturalWidth, naturalHeight);
          targetWidth = Math.round(naturalWidth * scale);
          targetHeight = Math.round(naturalHeight * scale);
        }

        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext('2d');

        if (!ctx) {
          resolve({
            dataUrl: originalDataUrl,
            width: naturalWidth,
            height: naturalHeight,
            sizeBytes: new Blob([originalDataUrl]).size,
            mimeType: file.type,
          });
          return;
        }

        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
        const outputMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        const optimizedDataUrl =
          outputMime === 'image/jpeg'
            ? canvas.toDataURL('image/jpeg', 0.84)
            : canvas.toDataURL('image/png');

        const sizeBytes = new Blob([optimizedDataUrl]).size;
        if (sizeBytes > 1.5 * 1024 * 1024) {
          // Re-encode at lighter quality if still large
          const compactDataUrl = canvas.toDataURL('image/jpeg', 0.72);
          resolve({
            dataUrl: compactDataUrl,
            width: targetWidth,
            height: targetHeight,
            sizeBytes: new Blob([compactDataUrl]).size,
            mimeType: 'image/jpeg',
          });
          return;
        }

        resolve({
          dataUrl: optimizedDataUrl,
          width: targetWidth,
          height: targetHeight,
          sizeBytes,
          mimeType: outputMime,
        });
      };
      img.src = originalDataUrl;
    };

    reader.readAsDataURL(file);
  });
}

export function exportWorkspaceBackup(payload: {
  projects: Project[];
  favoriteTemplateIds: string[];
  libraryAssets: LibraryAsset[];
  brandKit: BrandKit;
  settings: WorkspaceSettings;
}): void {
  const backup = {
    application: 'PIXORA STUDIO',
    phase: 1,
    exportedAt: new Date().toISOString(),
    data: payload,
  };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `pixora-studio-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

/**
 * Computes WCAG 2.1 contrast ratio between two hex colors for accessible Brand Kit guidance.
 */
function hexToRgb(hex: string): [number, number, number] | null {
  const normalized = hex.replace('#', '').trim();
  if (normalized.length === 3) {
    const r = parseInt(normalized[0] + normalized[0], 16);
    const g = parseInt(normalized[1] + normalized[1], 16);
    const b = parseInt(normalized[2] + normalized[2], 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return [r, g, b];
  }
  if (normalized.length === 6) {
    const r = parseInt(normalized.slice(0, 2), 16);
    const g = parseInt(normalized.slice(2, 4), 16);
    const b = parseInt(normalized.slice(4, 6), 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return [r, g, b];
  }
  return null;
}

function relativeLuminance(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const rgbA = hexToRgb(hexA);
  const rgbB = hexToRgb(hexB);
  if (!rgbA || !rgbB) return 1;
  const lumA = relativeLuminance(rgbA);
  const lumB = relativeLuminance(rgbB);
  const brightest = Math.max(lumA, lumB);
  const darkest = Math.min(lumA, lumB);
  return (brightest + 0.05) / (darkest + 0.05);
}

export function isValidHexColor(value: string): boolean {
  return /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(value.trim());
}
