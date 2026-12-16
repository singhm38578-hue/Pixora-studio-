import type { CanvasBackgroundConfig, LibraryAsset, ProjectDocument } from '../types/workspace';

const DB_NAME = 'pixora_studio_db_v1';
const DB_VERSION = 3;
const DOCS_STORE = 'project_documents';
const DRAFTS_STORE = 'project_drafts';
const ASSETS_STORE = 'library_assets';
const FALLBACK_DOC_PREFIX = 'pixora_studio_v1_doc_';
const FALLBACK_DRAFT_PREFIX = 'pixora_studio_v1_draft_';

interface StoredLibraryAssetsRecord {
  scopeKey: string;
  assets: LibraryAsset[];
  sizeBytes: number;
  updatedAt: string;
}

export interface ProjectRecoveryDraft {
  projectId: string;
  canvasJson: Record<string, unknown>;
  background: CanvasBackgroundConfig;
  width: number;
  height: number;
  updatedAt: string;
  sizeBytes: number;
}

/**
 * Storage adapter contract so PIXORA STUDIO can seamlessly add cloud sync
 * or team workspaces in future phases without refactoring the editor UI.
 */
export interface ProjectStorageAdapter {
  saveDocument: (
    docInput: Omit<ProjectDocument, 'sizeBytes'>
  ) => Promise<{ ok: boolean; document?: ProjectDocument; error?: string }>;
  loadDocument: (projectId: string) => Promise<ProjectDocument | null>;
  deleteDocument: (projectId: string) => Promise<void>;
  saveDraft: (
    draftInput: Omit<ProjectRecoveryDraft, 'sizeBytes'>
  ) => Promise<{ ok: boolean; draft?: ProjectRecoveryDraft }>;
  loadDraft: (projectId: string) => Promise<ProjectRecoveryDraft | null>;
  clearDraft: (projectId: string) => Promise<void>;
}

function isIndexedDbSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIndexedDbSupported()) {
      reject(new Error('IndexedDB is unavailable in this browser context.'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(DOCS_STORE)) {
        db.createObjectStore(DOCS_STORE, { keyPath: 'projectId' });
      }
      if (!db.objectStoreNames.contains(DRAFTS_STORE)) {
        db.createObjectStore(DRAFTS_STORE, { keyPath: 'projectId' });
      }
      if (!db.objectStoreNames.contains(ASSETS_STORE)) {
        db.createObjectStore(ASSETS_STORE, { keyPath: 'scopeKey' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Unable to open PIXORA STUDIO local database.'));
  });
}

export function estimatePayloadBytes(payload: unknown): number {
  try {
    return new Blob([JSON.stringify(payload)]).size;
  } catch {
    return 0;
  }
}

export async function saveProjectDocument(
  docInput: Omit<ProjectDocument, 'sizeBytes'>
): Promise<{ ok: boolean; document?: ProjectDocument; error?: string }> {
  const sizeBytes = estimatePayloadBytes(docInput);
  const fullDoc: ProjectDocument = { ...docInput, sizeBytes };

  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([DOCS_STORE, DRAFTS_STORE], 'readwrite');
      tx.objectStore(DOCS_STORE).put(fullDoc);
      // Clear any pending crash-recovery draft once a full save succeeds
      tx.objectStore(DRAFTS_STORE).delete(fullDoc.projectId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to write project document.'));
      tx.onabort = () => reject(tx.error ?? new Error('Storage write aborted.'));
    });
    db.close();
    try {
      window.localStorage.removeItem(`${FALLBACK_DRAFT_PREFIX}${fullDoc.projectId}`);
    } catch {
      // Ignore fallback draft cleanup
    }
    return { ok: true, document: fullDoc };
  } catch {
    try {
      window.localStorage.setItem(
        `${FALLBACK_DOC_PREFIX}${fullDoc.projectId}`,
        JSON.stringify(fullDoc)
      );
      window.localStorage.removeItem(`${FALLBACK_DRAFT_PREFIX}${fullDoc.projectId}`);
      return { ok: true, document: fullDoc };
    } catch {
      return {
        ok: false,
        error:
          'Unable to save design data locally. Your browser storage may be full or restricted.',
      };
    }
  }
}

