import type express from 'express';
import { getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

export interface PublicFirebaseRuntimeConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  databaseId: string;
  storageEnabled: boolean;
}

export interface ServerFirebaseStatus {
  configured: boolean;
  clientConfigReady: boolean;
  missingKeys: string[];
  projectId: string | null;
  databaseId: string;
  storageEnabled: boolean;
}

export function isCloudStorageEnabled(): boolean {
  const raw =
    process.env.FIREBASE_STORAGE_ENABLED ?? process.env.VITE_FIREBASE_STORAGE_ENABLED ?? '';
  return raw.trim().toLowerCase() === 'true';
}

const REQUIRED_PUBLIC_ENV_PAIRS: Array<{
  envKey: string;
  field: keyof Omit<PublicFirebaseRuntimeConfig, 'databaseId'>;
}> = [
  { envKey: 'VITE_FIREBASE_API_KEY', field: 'apiKey' },
  { envKey: 'VITE_FIREBASE_AUTH_DOMAIN', field: 'authDomain' },
  { envKey: 'VITE_FIREBASE_PROJECT_ID', field: 'projectId' },
  { envKey: 'VITE_FIREBASE_STORAGE_BUCKET', field: 'storageBucket' },
  { envKey: 'VITE_FIREBASE_MESSAGING_SENDER_ID', field: 'messagingSenderId' },
  { envKey: 'VITE_FIREBASE_APP_ID', field: 'appId' },
];

function sanitizeEnvString(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let val = raw.trim();
  if (!val) return '';

  // Safely strip accidental copy-paste wrappers from Firebase Console JS snippets
  // (e.g. `"AIza...",`, `'AIza...',`, `AIza...,`, or surrounding whitespace/semicolons).
  for (let i = 0; i < 3; i += 1) {
    const prev = val;
    val = val.trim().replace(/[,;]+$/, '').trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'")) ||
      (val.startsWith('`') && val.endsWith('`'))
    ) {
      val = val.slice(1, -1).trim();
    }
    if (val === prev) break;
  }

  if (
    !val ||
    val.startsWith('MY_FIREBASE_') ||
    val.startsWith('YOUR_FIREBASE_') ||
    val === 'undefined' ||
    val === 'null'
  ) {
    return '';
  }
  return val;
}

