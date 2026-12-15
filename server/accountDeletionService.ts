import type { CollectionReference, Firestore, Query } from 'firebase-admin/firestore';
import { getAdminAuth, getAdminFirestore, type VerifiedAuthUser } from './firebaseAuth.ts';

export interface DeletionStepReport {
  step: string;
  ok: boolean;
  deletedCount: number;
  error?: string;
}

export interface AccountDeletionResult {
  ok: boolean;
  partialFailure: boolean;
  firestoreCleanupComplete: boolean;
  authDeleted: boolean;
  code:
    | 'ACCOUNT_DELETED'
    | 'FIREBASE_NOT_CONFIGURED'
    | 'FIRESTORE_CLEANUP_FAILED'
    | 'AUTH_DELETE_FAILED';
  message: string;
  steps: DeletionStepReport[];
}

const MAX_BATCH_DELETE = 400;

function toSafeAdminError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  const code = (err as { code?: string | number })?.code;
  const codeStr = code !== undefined ? String(code) : '';
  if (
    codeStr === '7' ||
    codeStr.includes('PERMISSION_DENIED') ||
    raw.includes('PERMISSION_DENIED') ||
    raw.includes('Missing or insufficient permissions')
  ) {
    return 'Server service account lacks required IAM permissions on Firebase project.';
  }
  if (codeStr.includes('auth/insufficient-permission') || raw.includes('insufficient-permission')) {
    return 'Server service account lacks Firebase Authentication admin permission.';
  }
  if (codeStr) {
    return `Operation failed (${codeStr}).`;
  }
  return 'Unexpected server error while processing deletion step.';
}

async function deleteQueryInBatches(db: Firestore, query: Query): Promise<number> {
  let totalDeleted = 0;
  while (true) {
    const snap = await query.limit(MAX_BATCH_DELETE).get();
    if (snap.empty) break;
    const batch = db.batch();
    for (const docSnap of snap.docs) {
      batch.delete(docSnap.ref);
    }
    await batch.commit();
    totalDeleted += snap.size;
    if (snap.size < MAX_BATCH_DELETE) break;
  }
  return totalDeleted;
}

async function deleteCollectionInBatches(
  db: Firestore,
  colRef: CollectionReference
): Promise<number> {
  let totalDeleted = 0;
  while (true) {
    const snap = await colRef.limit(MAX_BATCH_DELETE).get();
    if (snap.empty) break;
    const batch = db.batch();
    for (const docSnap of snap.docs) {
      batch.delete(docSnap.ref);
    }
    await batch.commit();
    totalDeleted += snap.size;
    if (snap.size < MAX_BATCH_DELETE) break;
  }
  return totalDeleted;
}

/**
 * Authoritatively deletes an authenticated user's Firestore data and Firebase Auth account.
 *
 * Security guarantees:
 * 1. Targets ONLY `authUser.uid` derived from a cryptographically verified Firebase ID token.
 * 2. Deletes all owned subcollections and associated top-level records before removing `/users/{uid}`.
 * 3. Deletes the Firebase Authentication account ONLY after all Firestore cleanup steps succeed,
 *    preventing orphaned user data and reporting partial failures transparently.
 */
