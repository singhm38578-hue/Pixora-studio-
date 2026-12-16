import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  getAuth,
  GoogleAuthProvider,
  inMemoryPersistence,
  setPersistence,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  type Firestore,
} from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';

export interface PublicFirebaseEnvConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  databaseId: string;
  storageEnabled?: boolean;
}

export interface FirebaseConfigStatus {
  configured: boolean;
  missingKeys: string[];
  projectId: string;
  databaseId: string;
  storageEnabled: boolean;
  source: 'vite-env' | 'runtime-env' | 'unconfigured';
}

declare global {
  interface Window {
    __PIXORA_FIREBASE_CONFIG__?: Partial<PublicFirebaseEnvConfig> | null;
  }
}

const REQUIRED_ENV_PAIRS: Array<{
  envKey: string;
  field: keyof Omit<PublicFirebaseEnvConfig, 'databaseId' | 'storageEnabled'>;
}> = [
  { envKey: 'VITE_FIREBASE_API_KEY', field: 'apiKey' },
  { envKey: 'VITE_FIREBASE_AUTH_DOMAIN', field: 'authDomain' },
  { envKey: 'VITE_FIREBASE_PROJECT_ID', field: 'projectId' },
  { envKey: 'VITE_FIREBASE_STORAGE_BUCKET', field: 'storageBucket' },
  { envKey: 'VITE_FIREBASE_MESSAGING_SENDER_ID', field: 'messagingSenderId' },
  { envKey: 'VITE_FIREBASE_APP_ID', field: 'appId' },
];

function sanitizeEnvValue(raw: unknown, envKey?: string): string {
  if (typeof raw !== 'string') return '';
  let value = raw.trim();
  if (!value) return '';

  // Safely strip accidental copy-paste wrappers from Firebase Console JS snippets
  // (e.g. `"AIza...",`, `'AIza...',`, `AIza...,`, or surrounding whitespace/semicolons).
  for (let i = 0; i < 3; i += 1) {
    const prev = value;
    value = value.trim().replace(/[,;]+$/, '').trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'")) ||
      (value.startsWith('`') && value.endsWith('`'))
    ) {
      value = value.slice(1, -1).trim();
    }
    if (value === prev) break;
  }

  if (
    !value ||
    value.startsWith('MY_FIREBASE_') ||
    value.startsWith('YOUR_FIREBASE_') ||
    value === 'undefined' ||
    value === 'null'
  ) {
    return '';
  }

  if (envKey === 'VITE_FIREBASE_API_KEY' && /[\s,"'`]/.test(value)) {
    return '';
  }

  return value;
}

function readRuntimeInjectedConfig(): Partial<PublicFirebaseEnvConfig> | null {
  if (typeof window === 'undefined') return null;
  const injected = window.__PIXORA_FIREBASE_CONFIG__;
  if (!injected || typeof injected !== 'object') return null;
  return injected;
}

function resolveFirebaseConfig(): {
  config: PublicFirebaseEnvConfig | null;
  status: FirebaseConfigStatus;
} {
  const viteEnv = (import.meta.env ?? {}) as Record<string, unknown>;
  const runtimeCfg = readRuntimeInjectedConfig();

  const resolved: Record<string, string> = {};
  let usedVite = false;
  let usedRuntime = false;

  for (const { envKey, field } of REQUIRED_ENV_PAIRS) {
    const fromVite = sanitizeEnvValue(viteEnv[envKey], envKey);
    const fromRuntime = sanitizeEnvValue(runtimeCfg?.[field], envKey);
    if (fromVite) {
      resolved[field] = fromVite;
      usedVite = true;
    } else if (fromRuntime) {
      resolved[field] = fromRuntime;
      usedRuntime = true;
    } else {
      resolved[field] = '';
    }
  }

  const rawDbId =
    sanitizeEnvValue(viteEnv.VITE_FIREBASE_DATABASE_ID) ||
    sanitizeEnvValue(runtimeCfg?.databaseId) ||
    '(default)';
  const databaseId = rawDbId === '' ? '(default)' : rawDbId;

  const viteStorageFlag = sanitizeEnvValue(viteEnv.VITE_FIREBASE_STORAGE_ENABLED).toLowerCase();
  const storageEnabled =
    viteStorageFlag === 'true' || runtimeCfg?.storageEnabled === true;

  const missingKeys = REQUIRED_ENV_PAIRS.filter(({ field }) => !resolved[field]).map(
    ({ envKey }) => envKey
  );

  if (missingKeys.length > 0) {
    return {
      config: null,
      status: {
        configured: false,
        missingKeys,
        projectId: resolved.projectId || '',
        databaseId,
        storageEnabled,
        source: 'unconfigured',
      },
    };
  }

  const config: PublicFirebaseEnvConfig = {
    apiKey: resolved.apiKey,
    authDomain: resolved.authDomain,
    projectId: resolved.projectId,
    storageBucket: resolved.storageBucket,
    messagingSenderId: resolved.messagingSenderId,
    appId: resolved.appId,
    databaseId,
    storageEnabled,
  };

  return {
    config,
    status: {
      configured: true,
      missingKeys: [],
      projectId: config.projectId,
      databaseId: config.databaseId,
      storageEnabled,
      source: usedVite ? 'vite-env' : usedRuntime ? 'runtime-env' : 'unconfigured',
    },
  };
}

