import type {
  BillingCycle,
  CurrencyCode,
  PaidPlanId,
  PlanId,
  QuotaSummary,
  SubscriptionStatus,
} from '../../types/saas';

export const VALID_PLAN_IDS: readonly PlanId[] = ['free', 'premium', 'pro'] as const;
export const PAID_PLAN_IDS: readonly PaidPlanId[] = ['premium', 'pro'] as const;
export const VALID_BILLING_CYCLES: readonly BillingCycle[] = ['none', 'monthly', 'yearly'] as const;
export const VALID_PAID_BILLING_CYCLES: readonly Exclude<BillingCycle, 'none'>[] = [
  'monthly',
  'yearly',
] as const;

export function normalizePlanId(value: unknown): PlanId {
  if (value === 'premium') return 'premium';
  if (value === 'pro') return 'pro';
  return 'free';
}

export function isPaidPlanId(value: unknown): value is PaidPlanId {
  return value === 'premium' || value === 'pro';
}

export function isPaidBillingCycle(value: unknown): value is Exclude<BillingCycle, 'none'> {
  return value === 'monthly' || value === 'yearly';
}

export function getPlanDisplayName(plan: PlanId): string {
  if (plan === 'pro') return 'PIXORA Pro';
  if (plan === 'premium') return 'PIXORA Premium';
  return 'Free Plan';
}

export function getShortPlanName(plan: PlanId): string {
  if (plan === 'pro') return 'Pro';
  if (plan === 'premium') return 'Premium';
  return 'Free';
}

export function formatSubscriptionStatus(status?: SubscriptionStatus): string {
  switch (status) {
    case 'active_pro':
      return 'Active Pro';
    case 'active_premium':
      return 'Active Premium';
    case 'cancel_scheduled':
      return 'Cancellation Scheduled';
    case 'canceled':
      return 'Canceled';
    case 'expired':
      return 'Expired';
    case 'pending_gateway':
      return 'Pending Payment Verification';
    default:
      return 'Active Free (No charges)';
  }
}

export interface PlanLimits {
  monthlyAiCredits: number;
  allowSmartResize: boolean;
  allowQualityCheck: boolean;
  optionalAttributionDefault: boolean;
  forceAttribution: boolean;
  maxExportScale: number;
}

export const PLAN_LIMITS: Record<PlanId, PlanLimits> = {
  free: {
    monthlyAiCredits: 10,
    allowSmartResize: true, // Allowed within the 10-credit Free Plan monthly AI quota
    allowQualityCheck: true, // Allowed within the 10-credit Free Plan monthly AI quota
    optionalAttributionDefault: true,
    forceAttribution: false, // Attribution is always optional and transparent
    maxExportScale: 2,
  },
  premium: {
    monthlyAiCredits: 75,
    allowSmartResize: true,
    allowQualityCheck: true,
    optionalAttributionDefault: false,
    forceAttribution: false,
    maxExportScale: 3,
  },
  pro: {
    monthlyAiCredits: 200,
    allowSmartResize: true,
    allowQualityCheck: true,
    optionalAttributionDefault: false,
    forceAttribution: false,
    maxExportScale: 3,
  },
};

export interface PlanPricingPreview {
  currency: CurrencyCode;
  symbol: string;
  locale: string;
  /** Null until official Premium pricing is approved — never invent prices. */
  premiumMonthly: number | null;
  premiumYearlyTotal: number | null;
  premiumYearlyPerMonth: number | null;
  proMonthly: number;
  proYearlyTotal: number;
  proYearlyPerMonth: number;
}

/**
 * Regional currency metadata and indicative preview values (display-only until an
 * authorized payment gateway is explicitly configured and approved).
 * Premium pricing is intentionally null (TBA) until officially finalized.
 */
