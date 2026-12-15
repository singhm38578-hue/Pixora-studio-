import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
  type Auth,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  type Firestore,
} from 'firebase/firestore';

export interface PublicFirebaseEnvConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  databaseId: string;
}

export interface FirebaseConfigStatus {
  configured: boolean;
  missingKeys: string[];
  projectId: string;
  databaseId: string;
  source: 'vite-env' | 'runtime-env' | 'unconfigured';
}

declare global {
  interface Window {
    __PIXORA_FIREBASE_CONFIG__?: Partial<PublicFirebaseEnvConfig> | null;
  }
}

const REQUIRED_ENV_PAIRS: Array<{
  envKey: string;
  field: keyof Omit<PublicFirebaseEnvConfig, 'databaseId'>;
}> = [
  { envKey: 'VITE_FIREBASE_API_KEY', field: 'apiKey' },
  { envKey: 'VITE_FIREBASE_AUTH_DOMAIN', field: 'authDomain' },
  { envKey: 'VITE_FIREBASE_PROJECT_ID', field: 'projectId' },
  { envKey: 'VITE_FIREBASE_STORAGE_BUCKET', field: 'storageBucket' },
  { envKey: 'VITE_FIREBASE_MESSAGING_SENDER_ID', field: 'messagingSenderId' },
  { envKey: 'VITE_FIREBASE_APP_ID', field: 'appId' },
];

function sanitizeEnvValue(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (
    !trimmed ||
    trimmed.startsWith('MY_FIREBASE_') ||
    trimmed.startsWith('YOUR_FIREBASE_') ||
    trimmed === 'undefined' ||
    trimmed === 'null'
  ) {
    return '';
  }
  return trimmed;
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
    const fromVite = sanitizeEnvValue(viteEnv[envKey]);
    const fromRuntime = sanitizeEnvValue(runtimeCfg?.[field]);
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
  };

  return {
    config,
    status: {
      configured: true,
      missingKeys: [],
      projectId: config.projectId,
      databaseId: config.databaseId,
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

  if (typeof window !== 'undefined') {
    void setPersistence(authInstance, browserLocalPersistence).catch((err) => {
      console.warn('Firebase Auth persistence fallback active:', err);
    });
  }
}

export const app: FirebaseApp | null = appInstance;
export const db: Firestore | null = dbInstance;
export const auth: Auth | null = authInstance;

export const googleProvider = new GoogleAuthProvider();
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
}): Promise<Record<string, string>> {
  if (!auth) return {};
  try {
    if (typeof auth.authStateReady === 'function') {
      await auth.authStateReady();
    }
    const user = auth.currentUser;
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
