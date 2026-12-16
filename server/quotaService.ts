import crypto from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import {
  buildQuotaSummary,
  getCurrentPeriodKey,
  getNextPeriodResetIso,
  getPlanDisplayName,
  normalizePlanId,
  PLAN_LIMITS,
} from '../src/lib/saas/plans.ts';
import type { AITokenUsage } from '../src/types/ai.ts';
import type { PlanId, QuotaSummary, UsageEventType } from '../src/types/saas.ts';
import { AIServiceError } from './aiService.ts';
import {
  firestoreGetDocument,
  getAdminFirestore,
  type VerifiedAuthUser,
} from './firebaseAuth.ts';

export interface ServerUserUsageSnapshot {
  exists: boolean;
  plan: PlanId;
  aiMonthlyUsed: number;
  aiMonthlyPeriod: string;
  aiTotalUsed: number;
  aiTotalTokens: number;
  exportsCount: number;
}

// Per-UID in-memory monthly counter guard (protects against race conditions or transient Firestore Admin IAM unavailability)
const fallbackUsageCache = new Map<string, { period: string; used: number }>();

export function clearFallbackUsageCacheForUser(uid: string): void {
  fallbackUsageCache.delete(uid);
}

const ALLOWED_NON_AI_ACTIVITY_EVENTS = new Set<UsageEventType>([
  'export_png',
  'export_jpg',
  'project_create',
  'share_export',
]);

export function isPaymentGatewayConfigured(): boolean {
  const secret = (process.env.BILLING_WEBHOOK_SECRET || '').trim();
  const provider = (process.env.BILLING_PROVIDER || '').trim();
  return Boolean(secret && provider && secret !== 'MY_BILLING_WEBHOOK_SECRET');
}

export function evaluateQuotaGate(params: {
  plan: PlanId;
  aiMonthlyUsed: number;
  aiMonthlyPeriod: string;
  currentPeriod?: string;
}): {
  allowed: boolean;
  effectiveMonthlyUsed: number;
  limit: number;
  remaining: number;
  period: string;
  resetDateIso: string;
} {
  const period = params.currentPeriod || getCurrentPeriodKey();
  const limits = PLAN_LIMITS[params.plan] ?? PLAN_LIMITS.free;
  const effectiveMonthlyUsed =
    params.aiMonthlyPeriod === period ? Math.max(0, params.aiMonthlyUsed) : 0;
  const remaining = Math.max(0, limits.monthlyAiCredits - effectiveMonthlyUsed);

  return {
    allowed: remaining > 0,
    effectiveMonthlyUsed,
    limit: limits.monthlyAiCredits,
    remaining,
    period,
    resetDateIso: getNextPeriodResetIso(),
  };
}

export async function fetchServerUserUsageSnapshot(
  user: VerifiedAuthUser
): Promise<ServerUserUsageSnapshot> {
  const currentPeriod = getCurrentPeriodKey();
  const cached = fallbackUsageCache.get(user.uid);
  const cachedUsed = cached && cached.period === currentPeriod ? cached.used : 0;

  // Prefer Admin SDK Firestore read; fall back to caller-scoped REST GET (enforced by firestore.rules)
  const adminDb = getAdminFirestore();
  if (adminDb) {
    try {
      const snap = await adminDb.doc(`users/${user.uid}`).get();
      if (snap.exists) {
        const data = snap.data() as Record<string, unknown>;
        const period = String(data.aiMonthlyPeriod || currentPeriod);
        const monthlyUsed = Number(data.aiMonthlyUsed || 0);
        return {
          exists: true,
          plan: normalizePlanId(data.plan),
          aiMonthlyUsed: period === currentPeriod ? Math.max(monthlyUsed, cachedUsed) : cachedUsed,
          aiMonthlyPeriod: currentPeriod,
          aiTotalUsed: Number(data.aiTotalUsed || 0),
          aiTotalTokens: Number(data.aiTotalTokens || 0),
          exportsCount: Number(data.exportsCount || 0),
        };
      }
    } catch {
      // Fall back to caller-authenticated REST GET if Admin SDK IAM is not yet granted
    }
  }

  try {
    const doc = await firestoreGetDocument(`users/${user.uid}`, user.rawToken);
    if (doc.exists && doc.data) {
      const period = String(doc.data.aiMonthlyPeriod || currentPeriod);
      const monthlyUsed = Number(doc.data.aiMonthlyUsed || 0);
      return {
        exists: true,
        plan: normalizePlanId(doc.data.plan),
        aiMonthlyUsed: period === currentPeriod ? Math.max(monthlyUsed, cachedUsed) : cachedUsed,
        aiMonthlyPeriod: currentPeriod,
        aiTotalUsed: Number(doc.data.aiTotalUsed || 0),
        aiTotalTokens: Number(doc.data.aiTotalTokens || 0),
        exportsCount: Number(doc.data.exportsCount || 0),
      };
    }
  } catch {
    // Fall back to conservative Free defaults if Firestore profile isn't created yet
  }

  return {
    exists: false,
    plan: 'free',
    aiMonthlyUsed: cachedUsed,
    aiMonthlyPeriod: currentPeriod,
    aiTotalUsed: cachedUsed,
    aiTotalTokens: 0,
    exportsCount: 0,
  };
}