export async function deleteAuthenticatedUserAccount(
  authUser: VerifiedAuthUser,
  onCleanupComplete?: (uid: string) => void
): Promise<AccountDeletionResult> {
  const adminDb = getAdminFirestore();
  const adminAuth = getAdminAuth();

  if (!adminDb || !adminAuth) {
    return {
      ok: false,
      partialFailure: false,
      firestoreCleanupComplete: false,
      authDeleted: false,
      code: 'FIREBASE_NOT_CONFIGURED',
      message: 'Firebase Admin SDK is not configured on the server.',
      steps: [],
    };
  }

  const uid = authUser.uid;
  const userRef = adminDb.doc(`users/${uid}`);
  const steps: DeletionStepReport[] = [];
  let profileReferralCode: string | null = null;

  // Step 1: Read user profile to capture referralCode before deletion
  try {
    const profileSnap = await userRef.get();
    if (profileSnap.exists) {
      const data = profileSnap.data() as Record<string, unknown> | undefined;
      if (typeof data?.referralCode === 'string' && data.referralCode.trim()) {
        profileReferralCode = data.referralCode.trim().toUpperCase();
      }
    }
    steps.push({ step: 'read_profile', ok: true, deletedCount: 0 });
  } catch (err) {
    steps.push({
      step: 'read_profile',
      ok: false,
      deletedCount: 0,
      error: toSafeAdminError(err),
    });
  }

  // Step 2: Delete all owned subcollections under /users/{uid} (projects, billingHistory, plus any discovered)
  const knownSubcollections = new Set<string>(['projects', 'billingHistory']);
  try {
    const discovered = await userRef.listCollections();
    for (const col of discovered) {
      knownSubcollections.add(col.id);
    }
  } catch (err) {
    steps.push({
      step: 'list_subcollections',
      ok: false,
      deletedCount: 0,
      error: toSafeAdminError(err),
    });
  }

  for (const subName of knownSubcollections) {
    try {
      const count = await deleteCollectionInBatches(adminDb, userRef.collection(subName));
      steps.push({ step: `subcollection:${subName}`, ok: true, deletedCount: count });
    } catch (err) {
      steps.push({
        step: `subcollection:${subName}`,
        ok: false,
        deletedCount: 0,
        error: toSafeAdminError(err),
      });
    }
  }

  // Step 3: Delete user-owned feedback documents
  try {
    const count = await deleteQueryInBatches(
      adminDb,
      adminDb.collection('feedback').where('uid', '==', uid)
    );
    steps.push({ step: 'collection:feedback', ok: true, deletedCount: count });
  } catch (err) {
    steps.push({
      step: 'collection:feedback',
      ok: false,
      deletedCount: 0,
      error: toSafeAdminError(err),
    });
  }

  // Step 4: Delete user-owned usageLogs documents
  try {
    const count = await deleteQueryInBatches(
      adminDb,
      adminDb.collection('usageLogs').where('uid', '==', uid)
    );
    steps.push({ step: 'collection:usageLogs', ok: true, deletedCount: count });
  } catch (err) {
    steps.push({
      step: 'collection:usageLogs',
      ok: false,
      deletedCount: 0,
      error: toSafeAdminError(err),
    });
  }

  // Step 5: Delete user's referralCodes documents (by ownerUid + profile referralCode)
  try {
    let count = await deleteQueryInBatches(
      adminDb,
      adminDb.collection('referralCodes').where('ownerUid', '==', uid)
    );
    if (profileReferralCode) {
      const codeRef = adminDb.doc(`referralCodes/${profileReferralCode}`);
      const codeSnap = await codeRef.get();
      if (codeSnap.exists && codeSnap.data()?.ownerUid === uid) {
        await codeRef.delete();
        count += 1;
      }
    }
    steps.push({ step: 'collection:referralCodes', ok: true, deletedCount: count });
  } catch (err) {
    steps.push({
      step: 'collection:referralCodes',
      ok: false,
      deletedCount: 0,
      error: toSafeAdminError(err),
    });
  }

  // Step 6: Delete user's own referral receipt (/referrals/{uid})
  try {
    const refReceipt = adminDb.doc(`referrals/${uid}`);
    const refSnap = await refReceipt.get();
    if (refSnap.exists) {
      await refReceipt.delete();
      steps.push({ step: 'doc:referrals', ok: true, deletedCount: 1 });
    } else {
      steps.push({ step: 'doc:referrals', ok: true, deletedCount: 0 });
    }
  } catch (err) {
    steps.push({
      step: 'doc:referrals',
      ok: false,
      deletedCount: 0,
      error: toSafeAdminError(err),
    });
  }

  // Step 7: Delete /users/{uid} profile document ONLY if all preceding cleanup steps succeeded
  const preProfileFailures = steps.filter((s) => !s.ok);
  if (preProfileFailures.length === 0) {
    try {
      const existingProfile = await userRef.get();
      if (existingProfile.exists) {
        await userRef.delete();
        steps.push({ step: 'doc:user_profile', ok: true, deletedCount: 1 });
      } else {
        steps.push({ step: 'doc:user_profile', ok: true, deletedCount: 0 });
      }
    } catch (err) {
      steps.push({
        step: 'doc:user_profile',
        ok: false,
        deletedCount: 0,
        error: toSafeAdminError(err),
      });
    }
  } else {
    steps.push({
      step: 'doc:user_profile',
      ok: false,
      deletedCount: 0,
      error: 'Skipped deleting user profile because earlier cleanup steps did not complete.',
    });
  }

  const allFirestoreSucceeded = steps.every((s) => s.ok);
  const anyStepDeleted = steps.some((s) => s.deletedCount > 0);

  if (!allFirestoreSucceeded) {
    steps.push({
      step: 'firebase_auth:deleteUser',
      ok: false,
      deletedCount: 0,
      error: 'Skipped Firebase Auth deletion because Firestore cleanup did not fully complete.',
    });
    const failedNames = steps
      .filter((s) => !s.ok)
      .map((s) => s.step)
      .join(', ');
    return {
      ok: false,
      partialFailure: anyStepDeleted,
      firestoreCleanupComplete: false,
      authDeleted: false,
      code: 'FIRESTORE_CLEANUP_FAILED',
      message: `Account deletion stopped before removing Firebase Authentication because cleanup failed at: ${failedNames}. Your login remains active so you can retry.`,
      steps,
    };
  }

  // Step 8: Delete Firebase Authentication user ONLY after authorized Firestore cleanup succeeds
  try {
    await adminAuth.deleteUser(uid);
    steps.push({ step: 'firebase_auth:deleteUser', ok: true, deletedCount: 1 });
  } catch (err) {
    const authCode = (err as { code?: string })?.code || '';
    if (authCode === 'auth/user-not-found') {
      steps.push({ step: 'firebase_auth:deleteUser', ok: true, deletedCount: 0 });
    } else {
      steps.push({
        step: 'firebase_auth:deleteUser',
        ok: false,
        deletedCount: 0,
        error: toSafeAdminError(err),
      });
      return {
        ok: false,
        partialFailure: true,
        firestoreCleanupComplete: true,
        authDeleted: false,
        code: 'AUTH_DELETE_FAILED',
        message:
          'Your Firestore workspace data was removed, but Firebase Authentication account deletion failed. Please retry or contact support.',
        steps,
      };
    }
  }

  onCleanupComplete?.(uid);

  return {
    ok: true,
    partialFailure: false,
    firestoreCleanupComplete: true,
    authDeleted: true,
    code: 'ACCOUNT_DELETED',
    message:
      'Your PIXORA STUDIO account, Firestore profile, subcollections, and associated data have been permanently deleted.',
    steps,
  };
}