function cleanEnv(name: string): string {
  const val = sanitizeEnvString(process.env[name]);
  if (name === 'VITE_FIREBASE_API_KEY' && val && /[\s,"'`]/.test(val)) {
    return '';
  }
  return val;
}

/**
 * Returns ONLY the 7 public Firebase Web App configuration values from environment variables.
 * Never exposes private secrets, API keys for Gemini, or service account credentials.
 */
export function getPublicFirebaseWebConfig(): {
  configured: boolean;
  missingKeys: string[];
  projectId: string | null;
  databaseId: string;
  config: PublicFirebaseRuntimeConfig | null;
} {
  const values: Record<string, string> = {};
  const missingKeys: string[] = [];

  for (const { envKey, field } of REQUIRED_PUBLIC_ENV_PAIRS) {
    const val = cleanEnv(envKey);
    values[field] = val;
    if (!val) {
      missingKeys.push(envKey);
    }
  }

  const databaseId = cleanEnv('VITE_FIREBASE_DATABASE_ID') || '(default)';
  const projectId = values.projectId || null;
  const storageEnabled = isCloudStorageEnabled();

  if (missingKeys.length > 0) {
    return {
      configured: false,
      missingKeys,
      projectId,
      databaseId,
      config: null,
    };
  }

  return {
    configured: true,
    missingKeys: [],
    projectId,
    databaseId,
    config: {
      apiKey: values.apiKey,
      authDomain: values.authDomain,
      projectId: values.projectId,
      storageBucket: values.storageBucket,
      messagingSenderId: values.messagingSenderId,
      appId: values.appId,
      databaseId,
      storageEnabled,
    },
  };
}

export function getServerFirebaseStatus(): ServerFirebaseStatus {
  const pub = getPublicFirebaseWebConfig();
  return {
    configured: Boolean(pub.projectId),
    clientConfigReady: pub.configured,
    missingKeys: pub.missingKeys,
    projectId: pub.projectId,
    databaseId: pub.databaseId,
    storageEnabled: isCloudStorageEnabled(),
  };
}

export function isServerFirebaseConfigured(): boolean {
  return Boolean(getPublicFirebaseWebConfig().projectId);
}

let cachedAdminApp: App | null = null;
let cachedAdminProjectId: string | null = null;
let cachedAdminAuth: Auth | null = null;
let cachedAdminDb: Firestore | null = null;
let cachedAdminDbKey: string | null = null;

function getOrInitAdminApp(): { app: App; projectId: string; databaseId: string } | null {
  const { projectId, databaseId } = getPublicFirebaseWebConfig();
  if (!projectId) {
    return null;
  }

  if (cachedAdminApp && cachedAdminProjectId === projectId) {
    return { app: cachedAdminApp, projectId, databaseId };
  }

  const appName = `pixora-admin-${projectId}`;
  const existing = getApps().find((a) => a.name === appName);
  cachedAdminApp = existing ?? initializeApp({ projectId }, appName);
  cachedAdminProjectId = projectId;
  cachedAdminAuth = getAuth(cachedAdminApp);
  cachedAdminDb = null;
  cachedAdminDbKey = null;
  return { app: cachedAdminApp, projectId, databaseId };
}

export function getAdminAuth(): Auth | null {
  const ctx = getOrInitAdminApp();
  if (!ctx) return null;
  if (!cachedAdminAuth) {
    cachedAdminAuth = getAuth(ctx.app);
  }
  return cachedAdminAuth;
}

function getVerifiedAdminAuth(): Auth | null {
  return getAdminAuth();
}

/**
 * Trusted server-side Firestore Admin SDK handle (Application Default Credentials).
 * Used exclusively by verified backend routes for authoritative usage, quota, and billing writes.
 */
export function getAdminFirestore(): Firestore | null {
  const ctx = getOrInitAdminApp();
  if (!ctx) return null;
  const dbKey = `${ctx.projectId}:${ctx.databaseId}`;
  if (cachedAdminDb && cachedAdminDbKey === dbKey) {
    return cachedAdminDb;
  }
  cachedAdminDb =
    !ctx.databaseId || ctx.databaseId === '(default)'
      ? getFirestore(ctx.app)
      : getFirestore(ctx.app, ctx.databaseId);
  cachedAdminDbKey = dbKey;
  return cachedAdminDb;
}

export interface VerifiedAuthUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  isAdminClaim: boolean;
  rawToken: string;
}

export async function verifyFirebaseBearerToken(
  req: express.Request
): Promise<VerifiedAuthUser | null> {
  const adminAuth = getVerifiedAdminAuth();
  if (!adminAuth) {
    return null;
  }

  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.length < 20) {
    return null;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.uid) return null;
    const isAdminClaim = decoded.admin === true || decoded.role === 'admin';
    return {
      uid: decoded.uid,
      email: typeof decoded.email === 'string' ? decoded.email : '',
      emailVerified: decoded.email_verified === true,
      isAdminClaim,
      rawToken: token,
    };
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : 'verify_failed';
    console.warn(`[firebase-auth] Bearer ID token verification rejected (${code})`);
    return null;
  }
}

export function getFirestoreRestBaseUrl(): string {
  const { projectId, databaseId } = getPublicFirebaseWebConfig();
  if (!projectId) {
    throw new Error('VITE_FIREBASE_PROJECT_ID is not configured on the server.');
  }
  return `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${databaseId}/documents`;
}

export function getFirestoreDocResourceName(relativePath: string): string {
  const { projectId, databaseId } = getPublicFirebaseWebConfig();
  if (!projectId) {
    throw new Error('VITE_FIREBASE_PROJECT_ID is not configured on the server.');
  }
  const clean = relativePath.replace(/^\/+/, '');
  return `projects/${projectId}/databases/${databaseId}/documents/${clean}`;
}

export type FirestoreValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { timestampValue: string }
  | { nullValue: null };

export function fromFirestoreValue(val: Record<string, unknown> | undefined): unknown {
  if (!val) return undefined;
  if ('stringValue' in val) return String(val.stringValue);
  if ('integerValue' in val) return Number.parseInt(String(val.integerValue), 10);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('timestampValue' in val) return String(val.timestampValue);
  if ('nullValue' in val) return null;
  return undefined;
}