export async function getServerQuotaSummary(user: VerifiedAuthUser): Promise<QuotaSummary> {
  const snap = await fetchServerUserUsageSnapshot(user);
  return buildQuotaSummary({
    plan: snap.plan,
    aiMonthlyUsed: snap.aiMonthlyUsed,
    aiMonthlyPeriod: snap.aiMonthlyPeriod,
    aiTotalUsed: snap.aiTotalUsed,
    aiTotalTokens: snap.aiTotalTokens,
    exportsCount: snap.exportsCount,
    gatewayConfigured: isPaymentGatewayConfigured(),
  });
}

export async function enforceServerAIQuota(
  user: VerifiedAuthUser,
  eventType: UsageEventType,
  feature: string
): Promise<ServerUserUsageSnapshot> {
  const snap = await fetchServerUserUsageSnapshot(user);
  const gate = evaluateQuotaGate({
    plan: snap.plan,
    aiMonthlyUsed: snap.aiMonthlyUsed,
    aiMonthlyPeriod: snap.aiMonthlyPeriod,
  });

  if (!gate.allowed) {
    void recordUsageLogOnly(user, {
      eventType,
      feature,
      status: 'quota_blocked',
      errorCode: 'FREE_QUOTA_EXCEEDED',
    });

    throw new AIServiceError(429, {
      code: 'FREE_QUOTA_EXCEEDED',
      error:
        snap.plan === 'free'
          ? `You have used all ${gate.limit} monthly AI actions on the Free Plan. Your Free quota resets on ${gate.resetDateIso.slice(0, 10)}. You can continue using the full design editor, templates, and exports for free.`
          : `You have reached your monthly ${getPlanDisplayName(snap.plan)} AI quota (${gate.limit} actions). Your quota resets on ${gate.resetDateIso.slice(0, 10)}.`,
      retryable: false,
      quota: {
        plan: snap.plan,
        used: gate.effectiveMonthlyUsed,
        limit: gate.limit,
        remaining: 0,
        resetDateIso: gate.resetDateIso,
      },
    });
  }

  return snap;
}

