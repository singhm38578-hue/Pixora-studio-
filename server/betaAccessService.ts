import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import type { BetaAccessStatus, BetaTesterEntry } from '../src/types/saas.ts';
import {
  firestoreDeleteDocument,
  firestoreGetDocument,
  firestoreListCollection,
  firestorePatchDocument,
  getAdminFirestore,
  getPublicFirebaseWebConfig,
  isVerifiedAdminUser,
  type VerifiedAuthUser,
} from './firebaseAuth.ts';

export class BetaAccessServiceError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'BetaAccessServiceError';
    this.status = status;
    this.code = code;
  }
}

function stripWrappingQuotesAndBrackets(raw: string): string {
  let val = raw.trim();
  for (let i = 0; i < 3; i += 1) {
    const prev = val;
    val = val.trim().replace(/^[<([]+|[>)\]]+$/g, '').trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'")) ||
      (val.startsWith('`') && val.endsWith('`'))
    ) {
      val = val.slice(1, -1).trim();
    }
    if (val === prev) break;
  }
  return val;
}

export function normalizeBetaEmail(raw: string): string {
  return stripWrappingQuotesAndBrackets(raw).trim().toLowerCase();
}

export function isValidBetaEmail(email: string): boolean {
  return (
    email.length >= 3 &&
    email.length <= 254 &&
    /^[^\s@"'`<>()]+@[^\s@"'`<>()]+\.[^\s@"'`<>()]{2,}$/.test(email)
  );
}

export function getBetaEmailDocId(email: string): string {
  const normalized = normalizeBetaEmail(email);
  return crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 32);
}

function readRawBetaAllowedEmails(): {
  raw: string;
  configSource: 'process_env' | 'dotenv_file' | 'unset';
} {
  const fromProcess = stripWrappingQuotesAndBrackets(process.env.BETA_ALLOWED_EMAILS || '');
  if (fromProcess && fromProcess !== 'MY_BETA_ALLOWED_EMAILS') {
    return { raw: fromProcess, configSource: 'process_env' };
  }

  try {
    const dotenvPath = path.resolve(process.cwd(), '.env');
    if (fs.existsSync(dotenvPath)) {
      const parsed = dotenv.parse(fs.readFileSync(dotenvPath, 'utf8'));
      const fromDotenv = stripWrappingQuotesAndBrackets(parsed.BETA_ALLOWED_EMAILS || '');
      if (fromDotenv && fromDotenv !== 'MY_BETA_ALLOWED_EMAILS') {
        return { raw: fromDotenv, configSource: 'dotenv_file' };
      }
    }
  } catch {
    // Ignore .env read issues and fail closed
  }

  return { raw: '', configSource: 'unset' };
}

export function getBetaAllowlistConfigInfo(): {
  configSource: 'process_env' | 'dotenv_file' | 'unset';
  count: number;
} {
  const { raw, configSource } = readRawBetaAllowedEmails();
  if (!raw) {
    return { configSource: 'unset', count: 0 };
  }
  const parsed = parseEnvAllowlistEmails();
  return { configSource, count: parsed.size };
}

export function parseEnvAllowlistEmails(): Set<string> {
  const { raw } = readRawBetaAllowedEmails();
  const out = new Set<string>();
  if (!raw || raw === 'MY_BETA_ALLOWED_EMAILS') {
    return out;
  }
  for (const part of raw.split(/[\s,;]+/)) {
    const cleaned = part.trim().replace(/^["'`<([]+|["'`>)\]]+$/g, '');
    const normalized = normalizeBetaEmail(cleaned);
    if (isValidBetaEmail(normalized)) {
      out.add(normalized);
    }
  }
  return out;
}

function summarizeSafeErrorCode(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err && (err as { code?: unknown }).code) {
    return String((err as { code: unknown }).code);
  }
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('PERMISSION_DENIED') || msg.includes('status 403')) return 'PERMISSION_DENIED';
  if (msg.includes('status 404') || msg.includes('NOT_FOUND')) return 'NOT_FOUND';
  if (msg.includes('status 401')) return 'UNAUTHENTICATED';
  return 'UPSTREAM_ERROR';
}

function logBetaAccessDecision(details: {
  uid: string;
  emailHashPrefix: string;
  emailVerified: boolean;
  isAdminClaim: boolean;
  envConfigSource: string;
  envAllowlistCount: number;
  adminFirestoreStatus: string;
  restFirestoreStatus: string;
  allowed: boolean;
  source: BetaAccessStatus['source'];
}): void {
  const uidPrefix = details.uid ? `${details.uid.slice(0, 6)}...` : 'none';
  console.info(
    `[beta-access] uid=${uidPrefix} hash=${details.emailHashPrefix} verified=${details.emailVerified} adminClaim=${details.isAdminClaim} envSource=${details.envConfigSource} envCount=${details.envAllowlistCount} adminDb=${details.adminFirestoreStatus} restDb=${details.restFirestoreStatus} decision=${details.allowed ? 'ALLOWED' : 'DENIED'} source=${details.source}`
  );
}

/**
 * Fail-closed server-enforced beta access gate.
 * Approved access comes only from:
 *   1. Cryptographically verified Firebase Admin custom claims (`admin: true` / `role: 'admin'`)
 *   2. Explicit server env allowlist (`BETA_ALLOWED_EMAILS`)
 *   3. Firestore `/betaAllowlist/{sha256(email)}` document with `status === 'active'`
 *
 * Never exposes other testers' emails or allowlist contents to non-admin callers.
 */
export async function checkUserBetaAccess(
  user: VerifiedAuthUser
): Promise<Omit<BetaAccessStatus, 'checked'>> {
  const { configSource: envConfigSource } = readRawBetaAllowedEmails();
  const envAllowlist = parseEnvAllowlistEmails();
  const normalized = user.email ? normalizeBetaEmail(user.email) : '';
  const entryId = normalized ? getBetaEmailDocId(normalized) : '';
  const emailHashPrefix = entryId ? entryId.slice(0, 10) : 'none';

  if (!user.emailVerified || !normalized) {
    logBetaAccessDecision({
      uid: user.uid,
      emailHashPrefix,
      emailVerified: user.emailVerified,
      isAdminClaim: user.isAdminClaim,
      envConfigSource,
      envAllowlistCount: envAllowlist.size,
      adminFirestoreStatus: 'skipped',
      restFirestoreStatus: 'skipped',
      allowed: false,
      source: 'none',
    });
    return {
      allowed: false,
      isAdmin: false,
      mode: 'allowlist',
      source: 'none',
      reason: 'A verified Google account email address is required for private beta access.',
    };
  }

  if (await isVerifiedAdminUser(user)) {
    logBetaAccessDecision({
      uid: user.uid,
      emailHashPrefix,
      emailVerified: user.emailVerified,
      isAdminClaim: true,
      envConfigSource,
      envAllowlistCount: envAllowlist.size,
      adminFirestoreStatus: 'skipped',
      restFirestoreStatus: 'skipped',
      allowed: true,
      source: 'admin_claim',
    });
    return {
      allowed: true,
      isAdmin: true,
      mode: 'allowlist',
      source: 'admin_claim',
    };
  }

  if (envAllowlist.has(normalized)) {
    logBetaAccessDecision({
      uid: user.uid,
      emailHashPrefix,
      emailVerified: user.emailVerified,
      isAdminClaim: false,
      envConfigSource,
      envAllowlistCount: envAllowlist.size,
      adminFirestoreStatus: 'skipped',
      restFirestoreStatus: 'skipped',
      allowed: true,
      source: 'env_allowlist',
    });
    return {
      allowed: true,
      isAdmin: false,
      mode: 'allowlist',
      source: 'env_allowlist',
    };
  }

  let adminFirestoreStatus = 'unconfigured';
  let restFirestoreStatus = 'unattempted';

  // Check Firestore /betaAllowlist/{entryId} via Admin SDK or caller-scoped REST GET
  const adminDb = getAdminFirestore();
  if (adminDb) {
    try {
      const snap = await adminDb.doc(`betaAllowlist/${entryId}`).get();
      if (snap.exists) {
        const data = snap.data() as Record<string, unknown> | undefined;
        if (
          data &&
          normalizeBetaEmail(String(data.email || '')) === normalized &&
          data.status === 'active'
        ) {
          logBetaAccessDecision({
            uid: user.uid,
            emailHashPrefix,
            emailVerified: user.emailVerified,
            isAdminClaim: false,
            envConfigSource,
            envAllowlistCount: envAllowlist.size,
            adminFirestoreStatus: 'active_match',
            restFirestoreStatus: 'skipped',
            allowed: true,
            source: 'firestore_allowlist',
          });
          return {
            allowed: true,
            isAdmin: false,
            mode: 'allowlist',
            source: 'firestore_allowlist',
          };
        }
        adminFirestoreStatus = `exists_${String(data?.status || 'invalid')}`;
      } else {
        adminFirestoreStatus = 'not_found';
      }
    } catch (err) {
      adminFirestoreStatus = summarizeSafeErrorCode(err);
    }
  }

  try {
    const doc = await firestoreGetDocument(`betaAllowlist/${entryId}`, user.rawToken);
    if (
      doc.exists &&
      doc.data &&
      normalizeBetaEmail(String(doc.data.email || '')) === normalized &&
      doc.data.status === 'active'
    ) {
      logBetaAccessDecision({
        uid: user.uid,
        emailHashPrefix,
        emailVerified: user.emailVerified,
        isAdminClaim: false,
        envConfigSource,
        envAllowlistCount: envAllowlist.size,
        adminFirestoreStatus,
        restFirestoreStatus: 'active_match',
        allowed: true,
        source: 'firestore_allowlist',
      });
      return {
        allowed: true,
        isAdmin: false,
        mode: 'allowlist',
        source: 'firestore_allowlist',
      };
    }
    restFirestoreStatus = doc.exists ? `exists_${String(doc.data?.status || 'invalid')}` : 'not_found';
  } catch (err) {
    restFirestoreStatus = summarizeSafeErrorCode(err);
  }

  logBetaAccessDecision({
    uid: user.uid,
    emailHashPrefix,
    emailVerified: user.emailVerified,
    isAdminClaim: false,
    envConfigSource,
    envAllowlistCount: envAllowlist.size,
    adminFirestoreStatus,
    restFirestoreStatus,
    allowed: false,
    source: 'none',
  });

  return {
    allowed: false,
    isAdmin: false,
    mode: 'allowlist',
    source: 'none',
    reason:
      'Your Google account is not yet on the approved PIXORA STUDIO closed-beta tester allowlist. Contact the project organizer to request tester access.',
  };
}

function isRulesOrPermissionError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('status 403') ||
    msg.includes('Missing or insufficient permissions')
  );
}

