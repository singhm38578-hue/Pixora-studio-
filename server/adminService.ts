import type { AdminMetricsResponse, FeedbackCategory, FeedbackRecord, FeedbackStatus } from '../src/types/saas.ts';
import { firestoreListCollection, type VerifiedAuthUser } from './firebaseAuth.ts';

function parseIsoMs(val: unknown): number {
  if (typeof val !== 'string' || !val) return 0;
  const ms = Date.parse(val);
  return Number.isNaN(ms) ? 0 : ms;
}

export async function computeLiveAdminMetrics(
  adminUser: VerifiedAuthUser
): Promise<AdminMetricsResponse> {
  const nowMs = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  const weekMs = 7 * dayMs;
  const monthMs = 30 * dayMs;

  const [usersDocs, usageDocs, feedbackDocs, referralDocs] = await Promise.all([
    firestoreListCollection('users', adminUser.rawToken, 500),
    firestoreListCollection('usageLogs', adminUser.rawToken, 500),
    firestoreListCollection('feedback', adminUser.rawToken, 200),
    firestoreListCollection('referrals', adminUser.rawToken, 500),
  ]);

  let dau24h = 0;
  let mau30d = 0;
  let new7d = 0;
  let new30d = 0;
  let freeCount = 0;
  let premiumCount = 0;
  let proCount = 0;
  let activeSubscriptions = 0;
  let cancellations = 0;

  for (const { data } of usersDocs) {
    const lastActiveMs = parseIsoMs(data.lastActiveAt);
    const createdMs = parseIsoMs(data.createdAt);

    if (lastActiveMs && nowMs - lastActiveMs <= dayMs) dau24h += 1;
    if (lastActiveMs && nowMs - lastActiveMs <= monthMs) mau30d += 1;
    if (createdMs && nowMs - createdMs <= weekMs) new7d += 1;
    if (createdMs && nowMs - createdMs <= monthMs) new30d += 1;

    if (data.plan === 'pro') {
      proCount += 1;
    } else if (data.plan === 'premium') {
      premiumCount += 1;
    } else {
      freeCount += 1;
    }

    const subStatus = String(data.subscriptionStatus || '');
    if (
      subStatus === 'active_pro' ||
      subStatus === 'active_premium' ||
      subStatus === 'cancel_scheduled'
    ) {
      activeSubscriptions += 1;
    }
    if (subStatus === 'cancel_scheduled' || subStatus === 'canceled') {
      cancellations += 1;
    }
  }

  let totalAIRequests = 0;
  let quotaBlockedRequests = 0;
  let errorRequests = 0;
  let totalTokens = 0;
  let estimatedCostUsd = 0;
  let totalExports = 0;
  let totalShares = 0;
  const featureCounts = new Map<string, number>();
  const errorReports: AdminMetricsResponse['errorReports'] = [];

  for (const { id, data } of usageDocs) {
    const eventType = String(data.eventType || '');
    const status = String(data.status || 'success');
    const feature = String(data.feature || eventType || 'Unknown');

    featureCounts.set(feature, (featureCounts.get(feature) ?? 0) + 1);

    if (
      eventType === 'ai_generate' ||
      eventType === 'ai_image' ||
      eventType === 'ai_edit' ||
      eventType === 'ai_quality' ||
      eventType === 'ai_resize' ||
      eventType === 'ai_writer' ||
      eventType === 'ai_design_check'
    ) {
      totalAIRequests += 1;
      totalTokens += Number(data.estimatedTokens || 0);
      estimatedCostUsd += Number(data.estimatedCostUsd || 0);
      if (status === 'quota_blocked') quotaBlockedRequests += 1;
    }

    if (eventType === 'export_png' || eventType === 'export_jpg') {
      totalExports += 1;
    }
    if (eventType === 'share_export') {
      totalShares += 1;
    }

    if (status === 'error' || eventType === 'error_report') {
      errorRequests += 1;
      errorReports.push({
        id,
        uid: String(data.uid || ''),
        feature,
        errorCode: String(data.errorCode || 'ERROR'),
        createdAt: String(data.createdAt || ''),
      });
    }
  }

  errorReports.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const topFeatures = Array.from(featureCounts.entries())
    .map(([feature, count]) => ({ feature, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const feedbackItems: FeedbackRecord[] = feedbackDocs
    .map(({ id, data }) => ({
      id,
      uid: String(data.uid || ''),
      category: (data.category || 'suggestion') as FeedbackCategory,
      rating: Number(data.rating || 0),
      title: String(data.title || ''),
      message: String(data.message || ''),
      pageContext: String(data.pageContext || ''),
      status: (data.status || 'open') as FeedbackStatus,
      createdAt: String(data.createdAt || ''),
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return {
    generatedAt: new Date().toISOString(),
    dataSource: 'firestore_live',
    users: {
      total: usersDocs.length,
      dau24h,
      mau30d,
      new7d,
      new30d,
      freeCount,
      premiumCount,
      proCount,
      activeSubscriptions,
      cancellations,
    },
    aiUsage: {
      totalRequests: totalAIRequests,
      quotaBlockedRequests,
      errorRequests,
      totalTokens,
      estimatedCostUsd: Number(estimatedCostUsd.toFixed(6)),
      costNote:
        'Estimated from recorded Gemini usageMetadata token counts using conservative reference rates; not an official Google Cloud billing invoice.',
    },
    activity: {
      totalExports,
      totalShares,
      totalReferrals: referralDocs.length,
      topFeatures,
    },
    errorReports: errorReports.slice(0, 25),
    feedbackItems: feedbackItems.slice(0, 50),
    unavailableMetrics: [
      'Realized subscription revenue (MRR/ARR) — payment gateway is not enabled yet.',
      'Exact Google Cloud billing invoice total — requires Cloud Billing export integration.',
    ],
  };
}