export function parseFirestoreDocument(docJson: {
  name?: string;
  fields?: Record<string, Record<string, unknown>>;
}): { id: string; data: Record<string, unknown> } {
  const name = docJson.name || '';
  const id = name.split('/').pop() || '';
  const data: Record<string, unknown> = {};
  const fields = docJson.fields || {};
  for (const [key, rawVal] of Object.entries(fields)) {
    data[key] = fromFirestoreValue(rawVal);
  }
  return { id, data };
}

export function toFirestoreFields(obj: Record<string, unknown>): Record<string, FirestoreValue> {
  const out: Record<string, FirestoreValue> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val === undefined) continue;
    if (val === null) {
      out[key] = { nullValue: null };
    } else if (typeof val === 'string') {
      out[key] = { stringValue: val };
    } else if (typeof val === 'boolean') {
      out[key] = { booleanValue: val };
    } else if (typeof val === 'number') {
      if (Number.isInteger(val)) {
        out[key] = { integerValue: String(val) };
      } else {
        out[key] = { doubleValue: val };
      }
    }
  }
  return out;
}

export async function firestoreGetDocument(
  relativePath: string,
  rawToken: string
): Promise<{ exists: boolean; id: string; data: Record<string, unknown> | null }> {
  const clean = relativePath.replace(/^\/+/, '');
  const url = `${getFirestoreRestBaseUrl()}/${clean}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${rawToken}`,
    },
  });

  if (res.status === 404) {
    return { exists: false, id: clean.split('/').pop() || '', data: null };
  }
  if (!res.ok) {
    throw new Error(`Firestore GET ${clean} failed with status ${res.status}`);
  }
  const json = (await res.json()) as {
    name?: string;
    fields?: Record<string, Record<string, unknown>>;
  };
  const parsed = parseFirestoreDocument(json);
  return { exists: true, id: parsed.id, data: parsed.data };
}

export async function firestoreListCollection(
  collectionName: string,
  rawToken: string,
  pageSize = 300
): Promise<Array<{ id: string; data: Record<string, unknown> }>> {
  const clean = collectionName.replace(/^\/+/, '');
  const url = `${getFirestoreRestBaseUrl()}/${clean}?pageSize=${Math.min(500, Math.max(1, pageSize))}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${rawToken}`,
    },
  });

  if (res.status === 404) return [];
  if (!res.ok) {
    throw new Error(`Firestore LIST ${clean} failed with status ${res.status}`);
  }
  const json = (await res.json()) as {
    documents?: Array<{ name?: string; fields?: Record<string, Record<string, unknown>> }>;
  };
  return (json.documents ?? []).map(parseFirestoreDocument);
}

export async function firestorePatchDocument(
  relativePath: string,
  obj: Record<string, unknown>,
  rawToken: string
): Promise<void> {
  const clean = relativePath.replace(/^\/+/, '');
  const fieldPaths = Object.keys(obj)
    .map((key) => `updateMask.fieldPaths=${encodeURIComponent(key)}`)
    .join('&');
  const url = `${getFirestoreRestBaseUrl()}/${clean}${fieldPaths ? `?${fieldPaths}` : ''}`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${rawToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      fields: toFirestoreFields(obj),
    }),
  });
  if (!res.ok) {
    throw new Error(`Firestore PATCH ${clean} failed with status ${res.status}`);
  }
}

export async function firestoreDeleteDocument(
  relativePath: string,
  rawToken: string
): Promise<void> {
  const clean = relativePath.replace(/^\/+/, '');
  const url = `${getFirestoreRestBaseUrl()}/${clean}`;
  const res = await fetch(url, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${rawToken}`,
    },
  });
  if (res.status === 404) return;
  if (!res.ok) {
    throw new Error(`Firestore DELETE ${clean} failed with status ${res.status}`);
  }
}

/**
 * Strictly verifies administrator access using cryptographically signed Firebase Auth
 * custom claims (`admin: true` or `role: 'admin'`) and verified email status.
 * Never relies on hardcoded emails or client-editable profile documents.
 */
export async function isVerifiedAdminUser(user: VerifiedAuthUser): Promise<boolean> {
  return Boolean(user.emailVerified && user.isAdminClaim);
}