export async function listBetaTesters(
  adminUser: VerifiedAuthUser
): Promise<{
  testers: BetaTesterEntry[];
  firestoreAvailable: boolean;
  notice?: string;
}> {
  if (!(await isVerifiedAdminUser(adminUser))) {
    throw new BetaAccessServiceError(
      403,
      'ADMIN_REQUIRED',
      'Administrator custom claims are required to inspect the beta tester allowlist.'
    );
  }

  const envEntries: BetaTesterEntry[] = Array.from(parseEnvAllowlistEmails())
    .sort()
    .map((email) => ({
      id: `env_${getBetaEmailDocId(email)}`,
      email,
      status: 'active',
      note: 'Configured via server BETA_ALLOWED_EMAILS',
      source: 'env',
    }));

  const firestoreEntries: BetaTesterEntry[] = [];
  let firestoreAvailable = true;
  let notice: string | undefined;

  const adminDb = getAdminFirestore();
  let readViaAdmin = false;
  if (adminDb) {
    try {
      const snap = await adminDb.collection('betaAllowlist').limit(200).get();
      snap.forEach((docSnap) => {
        const data = docSnap.data() as Record<string, unknown>;
        if (typeof data.email !== 'string') return;
        firestoreEntries.push({
          id: docSnap.id,
          email: normalizeBetaEmail(data.email),
          status: data.status === 'revoked' ? 'revoked' : 'active',
          note: typeof data.note === 'string' ? data.note : undefined,
          source: 'firestore',
          addedByUid: typeof data.addedByUid === 'string' ? data.addedByUid : undefined,
          createdAt: typeof data.createdAt === 'string' ? data.createdAt : undefined,
          updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : undefined,
        });
      });
      readViaAdmin = true;
    } catch {
      readViaAdmin = false;
    }
  }

  if (!readViaAdmin) {
    try {
      const docs = await firestoreListCollection('betaAllowlist', adminUser.rawToken, 200);
      for (const { id, data } of docs) {
        if (typeof data.email !== 'string') continue;
        firestoreEntries.push({
          id,
          email: normalizeBetaEmail(data.email),
          status: data.status === 'revoked' ? 'revoked' : 'active',
          note: typeof data.note === 'string' ? data.note : undefined,
          source: 'firestore',
          addedByUid: typeof data.addedByUid === 'string' ? data.addedByUid : undefined,
          createdAt: typeof data.createdAt === 'string' ? data.createdAt : undefined,
          updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : undefined,
        });
      }
    } catch (err) {
      firestoreAvailable = false;
      const projectId = getPublicFirebaseWebConfig().projectId || 'pixora-studio-5b8dd';
      notice = isRulesOrPermissionError(err)
        ? `Firestore /betaAllowlist rules are not yet published to ${projectId}. Deploy firestore.rules to enable dynamic tester management.`
        : 'Could not read Firestore /betaAllowlist collection right now.';
    }
  }

  firestoreEntries.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));

  return {
    testers: [...firestoreEntries, ...envEntries],
    firestoreAvailable,
    notice,
  };
}

