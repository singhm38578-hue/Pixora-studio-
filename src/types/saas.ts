import type { WorkspaceLanguage } from './workspace';

export type PlanId = 'free' | 'premium' | 'pro';
export type PaidPlanId = Exclude<PlanId, 'free'>;
export type BillingCycle = 'none' | 'monthly' | 'yearly';
export type SubscriptionStatus =
  | 'active_free'
  | 'active_premium'
  | 'active_pro'
  | 'cancel_scheduled'
  | 'canceled'
  | 'expired'
  | 'pending_gateway';

export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP';

export type UsageEventType =
  | 'ai_generate'
  | 'ai_image'
  | 'ai_edit'
  | 'ai_quality'
  | 'ai_resize'
  | 'ai_writer'
  | 'ai_design_check'
  | 'export_png'
  | 'export_jpg'
  | 'project_create'
  | 'share_export'
  | 'error_report';

export type FeedbackCategory =
  | 'rating'
  | 'bug'
  | 'feature_request'
  | 'suggestion'
  | 'ai_failure';
export type FeedbackStatus = 'open' | 'reviewed' | 'planned' | 'resolved';

export type LegalDocTab = 'privacy' | 'terms' | 'ai-disclosure';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: 'user' | 'admin';
  plan: PlanId;
  billingCycle: BillingCycle;
  subscriptionStatus: SubscriptionStatus;
  subscriptionRenewsAt?: string;
  referralCode: string;
  referredByUid?: string;
  currency: CurrencyCode;
  language: WorkspaceLanguage;
  timezone: string;
  onboardingCompleted: boolean;
  aiMonthlyUsed: number;
  aiMonthlyPeriod: string;
  aiTotalUsed: number;
  aiTotalTokens: number;
  exportsCount: number;
  lastActiveAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface QuotaSummary {
  plan: PlanId;
  period: string;
  monthlyLimit: number;
  monthlyUsed: number;
  remaining: number;
  resetDateIso: string;
  totalUsed: number;
  totalTokens: number;
  exportsCount: number;
  gatewayConfigured: boolean;
  canUseSmartResize: boolean;
  canUseQualityCheck: boolean;
  forceAttribution: boolean;
}

export interface BillingRecord {
  id: string;
  uid: string;
  plan: PlanId;
  billingCycle: 'monthly' | 'yearly';
  amountMinor: number;
  currency: CurrencyCode;
  status: 'paid' | 'canceled' | 'refunded' | 'failed';
  provider: string;
  createdAt: string;
}

export interface UsageEventRecord {
  id: string;
  uid: string;
  eventType: UsageEventType;
  feature: string;
  model?: string;
  estimatedTokens: number;
  estimatedCostUsd: number;
  status: 'success' | 'quota_blocked' | 'error';
  errorCode?: string;
  createdAt: string;
}

export interface FeedbackRecord {
  id: string;
  uid: string;
  category: FeedbackCategory;
  rating: number;
  title: string;
  message: string;
  pageContext: string;
  status: FeedbackStatus;
  createdAt: string;
}

export interface ReferralRecord {
  id: string;
  referredUid: string;
  referrerUid: string;
  referralCode: string;
  status: 'registered';
  createdAt: string;
}

export interface AdminMetricsResponse {
  generatedAt: string;
  dataSource: 'firestore_live';
  users: {
    total: number;
    dau24h: number;
    mau30d: number;
    new7d: number;
    new30d: number;
    freeCount: number;
    premiumCount: number;
    proCount: number;
    activeSubscriptions: number;
    cancellations: number;
  };
  aiUsage: {
    totalRequests: number;
    quotaBlockedRequests: number;
    errorRequests: number;
    totalTokens: number;
    estimatedCostUsd: number;
    costNote: string;
  };
  activity: {
    totalExports: number;
    totalShares: number;
    totalReferrals: number;
    topFeatures: Array<{ feature: string; count: number }>;
  };
  errorReports: Array<{
    id: string;
    uid: string;
    feature: string;
    errorCode: string;
    createdAt: string;
  }>;
  feedbackItems: FeedbackRecord[];
  unavailableMetrics: string[];
}

export interface BetaAccessStatus {
  checked: boolean;
  allowed: boolean;
  isAdmin: boolean;
  mode: 'allowlist';
  source: 'admin_claim' | 'env_allowlist' | 'firestore_allowlist' | 'none';
  verifiedEmail?: string;
  reason?: string;
}

export interface BetaTesterEntry {
  id: string;
  email: string;
  status: 'active' | 'revoked';
  note?: string;
  source: 'env' | 'firestore';
  addedByUid?: string;
  createdAt?: string;
  updatedAt?: string;
}