export async function getProjectDocument(projectId: string): Promise<ProjectDocument | null> {
  try {
    const db = await openDatabase();
    const result = await new Promise<ProjectDocument | null>((resolve, reject) => {
      const tx = db.transaction(DOCS_STORE, 'readonly');
      const req = tx.objectStore(DOCS_STORE).get(projectId);
      req.onsuccess = () => resolve((req.result as ProjectDocument | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error('Failed to load project document.'));
    });
    db.close();
    if (result) return result;
  } catch {
    // Fall through to localStorage fallback
  }

  try {
    const raw = window.localStorage.getItem(`${FALLBACK_DOC_PREFIX}${projectId}`);
    if (!raw) return null;
    return JSON.parse(raw) as ProjectDocument;
  } catch {
    return null;
  }
}

export async function saveProjectDraft(
  draftInput: Omit<ProjectRecoveryDraft, 'sizeBytes'>
): Promise<{ ok: boolean; draft?: ProjectRecoveryDraft }> {
  const sizeBytes = estimatePayloadBytes(draftInput);
  const fullDraft: ProjectRecoveryDraft = { ...draftInput, sizeBytes };

  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(DRAFTS_STORE, 'readwrite');
      tx.objectStore(DRAFTS_STORE).put(fullDraft);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to write autosave draft.'));
    });
    db.close();
    return { ok: true, draft: fullDraft };
  } catch {
    try {
      window.localStorage.setItem(
        `${FALLBACK_DRAFT_PREFIX}${fullDraft.projectId}`,
        JSON.stringify(fullDraft)
      );
      return { ok: true, draft: fullDraft };
    } catch {
      return { ok: false };
    }
  }
}

export async function getProjectDraft(projectId: string): Promise<ProjectRecoveryDraft | null> {
  try {
    const db = await openDatabase();
    const result = await new Promise<ProjectRecoveryDraft | null>((resolve, reject) => {
      const tx = db.transaction(DRAFTS_STORE, 'readonly');
      const req = tx.objectStore(DRAFTS_STORE).get(projectId);
      req.onsuccess = () => resolve((req.result as ProjectRecoveryDraft | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error('Failed to read autosave draft.'));
    });
    db.close();
    if (result) return result;
  } catch {
    // Fall through to localStorage fallback
  }

  try {
    const raw = window.localStorage.getItem(`${FALLBACK_DRAFT_PREFIX}${projectId}`);
    if (!raw) return null;
    return JSON.parse(raw) as ProjectRecoveryDraft;
  } catch {
    return null;
  }
}

export async function clearProjectDraft(projectId: string): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(DRAFTS_STORE, 'readwrite');
      tx.objectStore(DRAFTS_STORE).delete(projectId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to delete autosave draft.'));
    });
    db.close();
  } catch {
    // Ignore IndexedDB unavailability
  }

  try {
    window.localStorage.removeItem(`${FALLBACK_DRAFT_PREFIX}${projectId}`);
  } catch {
    // Ignore fallback cleanup
  }
}

export async function duplicateProjectDocument(
  sourceProjectId: string,
  targetProjectId: string
): Promise<ProjectDocument | null> {
  const existing = await getProjectDocument(sourceProjectId);
  if (!existing) return null;

  const { ok, document } = await saveProjectDocument({
    projectId: targetProjectId,
    canvasJson: existing.canvasJson,
    background: existing.background,
    width: existing.width,
    height: existing.height,
    thumbnailDataUrl: existing.thumbnailDataUrl,
    updatedAt: new Date().toISOString(),
  });

  return ok && document ? document : null;
}

export async function deleteProjectDocument(projectId: string): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([DOCS_STORE, DRAFTS_STORE], 'readwrite');
      tx.objectStore(DOCS_STORE).delete(projectId);
      tx.objectStore(DRAFTS_STORE).delete(projectId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to delete project document.'));
    });
    db.close();
  } catch {
    // Ignore IndexedDB unavailability
  }

  try {
    window.localStorage.removeItem(`${FALLBACK_DOC_PREFIX}${projectId}`);
    window.localStorage.removeItem(`${FALLBACK_DRAFT_PREFIX}${projectId}`);
  } catch {
    // Ignore localStorage cleanup failure
  }
}

export async function clearAllProjectDocuments(): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([DOCS_STORE, DRAFTS_STORE], 'readwrite');
      tx.objectStore(DOCS_STORE).clear();
      tx.objectStore(DRAFTS_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to clear project documents.'));
    });
    db.close();
  } catch {
    // Ignore IndexedDB unavailability
  }

  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (
        key &&
        (key.startsWith(FALLBACK_DOC_PREFIX) || key.startsWith(FALLBACK_DRAFT_PREFIX))
      ) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((key) => window.localStorage.removeItem(key));
  } catch {
    // Ignore localStorage cleanup failure
  }
}