export async function upsertBetaTester(
  adminUser: VerifiedAuthUser,
  input: { email: string; note?: string; status?: 'active' | 'revoked' }
): Promise<BetaTesterEntry> {
  if (!(await isVerifiedAdminUser(adminUser))) {
    throw new BetaAccessServiceError(
      403,
      'ADMIN_REQUIRED',
      'Administrator custom claims are required to update the beta tester allowlist.'
    );
  }

  const normalizedEmail = normalizeBetaEmail(input.email || '');
  if (!isValidBetaEmail(normalizedEmail)) {
    throw new BetaAccessServiceError(
      400,
      'INVALID_INPUT',
      'Enter a valid Google account email address (e.g., tester@example.com).'
    );
  }

  const entryId = getBetaEmailDocId(normalizedEmail);
  const status: 'active' | 'revoked' = input.status === 'revoked' ? 'revoked' : 'active';
  const cleanNote = (input.note || '').trim().slice(0, 120);
  const nowIso = new Date().toISOString();

  const adminDb = getAdminFirestore();
  let wroteViaAdmin = false;
  let existingCreatedAt = nowIso;

  if (adminDb) {
    try {
      const ref = adminDb.doc(`betaAllowlist/${entryId}`);
      const existing = await ref.get();
      if (existing.exists) {
        const prev = existing.data() as Record<string, unknown> | undefined;
        if (typeof prev?.createdAt === 'string') existingCreatedAt = prev.createdAt;
      }
      await ref.set(
        {
          id: entryId,
          email: normalizedEmail,
          status,
          note: cleanNote,
          addedByUid: adminUser.uid,
          createdAt: existingCreatedAt,
          updatedAt: nowIso,
        },
        { merge: true }
      );
      wroteViaAdmin = true;
    } catch {
      wroteViaAdmin = false;
    }
  }

  if (!wroteViaAdmin) {
    try {
      try {
        const existingDoc = await firestoreGetDocument(`betaAllowlist/${entryId}`, adminUser.rawToken);
        if (existingDoc.exists && typeof existingDoc.data?.createdAt === 'string') {
          existingCreatedAt = existingDoc.data.createdAt;
        }
      } catch {
        // Ignore missing doc on initial add
      }

      await firestorePatchDocument(
        `betaAllowlist/${entryId}`,
        {
          id: entryId,
          email: normalizedEmail,
          status,
          note: cleanNote,
          addedByUid: adminUser.uid,
          createdAt: existingCreatedAt,
          updatedAt: nowIso,
        },
        adminUser.rawToken
      );
    } catch (err) {
      const projectId = getPublicFirebaseWebConfig().projectId || 'pixora-studio-5b8dd';
      if (isRulesOrPermissionError(err)) {
        throw new BetaAccessServiceError(
          503,
          'RULES_DEPLOYMENT_REQUIRED',
          `Deploy updated firestore.rules (including /betaAllowlist) to ${projectId} before adding dynamic testers, or set BETA_ALLOWED_EMAILS in server secrets.`
        );
      }
      throw new BetaAccessServiceError(
        502,
        'UPSTREAM_ERROR',
        'Could not save beta tester entry to Firestore.'
      );
    }
  }

  return {
    id: entryId,
    email: normalizedEmail,
    status,
    note: cleanNote,
    source: 'firestore',
    addedByUid: adminUser.uid,
    createdAt: existingCreatedAt,
    updatedAt: nowIso,
  };
}

