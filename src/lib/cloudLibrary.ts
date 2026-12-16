import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadString,
} from 'firebase/storage';
import { db, firebaseConfigStatus, storage } from './firebase';
import type { LibraryAsset } from '../types/workspace';

export interface CloudAssetSyncResult {
  ok: boolean;
  storagePath?: string;
  cloudUrl?: string;
  error?: string;
  requiresRulesDeploy?: boolean;
  storageDisabled?: boolean;
}

export function isCloudStorageEnabled(): boolean {
  return Boolean(firebaseConfigStatus.storageEnabled);
}

function extensionFromMime(mimeType?: string): string {
  if (!mimeType) return 'png';
  const normalized = mimeType.toLowerCase();
  if (normalized.includes('jpeg') || normalized.includes('jpg')) return 'jpg';
  if (normalized.includes('webp')) return 'webp';
  if (normalized.includes('svg')) return 'svg';
  return 'png';
}

function classifyFirebaseError(err: unknown): { message: string; requiresRulesDeploy: boolean } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  if (
    lower.includes('storage/unauthorized') ||
    lower.includes('permission-denied') ||
    lower.includes('missing or insufficient permissions')
  ) {
    return {
      message: `Cloud sync blocked by Firebase security rules on ${firebaseConfigStatus.projectId || 'pixora-studio-5b8dd'}. Deploy storage.rules and firestore.rules to enable cloud asset sync.`,
      requiresRulesDeploy: true,
    };
  }
  if (lower.includes('storage/bucket-not-found') || lower.includes('storage/object-not-found')) {
    return {
      message: 'Firebase Storage bucket is not initialized yet for this project. Assets remain safely stored locally.',
      requiresRulesDeploy: false,
    };
  }
  return {
    message: raw || 'Could not sync asset to Firebase Cloud.',
    requiresRulesDeploy: false,
  };
}

/**
 * Uploads an image asset to Firebase Storage under strict per-user ownership path
 * `users/{uid}/library/{assetId}.{ext}` and stores metadata under `/users/{uid}/libraryAssets/{assetId}`.
 */
export async function uploadLibraryAssetToCloud(
  uid: string,
  asset: LibraryAsset
): Promise<CloudAssetSyncResult> {
  if (!isCloudStorageEnabled()) {
    return {
      ok: false,
      storageDisabled: true,
      error:
        'Cloud Library Storage uploads are paused for this zero-budget beta (Firebase Storage & Blaze billing are disabled). Assets remain saved locally in your browser IndexedDB.',
    };
  }
  if (!uid) {
    return { ok: false, error: 'Sign in with Google to sync assets to Cloud Library.' };
  }
  if (!db) {
    return { ok: false, error: 'Firebase Firestore is not configured.' };
  }

  let storagePath = asset.storagePath;
  let cloudUrl = asset.cloudUrl;

  try {
    if (asset.kind === 'image' && asset.dataUrl) {
      if (!storage) {
        return { ok: false, error: 'Firebase Storage is not initialized.' };
      }
      const ext = extensionFromMime(asset.mimeType);
      storagePath = `users/${uid}/library/${asset.id}.${ext}`;
      const objectRef = ref(storage, storagePath);
      await uploadString(objectRef, asset.dataUrl, 'data_url', {
        contentType: asset.mimeType || 'image/png',
        customMetadata: {
          ownerId: uid,
          assetId: asset.id,
        },
      });
      cloudUrl = await getDownloadURL(objectRef);
    }

    const metaRef = doc(db, 'users', uid, 'libraryAssets', asset.id);
    await setDoc(
      metaRef,
      {
        id: asset.id,
        ownerId: uid,
        name: (asset.name.trim() || 'Untitled Asset').slice(0, 140),
        category: asset.category,
        kind: asset.kind,
        folderId: asset.folderId ?? null,
        colorValue: asset.colorValue ?? null,
        width: asset.width ?? null,
        height: asset.height ?? null,
        sizeBytes: asset.sizeBytes,
        mimeType: asset.mimeType ?? null,
        favorite: Boolean(asset.favorite),
        storagePath: storagePath ?? null,
        cloudUrl: cloudUrl ?? null,
        createdAt: asset.createdAt,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    return {
      ok: true,
      storagePath: storagePath ?? undefined,
      cloudUrl: cloudUrl ?? undefined,
    };
  } catch (error) {
    const classified = classifyFirebaseError(error);
    return {
      ok: false,
      error: classified.message,
      requiresRulesDeploy: classified.requiresRulesDeploy,
    };
  }
}

export async function deleteLibraryAssetFromCloud(
  uid: string,
  asset: Pick<LibraryAsset, 'id' | 'storagePath'>
): Promise<{ ok: boolean; error?: string }> {
  if (!isCloudStorageEnabled() || !uid || !db) return { ok: true };
  try {
    if (asset.storagePath && storage) {
      try {
        await deleteObject(ref(storage, asset.storagePath));
      } catch {
        // Object may already have been deleted or never uploaded
      }
    }
    await deleteDoc(doc(db, 'users', uid, 'libraryAssets', asset.id));
    return { ok: true };
  } catch (error) {
    const classified = classifyFirebaseError(error);
    return { ok: false, error: classified.message };
  }
}

export async function fetchUserCloudLibraryAssets(uid: string): Promise<LibraryAsset[]> {
  if (!isCloudStorageEnabled() || !uid || !db) return [];
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'libraryAssets'));
    const assets: LibraryAsset[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      if (!data || typeof data.name !== 'string') return;
      assets.push({
        id: typeof data.id === 'string' ? data.id : docSnap.id,
        name: data.name,
        category:
          data.category === 'logos' ||
          data.category === 'backgrounds' ||
          data.category === 'saved' ||
          data.category === 'uploaded'
            ? data.category
            : 'uploaded',
        kind: data.kind === 'color' ? 'color' : 'image',
        dataUrl: typeof data.cloudUrl === 'string' ? data.cloudUrl : undefined,
        colorValue: typeof data.colorValue === 'string' ? data.colorValue : undefined,
        width: typeof data.width === 'number' ? data.width : undefined,
        height: typeof data.height === 'number' ? data.height : undefined,
        sizeBytes: typeof data.sizeBytes === 'number' ? data.sizeBytes : 0,
        mimeType: typeof data.mimeType === 'string' ? data.mimeType : undefined,
        favorite: Boolean(data.favorite),
        createdAt: typeof data.createdAt === 'string' ? data.createdAt : new Date().toISOString(),
        folderId: typeof data.folderId === 'string' ? data.folderId : null,
        storagePath: typeof data.storagePath === 'string' ? data.storagePath : undefined,
        cloudUrl: typeof data.cloudUrl === 'string' ? data.cloudUrl : undefined,
        syncStatus: 'cloud',
      });
    });
    return assets;
  } catch {
    return [];
  }
}