function generateServerLogId(): string {
  return `srv_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
}

/**
 * Writes an authoritative usage event via Firebase Admin SDK ONLY.
 * Client-side writes to /usageLogs are denied by firestore.rules.
 */
export async function recordUsageLogOnly(
  user: VerifiedAuthUser,
  params: {
    eventType: UsageEventType;
    feature: string;
    model?: string;
    estimatedTokens?: number;
    estimatedCostUsd?: number;
    status: 'success' | 'quota_blocked' | 'error';
    errorCode?: string;
  }
): Promise<void> {
  const adminDb = getAdminFirestore();
  if (!adminDb) return;

  const logId = generateServerLogId();
  const payload: Record<string, unknown> = {
    uid: user.uid,
    eventType: params.eventType,
    feature: params.feature.slice(0, 60),
    estimatedTokens: Math.max(0, Math.round(params.estimatedTokens ?? 0)),
    estimatedCostUsd: Math.max(0, Number(params.estimatedCostUsd ?? 0)),
    status: params.status,
    createdAt: FieldValue.serverTimestamp(),
  };
  if (params.model) payload.model = params.model.slice(0, 60);
  if (params.errorCode) payload.errorCode = params.errorCode.slice(0, 60);

  try {
    await adminDb.doc(`usageLogs/${logId}`).set(payload);
  } catch {
    // Non-fatal if Admin SDK IAM role (roles/datastore.user) is not yet granted on the user's project
  }
}

/**
 * Records a sanitized client or UI error report via Firebase Admin SDK ONLY.
 */
export async function recordVerifiedErrorReport(
  user: VerifiedAuthUser,
  params: {
    feature: string;
    errorCode: string;
  }
): Promise<{ accepted: boolean; persisted: boolean }> {
  const adminDb = getAdminFirestore();
  if (!adminDb) {
    return { accepted: true, persisted: false };
  }

  const logId = generateServerLogId();
  const payload = {
    uid: user.uid,
    eventType: 'error_report' as const,
    feature: params.feature.trim().replace(/[^a-zA-Z0-9_ ./:-]/g, '').slice(0, 60) || 'client',
    estimatedTokens: 0,
    estimatedCostUsd: 0,
    status: 'error' as const,
    errorCode: params.errorCode.trim().replace(/[^a-zA-Z0-9_.:-]/g, '_').slice(0, 60) || 'CLIENT_ERROR',
    createdAt: FieldValue.serverTimestamp(),
  };

  try {
    await adminDb.doc(`usageLogs/${logId}`).set(payload);
    return { accepted: true, persisted: true };
  } catch {
    return { accepted: true, persisted: false };
  }
}

/**
 * Authoritatively logs non-AI workspace activity (exports, project creation, share)
 * via Firebase Admin SDK so clients never write to /usageLogs or mutate exportsCount directly.
 */
export async function recordVerifiedActivityEvent(
  user: VerifiedAuthUser,
  params: {
    eventType: UsageEventType;
    feature: string;
    status: 'success' | 'error';
    errorCode?: string;
  }
): Promise<{ accepted: boolean; persisted: boolean }> {
  if (!ALLOWED_NON_AI_ACTIVITY_EVENTS.has(params.eventType)) {
    return { accepted: false, persisted: false };
  }

  const adminDb = getAdminFirestore();
  if (!adminDb) {
    return { accepted: true, persisted: false };
  }

  const logId = generateServerLogId();
  const isExport = params.eventType === 'export_png' || params.eventType === 'export_jpg';
  const logPayload: Record<string, unknown> = {
    uid: user.uid,
    eventType: params.eventType,
    feature: params.feature.slice(0, 60),
    estimatedTokens: 0,
    estimatedCostUsd: 0,
    status: params.status,
    createdAt: FieldValue.serverTimestamp(),
  };
  if (params.errorCode) {
    logPayload.errorCode = params.errorCode.slice(0, 60);
  }

  try {
    const batch = adminDb.batch();
    batch.set(adminDb.doc(`usageLogs/${logId}`), logPayload);
    if (isExport && params.status === 'success') {
      batch.update(adminDb.doc(`users/${user.uid}`), {
        exportsCount: FieldValue.increment(1),
        lastActiveAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
    await batch.commit();
    return { accepted: true, persisted: true };
  } catch {
    return { accepted: true, persisted: false };
  }
}

/**
 * Authoritatively commits AI token usage, estimated cost, and atomic quota counter increments
 * via Firebase Admin SDK batch write (client-side mutations to usage fields are denied by firestore.rules).
 */
export async function recordSuccessfulAIUsage(
  user: VerifiedAuthUser,
  snap: ServerUserUsageSnapshot,
  params: {
    eventType: UsageEventType;
    feature: string;
    model: string;
    tokenUsage: AITokenUsage;
  }
): Promise<QuotaSummary> {
  const currentPeriod = getCurrentPeriodKey();
  const tokenDelta = Math.max(0, Math.round(params.tokenUsage.totalTokens));
  const nextMonthlyUsed =
    snap.aiMonthlyPeriod === currentPeriod ? snap.aiMonthlyUsed + 1 : 1;
  const nextTotalUsed = snap.aiTotalUsed + 1;
  const nextTotalTokens = snap.aiTotalTokens + tokenDelta;

  fallbackUsageCache.set(user.uid, { period: currentPeriod, used: nextMonthlyUsed });

  const adminDb = getAdminFirestore();
  if (adminDb) {
    const logId = generateServerLogId();
    try {
      const batch = adminDb.batch();
      batch.set(adminDb.doc(`usageLogs/${logId}`), {
        uid: user.uid,
        eventType: params.eventType,
        feature: params.feature.slice(0, 60),
        model: params.model.slice(0, 60),
        estimatedTokens: tokenDelta,
        estimatedCostUsd: Math.max(0, Number(params.tokenUsage.estimatedCostUsd)),
        status: 'success',
        createdAt: FieldValue.serverTimestamp(),
      });

      if (snap.exists) {
        const userRef = adminDb.doc(`users/${user.uid}`);
        if (snap.aiMonthlyPeriod === currentPeriod) {
          batch.update(userRef, {
            aiMonthlyUsed: FieldValue.increment(1),
            aiMonthlyPeriod: currentPeriod,
            aiTotalUsed: FieldValue.increment(1),
            aiTotalTokens: FieldValue.increment(tokenDelta),
            lastActiveAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          });
        } else {
          batch.update(userRef, {
            aiMonthlyUsed: 1,
            aiMonthlyPeriod: currentPeriod,
            aiTotalUsed: FieldValue.increment(1),
            aiTotalTokens: FieldValue.increment(tokenDelta),
            lastActiveAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          });
        }
      }

      await batch.commit();
    } catch {
      // Fallback cache already incremented so quota remains enforced server-side
    }
  }

  return buildQuotaSummary({
    plan: snap.plan,
    aiMonthlyUsed: nextMonthlyUsed,
    aiMonthlyPeriod: currentPeriod,
    aiTotalUsed: nextTotalUsed,
    aiTotalTokens: nextTotalTokens,
    exportsCount: snap.exportsCount,
    gatewayConfigured: isPaymentGatewayConfigured(),
  });
}