export const CURRENCY_PRICING: Record<CurrencyCode, PlanPricingPreview> = {
  INR: {
    currency: 'INR',
    symbol: '₹',
    locale: 'en-IN',
    premiumMonthly: null,
    premiumYearlyTotal: null,
    premiumYearlyPerMonth: null,
    proMonthly: 499,
    proYearlyTotal: 4788,
    proYearlyPerMonth: 399,
  },
  USD: {
    currency: 'USD',
    symbol: '$',
    locale: 'en-US',
    premiumMonthly: null,
    premiumYearlyTotal: null,
    premiumYearlyPerMonth: null,
    proMonthly: 9,
    proYearlyTotal: 84,
    proYearlyPerMonth: 7,
  },
  EUR: {
    currency: 'EUR',
    symbol: '€',
    locale: 'de-DE',
    premiumMonthly: null,
    premiumYearlyTotal: null,
    premiumYearlyPerMonth: null,
    proMonthly: 9,
    proYearlyTotal: 84,
    proYearlyPerMonth: 7,
  },
  GBP: {
    currency: 'GBP',
    symbol: '£',
    locale: 'en-GB',
    premiumMonthly: null,
    premiumYearlyTotal: null,
    premiumYearlyPerMonth: null,
    proMonthly: 8,
    proYearlyTotal: 72,
    proYearlyPerMonth: 6,
  },
};

export interface PlanFeatureRow {
  label: string;
  freeValue: string;
  premiumValue: string;
  proValue: string;
  status: 'active' | 'planned';
}

export const PLAN_COMPARISON_ROWS: PlanFeatureRow[] = [
  {
    label: 'Core Design Editor (Canvas, Text, Shapes, Images, Layers)',
    freeValue: 'Included',
    premiumValue: 'Included',
    proValue: 'Included',
    status: 'active',
  },
  {
    label: 'Starter Templates & Personal Projects',
    freeValue: 'Included',
    premiumValue: 'Included + Expanded Templates',
    proValue: 'Included + Priority Templates',
    status: 'active',
  },
  {
    label: 'PNG & JPG Exact-Dimension Export',
    freeValue: 'Up to 2x quality (No forced watermark)',
    premiumValue: 'Up to 3x high-res export (Attribution off by default)',
    proValue: 'Up to 3x high-res export (Attribution off by default)',
    status: 'active',
  },
  {
    label: 'Monthly AI Credits (Generator, Talk to Design, Quality Check, Smart Resize)',
    freeValue: '10 AI actions / month',
    premiumValue: '75 AI actions / month (after payment verification)',
    proValue: '200 AI actions / month (after payment verification)',
    status: 'active',
  },
  {
    label: 'Brand Workspace (Multi-Brand Profiles & AI Awareness)',
    freeValue: 'Multi-Brand Profiles Included',
    premiumValue: 'Multi-Brand Profiles Included',
    proValue: 'Multi-Brand Profiles Included',
    status: 'active',
  },
  {
    label: 'Hindi & Devanagari Typography Workflow',
    freeValue: 'Included',
    premiumValue: 'Included',
    proValue: 'Included',
    status: 'active',
  },
  {
    label: 'Creative Cloud Library, Social Planner & Team Collaboration',
    freeValue: 'Included (With Google Sign-In for Cloud/Teams)',
    premiumValue: 'Included',
    proValue: 'Included',
    status: 'active',
  },
  {
    label: 'Account Sync, Referral Sharing & Activity History',
    freeValue: 'Included',
    premiumValue: 'Included',
    proValue: 'Included',
    status: 'active',
  },
  {
    label: 'One Idea -> Complete Multi-Channel Campaign Generator',
    freeValue: 'Not included',
    premiumValue: 'Planned (Future Phase)',
    proValue: 'Planned (Future Phase)',
    status: 'planned',
  },
  {
    label: 'AI Image & Video Generation (Paid Media APIs)',
    freeValue: 'Paused / Deferred',
    premiumValue: 'Planned (Future Phase)',
    proValue: 'Planned (Future Phase)',
    status: 'planned',
  },
];

export function getCurrentPeriodKey(date: Date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function getNextPeriodResetIso(date: Date = new Date()): string {
  const nextMonth = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1, 0, 0, 0));
  return nextMonth.toISOString();
}