export async function deleteBetaTester(
  adminUser: VerifiedAuthUser,
  rawEntryId: string
): Promise<void> {
  if (!(await isVerifiedAdminUser(adminUser))) {
    throw new BetaAccessServiceError(
      403,
      'ADMIN_REQUIRED',
      'Administrator custom claims are required to remove beta testers.'
    );
  }

  const entryId = rawEntryId.trim();
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(entryId)) {
    throw new BetaAccessServiceError(400, 'INVALID_INPUT', 'Invalid allowlist entry ID.');
  }
  if (entryId.startsWith('env_')) {
    throw new BetaAccessServiceError(
      400,
      'ENV_ENTRY_READONLY',
      'Environment-configured emails must be edited in BETA_ALLOWED_EMAILS server secrets.'
    );
  }

  const adminDb = getAdminFirestore();
  let deletedViaAdmin = false;
  if (adminDb) {
    try {
      await adminDb.doc(`betaAllowlist/${entryId}`).delete();
      deletedViaAdmin = true;
    } catch {
      deletedViaAdmin = false;
    }
  }

  if (!deletedViaAdmin) {
    try {
      await firestoreDeleteDocument(`betaAllowlist/${entryId}`, adminUser.rawToken);
    } catch (err) {
      const projectId = getPublicFirebaseWebConfig().projectId || 'pixora-studio-5b8dd';
      if (isRulesOrPermissionError(err)) {
        throw new BetaAccessServiceError(
          503,
          'RULES_DEPLOYMENT_REQUIRED',
          `Deploy updated firestore.rules to ${projectId} to manage /betaAllowlist entries.`
        );
      }
      throw new BetaAccessServiceError(
        502,
        'UPSTREAM_ERROR',
        'Could not delete beta tester entry from Firestore.'
      );
    }
  }
}