export async function getTotalEditorDbBytes(): Promise<number> {
  let total = 0;

  try {
    const db = await openDatabase();
    total = await new Promise<number>((resolve, reject) => {
      const tx = db.transaction([DOCS_STORE, DRAFTS_STORE], 'readonly');
      const docsReq = tx.objectStore(DOCS_STORE).getAll();
      const draftsReq = tx.objectStore(DRAFTS_STORE).getAll();
      let docsSum = 0;
      let draftsSum = 0;
      docsReq.onsuccess = () => {
        const docs = (docsReq.result as ProjectDocument[] | undefined) ?? [];
        docsSum = docs.reduce((acc, doc) => acc + (doc.sizeBytes || 0), 0);
      };
      draftsReq.onsuccess = () => {
        const drafts = (draftsReq.result as ProjectRecoveryDraft[] | undefined) ?? [];
        draftsSum = drafts.reduce((acc, draft) => acc + (draft.sizeBytes || 0), 0);
      };
      tx.oncomplete = () => resolve(docsSum + draftsSum);
      tx.onerror = () => reject(tx.error ?? new Error('Failed to measure editor DB bytes.'));
    });
    db.close();
  } catch {
    total = 0;
  }

  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (
        key &&
        (key.startsWith(FALLBACK_DOC_PREFIX) || key.startsWith(FALLBACK_DRAFT_PREFIX))
      ) {
        const raw = window.localStorage.getItem(key);
        if (raw) total += new Blob([raw]).size;
      }
    }
  } catch {
    // Ignore fallback measurement failure
  }

  return total;
}

export async function saveLibraryAssetsToDb(
  scopeKey: string,
  assets: LibraryAsset[]
): Promise<{ ok: boolean; error?: string }> {
  const sizeBytes = estimatePayloadBytes(assets);
  const record: StoredLibraryAssetsRecord = {
    scopeKey,
    assets,
    sizeBytes,
    updatedAt: new Date().toISOString(),
  };

  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(ASSETS_STORE, 'readwrite');
      tx.objectStore(ASSETS_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to write library assets.'));
      tx.onabort = () => reject(tx.error ?? new Error('Library asset write aborted.'));
    });
    db.close();
    // Free up limited 5 MB localStorage once assets are safely stored in IndexedDB
    try {
      window.localStorage.removeItem(scopeKey);
    } catch {
      // Ignore cleanup errors
    }
    return { ok: true };
  } catch {
    try {
      window.localStorage.setItem(scopeKey, JSON.stringify(assets));
      return { ok: true };
    } catch {
      return {
        ok: false,
        error:
          'Unable to save uploaded photos locally. Your browser storage may be full or restricted.',
      };
    }
  }
}

export async function getLibraryAssetsFromDb(scopeKey: string): Promise<LibraryAsset[]> {
  try {
    const db = await openDatabase();
    const record = await new Promise<StoredLibraryAssetsRecord | null>((resolve, reject) => {
      const tx = db.transaction(ASSETS_STORE, 'readonly');
      const req = tx.objectStore(ASSETS_STORE).get(scopeKey);
      req.onsuccess = () =>
        resolve((req.result as StoredLibraryAssetsRecord | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error('Failed to read library assets.'));
    });
    db.close();
    if (record && Array.isArray(record.assets)) {
      return record.assets;
    }
  } catch {
    // Fall through to legacy localStorage migration check
  }

  try {
    const raw = window.localStorage.getItem(scopeKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const legacyAssets = parsed as LibraryAsset[];
    if (legacyAssets.length > 0) {
      void saveLibraryAssetsToDb(scopeKey, legacyAssets);
    }
    return legacyAssets;
  } catch {
    return [];
  }
}

export async function clearLibraryAssetsFromDb(scopeKey: string): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(ASSETS_STORE, 'readwrite');
      tx.objectStore(ASSETS_STORE).delete(scopeKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to clear library assets.'));
    });
    db.close();
  } catch {
    // Ignore IndexedDB unavailability
  }

  try {
    window.localStorage.removeItem(scopeKey);
  } catch {
    // Ignore localStorage cleanup failure
  }
}

export async function getLibraryAssetsDbBytes(scopeKey: string): Promise<number> {
  try {
    const db = await openDatabase();
    const record = await new Promise<StoredLibraryAssetsRecord | null>((resolve, reject) => {
      const tx = db.transaction(ASSETS_STORE, 'readonly');
      const req = tx.objectStore(ASSETS_STORE).get(scopeKey);
      req.onsuccess = () =>
        resolve((req.result as StoredLibraryAssetsRecord | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error('Failed to measure library assets.'));
    });
    db.close();
    if (record && typeof record.sizeBytes === 'number') {
      return record.sizeBytes;
    }
  } catch {
    // Fall back to localStorage size
  }

  try {
    const raw = window.localStorage.getItem(scopeKey);
    return raw ? new Blob([raw]).size : 0;
  } catch {
    return 0;
  }
}

export const localIndexedDbStorageAdapter: ProjectStorageAdapter = {
  saveDocument: saveProjectDocument,
  loadDocument: getProjectDocument,
  deleteDocument: deleteProjectDocument,
  saveDraft: saveProjectDraft,
  loadDraft: getProjectDraft,
  clearDraft: clearProjectDraft,
};