const resolvedFirebase = resolveFirebaseConfig();

export const firebaseConfigStatus: FirebaseConfigStatus = resolvedFirebase.status;
export const isFirebaseConfigured: boolean = resolvedFirebase.status.configured;

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let storageInstance: FirebaseStorage | null = null;

if (resolvedFirebase.config) {
  const cfg = resolvedFirebase.config;
  appInstance =
    getApps().length > 0
      ? getApp()
      : initializeApp({
          apiKey: cfg.apiKey,
          authDomain: cfg.authDomain,
          projectId: cfg.projectId,
          storageBucket: cfg.storageBucket,
          messagingSenderId: cfg.messagingSenderId,
          appId: cfg.appId,
        });

  dbInstance =
    !cfg.databaseId || cfg.databaseId === '(default)'
      ? getFirestore(appInstance)
      : getFirestore(appInstance, cfg.databaseId);

  authInstance = getAuth(appInstance);
  storageInstance = getStorage(appInstance);
}

export const app: FirebaseApp | null = appInstance;
export const db: Firestore | null = dbInstance;
export const auth: Auth | null = authInstance;
export const storage: FirebaseStorage | null = storageInstance;

let persistenceReadyPromise: Promise<void> | null = null;

/**
 * Ensures Firebase Auth persistence is configured once before popup/redirect sign-in
 * or session restoration. Falls back gracefully on browsers with restricted storage.
 */
export function ensureAuthPersistenceReady(): Promise<void> {
  if (!authInstance || typeof window === 'undefined') {
    return Promise.resolve();
  }
  if (persistenceReadyPromise) {
    return persistenceReadyPromise;
  }
  const activeAuth = authInstance;
  persistenceReadyPromise = setPersistence(activeAuth, browserLocalPersistence)
    .catch(() => setPersistence(activeAuth, browserSessionPersistence))
    .catch(() => setPersistence(activeAuth, inMemoryPersistence))
    .catch(() => {
      // Proceed with default Firebase Auth persistence if all explicit overrides fail
    });
  return persistenceReadyPromise;
}

if (typeof window !== 'undefined' && authInstance) {
  void ensureAuthPersistenceReady();
}

export const googleProvider = new GoogleAuthProvider();
googleProvider.addScope('email');
googleProvider.addScope('profile');
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const currentUser = auth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo:
        currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

/**
 * Waits for Firebase Auth persistence restoration before reading the current user
 * and returning a verified ID token Authorization header.
 */
export async function getAuthHeaders(options?: {
  forceRefresh?: boolean;
  user?: User | null;
}): Promise<Record<string, string>> {
  if (!auth) return {};
  try {
    await ensureAuthPersistenceReady();
    if (typeof auth.authStateReady === 'function') {
      await auth.authStateReady();
    }
    const user = options?.user ?? auth.currentUser;
    if (!user) return {};
    const token = await user.getIdToken(Boolean(options?.forceRefresh));
    if (!token) return {};
    return { Authorization: `Bearer ${token}` };
  } catch {
    return {};
  }
}

async function testConnection(): Promise<void> {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error(
        `Please check your Firebase configuration for project "${firebaseConfigStatus.projectId}". Firestore client is offline.`
      );
    }
    // Expected permission-denied or not-found confirms live Firestore connectivity
  }
}

if (typeof window !== 'undefined' && dbInstance) {
  void testConnection();
}