export function buildQuotaSummary(params: {
  plan: PlanId;
  aiMonthlyUsed: number;
  aiMonthlyPeriod: string;
  aiTotalUsed: number;
  aiTotalTokens: number;
  exportsCount: number;
  gatewayConfigured?: boolean;
}): QuotaSummary {
  const normalizedPlan = normalizePlanId(params.plan);
  const currentPeriod = getCurrentPeriodKey();
  const limits = PLAN_LIMITS[normalizedPlan] ?? PLAN_LIMITS.free;
  const effectiveMonthlyUsed =
    params.aiMonthlyPeriod === currentPeriod ? Math.max(0, params.aiMonthlyUsed) : 0;
  const remaining = Math.max(0, limits.monthlyAiCredits - effectiveMonthlyUsed);

  return {
    plan: normalizedPlan,
    period: currentPeriod,
    monthlyLimit: limits.monthlyAiCredits,
    monthlyUsed: effectiveMonthlyUsed,
    remaining,
    resetDateIso: getNextPeriodResetIso(),
    totalUsed: Math.max(0, params.aiTotalUsed),
    totalTokens: Math.max(0, params.aiTotalTokens),
    exportsCount: Math.max(0, params.exportsCount),
    gatewayConfigured: Boolean(params.gatewayConfigured),
    canUseSmartResize: limits.allowSmartResize,
    canUseQualityCheck: limits.allowQualityCheck,
    forceAttribution: limits.forceAttribution,
  };
}

export function formatCurrencyAmount(amount: number, currency: CurrencyCode): string {
  const cfg = CURRENCY_PRICING[currency] ?? CURRENCY_PRICING.INR;
  try {
    return new Intl.NumberFormat(cfg.locale, {
      style: 'currency',
      currency: cfg.currency,
      maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
    }).format(amount);
  } catch {
    return `${cfg.symbol}${amount}`;
  }
}

export function formatPlanPrice(
  currency: CurrencyCode,
  cycle: Exclude<BillingCycle, 'none'>,
  plan: PaidPlanId = 'pro'
): string {
  const cfg = CURRENCY_PRICING[currency] ?? CURRENCY_PRICING.INR;
  if (plan === 'premium') {
    const amount = cycle === 'yearly' ? cfg.premiumYearlyPerMonth : cfg.premiumMonthly;
    return amount === null ? 'Pricing TBA' : formatCurrencyAmount(amount, currency);
  }
  if (cycle === 'yearly') {
    return formatCurrencyAmount(cfg.proYearlyPerMonth, currency);
  }
  return formatCurrencyAmount(cfg.proMonthly, currency);
}

export function formatDateTimeInTimezone(
  isoString: string,
  timezone?: string,
  locale?: string
): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat(locale || 'en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: timezone || undefined,
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

export function formatDateOnlyInTimezone(
  isoString: string,
  timezone?: string,
  locale?: string
): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat(locale || 'en-US', {
      dateStyle: 'medium',
      timeZone: timezone || undefined,
    }).format(date);
  } catch {
    return date.toLocaleDateString();
  }
}

export function detectBrowserTimezone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz && tz.length <= 64 ? tz : 'UTC';
  } catch {
    return 'UTC';
  }
}

export function detectDefaultCurrency(timezone?: string): CurrencyCode {
  const tz = (timezone || detectBrowserTimezone()).toLowerCase();
  if (tz.includes('kolkata') || tz.includes('calcutta') || tz.includes('india')) {
    return 'INR';
  }
  if (tz.includes('london') || tz.includes('belfast')) {
    return 'GBP';
  }
  if (tz.startsWith('europe/')) {
    return 'EUR';
  }
  return 'USD';
}

export function generateReferralCode(uid: string): string {
  const cleaned = uid.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const prefix = 'PX';
  const base = (cleaned.slice(0, 4) + cleaned.slice(-4)).padEnd(6, 'X').slice(0, 6);
  return `${prefix}${base}`;
}

export function isValidReferralCodeFormat(code: string): boolean {
  return /^[A-Z0-9]{6,12}$/.test(code.trim().toUpperCase());
}

/**
 * Conservative rough estimate for Gemini text token usage display in Admin Dashboard.
 * Clearly labeled in the UI as an estimate rather than an official Google Cloud invoice.
 */
export function estimateGeminiCostUsd(promptTokens: number, outputTokens: number): number {
  const inputRatePerMillion = 0.15;
  const outputRatePerMillion = 0.6;
  const cost =
    (Math.max(0, promptTokens) / 1_000_000) * inputRatePerMillion +
    (Math.max(0, outputTokens) / 1_000_000) * outputRatePerMillion;
  return Number(cost.toFixed(6));
}
