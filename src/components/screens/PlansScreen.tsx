import { useState } from 'react';
import {
  Check,
  Clock,
  CreditCard,
  Globe,
  Info,
  Lock,
  Sparkles,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { requestBillingCheckoutIntent } from '../../lib/aiClient';
import {
  CURRENCY_PRICING,
  formatCurrencyAmount,
  formatDateOnlyInTimezone,
  formatPlanPrice,
  getPlanDisplayName,
  PLAN_COMPARISON_ROWS,
} from '../../lib/saas/plans';
import type { BillingCycle, CurrencyCode, PaidPlanId } from '../../types/saas';

const CURRENCIES: CurrencyCode[] = ['INR', 'USD', 'EUR', 'GBP'];

export function PlansScreen() {
  const {
    isSignedIn,
    userProfile,
    quotaSummary,
    signInWithGoogle,
    signingIn,
    updateProfilePreferences,
  } = useAuth();
  const { settings, updateSettings, pushToast, openLegalModal } = useWorkspace();

  const [billingCycle, setBillingCycle] = useState<Exclude<BillingCycle, 'none'>>('monthly');
  const [checkingPlan, setCheckingPlan] = useState<PaidPlanId | null>(null);
  const [gatewayNotice, setGatewayNotice] = useState<string | null>(null);

  const activeCurrency: CurrencyCode =
    userProfile?.currency || settings.currency || 'INR';
  const activeTimezone = userProfile?.timezone || settings.timezone || 'UTC';
  const pricing = CURRENCY_PRICING[activeCurrency];

  const handleCurrencyChange = (currency: CurrencyCode) => {
    updateSettings({ currency });
    if (isSignedIn) {
      void updateProfilePreferences({ currency });
    }
  };

  const handleCheckoutPreview = async (targetPlan: PaidPlanId) => {
    if (!isSignedIn) {
      pushToast({
        title: 'Sign in first',
        description: 'Sign in with Google to view your account billing status.',
        tone: 'neutral',
      });
      return;
    }

    setCheckingPlan(targetPlan);
    setGatewayNotice(null);
    try {
      const result = await requestBillingCheckoutIntent({
        plan: targetPlan,
        billingCycle,
        currency: activeCurrency,
      });
      setGatewayNotice(result.message);
      pushToast({
        title: 'Live billing not enabled yet',
        description: `No payment was charged and your ${getPlanDisplayName(quotaSummary.plan)} remains active.`,
        tone: 'neutral',
      });
    } catch {
      setGatewayNotice(
        'Could not reach billing status endpoint. Live payments remain disabled.'
      );
    } finally {
      setCheckingPlan(null);
    }
  };

  const usagePercent = Math.min(
    100,
    Math.round((quotaSummary.monthlyUsed / Math.max(1, quotaSummary.monthlyLimit)) * 100)
  );

  return (
    <div className="max-w-6xl mx-auto space-y-8 pb-10">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-violet-600 dark:text-violet-400">
            Transparent Plans &amp; Usage
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-100">
            Free, Premium &amp; Pro plans built for creators
          </h1>
          <p className="mt-1.5 text-sm text-neutral-600 dark:text-neutral-400 max-w-2xl">
            Start free with the full canvas editor, templates, exact-dimension exports, and clear
            monthly AI limits. No hidden charges, no fake upgrades, and no card required.
          </p>
        </div>

        {/* Currency & Cycle Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-2.5 py-1.5">
            <Globe className="h-3.5 w-3.5 text-neutral-500" />
            <select
              aria-label="Display currency"
              value={activeCurrency}
              onChange={(e) => handleCurrencyChange(e.target.value as CurrencyCode)}
              className="bg-transparent text-xs font-medium text-neutral-800 dark:text-neutral-200 focus:outline-none"
            >
              {CURRENCIES.map((cur) => (
                <option key={cur} value={cur} className="bg-white dark:bg-neutral-900">
                  {cur} ({CURRENCY_PRICING[cur].symbol})
                </option>
              ))}
            </select>
          </div>

          <div className="inline-flex rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-100/70 dark:bg-neutral-900 p-0.5">
            <button
              type="button"
              onClick={() => setBillingCycle('monthly')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                billingCycle === 'monthly'
                  ? 'bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('yearly')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                billingCycle === 'yearly'
                  ? 'bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400'
              }`}
            >
              Yearly
            </button>
          </div>
        </div>
      </div>

      {/* Current Quota Card */}
      <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-violet-600 dark:text-violet-400" />
              <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                {isSignedIn
                  ? `Your Current Plan: ${getPlanDisplayName(quotaSummary.plan)}`
                  : 'Sign in to unlock your monthly Free AI quota'}
              </h2>
            </div>
            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              {isSignedIn
                ? `${quotaSummary.remaining} of ${quotaSummary.monthlyLimit} monthly AI actions remaining for ${quotaSummary.period}. Resets ${formatDateOnlyInTimezone(quotaSummary.resetDateIso, activeTimezone, settings.language)}.`
                : 'Manual design editing, templates, and exports work immediately. Sign in with Google to use server-verified AI tools (10 free actions/month).'}
            </p>
          </div>

          {!isSignedIn ? (
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void signInWithGoogle()}
              className="shrink-0 rounded-lg bg-violet-600 hover:bg-violet-700 disabled:opacity-60 text-white text-xs font-medium px-4 py-2 transition-colors"
            >
              {signingIn ? 'Signing in...' : 'Sign in with Google'}
            </button>
          ) : (
            <div className="text-right shrink-0">
              <p className="text-lg font-semibold text-neutral-900 dark:text-neutral-100 tabular-nums">
                {quotaSummary.monthlyUsed} / {quotaSummary.monthlyLimit}
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                AI actions used this month
              </p>
            </div>
          )}
        </div>

        {isSignedIn && (
          <div className="mt-4">
            <div className="h-2 w-full rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  usagePercent >= 90 ? 'bg-amber-500' : 'bg-violet-600'
                }`}
                style={{ width: `${usagePercent}%` }}
              />
            </div>
          </div>
        )}
      </section>

      {/* Free, Premium, and Pro Plan Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Free Plan */}
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100">
                Free Plan
              </h3>
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                {!isSignedIn || quotaSummary.plan === 'free' ? 'Active Now' : 'Available'}
              </span>
            </div>

            <div className="flex items-baseline gap-1">
              <span className="text-3xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-100">
                {formatCurrencyAmount(0, activeCurrency)}
              </span>
              <span className="text-xs text-neutral-500 dark:text-neutral-400">/ forever</span>
            </div>

            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              Everything creators and small businesses need to design and export cleanly without paying upfront.
            </p>

            <ul className="space-y-2.5 text-sm text-neutral-700 dark:text-neutral-300">
              <li className="flex items-start gap-2.5">
                <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                <span>Full Fabric.js canvas editor (text, shapes, photos, backgrounds, layers)</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                <span>All starter templates &amp; personal isolated project library</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                <span>Exact-dimension PNG &amp; JPG exports (up to 2x quality, attribution optional)</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                <span>10 server-verified AI actions / month</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                <span>Hindi &amp; English typography, Multi-Brand Profiles, Cloud Library &amp; Teams</span>
              </li>
            </ul>
          </div>

          <div className="pt-4 border-t border-neutral-100 dark:border-neutral-800">
            <div className="w-full text-center rounded-xl border border-neutral-200 dark:border-neutral-700 py-2.5 text-xs font-medium text-neutral-700 dark:text-neutral-300">
              {isSignedIn && quotaSummary.plan === 'free'
                ? 'Your Current Active Plan'
                : 'Included Free with Account'}
            </div>
          </div>
        </div>

        {/* PIXORA Premium */}
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100">
                PIXORA Premium
              </h3>
              <span className="text-xs font-medium text-violet-700 dark:text-violet-300">
                {quotaSummary.plan === 'premium' ? 'Active Plan' : 'Billing Not Enabled'}
              </span>
            </div>

            <div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-100">
                  {formatPlanPrice(activeCurrency, billingCycle, 'premium')}
                </span>
              </div>
              <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                Official {billingCycle} pricing in {activeCurrency} will be announced once payment verification is enabled.
              </p>
            </div>

            <ul className="space-y-2.5 text-sm text-neutral-700 dark:text-neutral-300">
              <li className="flex items-start gap-2.5">
                <Check className="h-4 w-4 text-violet-600 dark:text-violet-400 mt-0.5 shrink-0" />
                <span>75 monthly AI actions (verified backend quota)</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="h-4 w-4 text-violet-600 dark:text-violet-400 mt-0.5 shrink-0" />
                <span>Up to 3x high-resolution exports with attribution off by default</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="h-4 w-4 text-violet-600 dark:text-violet-400 mt-0.5 shrink-0" />
                <span>Expanded template library, Smart Resize &amp; Quality Checker</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
                <span>
                  <strong className="font-medium text-neutral-900 dark:text-neutral-100">Planned:</strong>{' '}
                  One Idea &rarr; Campaign workflows &amp; higher export limits
                </span>
              </li>
            </ul>
          </div>

          <div className="pt-4 border-t border-neutral-100 dark:border-neutral-800 space-y-2.5">
            <button
              type="button"
              disabled={checkingPlan !== null}
              onClick={() => void handleCheckoutPreview('premium')}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-700 disabled:opacity-60 py-2.5 text-xs font-medium transition-colors"
            >
              <CreditCard className="h-4 w-4" />
              {checkingPlan === 'premium'
                ? 'Checking billing status...'
                : 'Check Premium Availability'}
            </button>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 flex items-center justify-center gap-1.5">
              <Lock className="h-3 w-3 shrink-0" />
              Activated only via verified backend payment.
            </p>
          </div>
        </div>

        {/* PIXORA Pro */}
        <div className="rounded-2xl border-2 border-violet-500/40 dark:border-violet-500/50 bg-white dark:bg-neutral-900 p-6 flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100">
                PIXORA Pro
              </h3>
              <span className="text-xs font-medium text-violet-700 dark:text-violet-300">
                {quotaSummary.plan === 'pro' ? 'Active Plan' : 'Planned Billing Preview'}
              </span>
            </div>

            <div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-3xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-100">
                  {formatPlanPrice(activeCurrency, billingCycle, 'pro')}
                </span>
                <span className="text-xs text-neutral-500 dark:text-neutral-400">
                  / month {billingCycle === 'yearly' ? `(billed ${formatCurrencyAmount(pricing.proYearlyTotal, activeCurrency)}/yr)` : ''}
                </span>
              </div>
              <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                Indicative regional pricing preview in {activeCurrency}. Billing activates only after payment gateway approval.
              </p>
            </div>

            <ul className="space-y-2.5 text-sm text-neutral-700 dark:text-neutral-300">
              <li className="flex items-start gap-2.5">
                <Check className="h-4 w-4 text-violet-600 dark:text-violet-400 mt-0.5 shrink-0" />
                <span>200 monthly AI actions (20x Free Plan capacity)</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="h-4 w-4 text-violet-600 dark:text-violet-400 mt-0.5 shrink-0" />
                <span>Up to 3x high-resolution exports with attribution off by default</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="h-4 w-4 text-violet-600 dark:text-violet-400 mt-0.5 shrink-0" />
                <span>Priority access to Smart Resize, Quality Checker &amp; Brand Kit workflows</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
                <span>
                  <strong className="font-medium text-neutral-900 dark:text-neutral-100">Planned:</strong>{' '}
                  One Idea &rarr; Complete Multi-Channel Campaign Generator
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
                <span>
                  <strong className="font-medium text-neutral-900 dark:text-neutral-100">Planned:</strong>{' '}
                  AI Image &amp; Video Generation (Future Phase)
                </span>
              </li>
            </ul>
          </div>

          <div className="pt-4 border-t border-neutral-100 dark:border-neutral-800 space-y-2.5">
            <button
              type="button"
              disabled={checkingPlan !== null}
              onClick={() => void handleCheckoutPreview('pro')}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 hover:opacity-90 disabled:opacity-60 py-2.5 text-xs font-medium transition-opacity"
            >
              <CreditCard className="h-4 w-4" />
              {checkingPlan === 'pro'
                ? 'Checking billing status...'
                : 'Check Pro Availability (Gateway Disabled)'}
            </button>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 flex items-center justify-center gap-1.5">
              <Lock className="h-3 w-3 shrink-0" />
              No fake checkout. No card details collected.
            </p>
          </div>
        </div>
      </div>

      {gatewayNotice && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 p-4 flex items-start gap-3">
          <Info className="h-4 w-4 text-amber-700 dark:text-amber-400 mt-0.5 shrink-0" />
          <div className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
            <p className="font-semibold">Billing Gateway Status</p>
            <p className="mt-0.5">{gatewayNotice}</p>
          </div>
        </div>
      )}

      {/* Detailed Feature Comparison Table */}
      <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-hidden">
        <div className="px-6 py-4 border-b border-neutral-200 dark:border-neutral-800">
          <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
            Free vs PIXORA Premium vs PIXORA Pro — Feature Breakdown
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            Active capabilities are clearly separated from planned roadmap features.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-950/40 text-neutral-500 dark:text-neutral-400">
                <th className="py-3 px-6 font-medium">Capability</th>
                <th className="py-3 px-4 font-medium">Free Plan</th>
                <th className="py-3 px-4 font-medium">PIXORA Premium</th>
                <th className="py-3 px-4 font-medium">PIXORA Pro</th>
                <th className="py-3 px-4 font-medium">Availability</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {PLAN_COMPARISON_ROWS.map((row) => (
                <tr key={row.label} className="text-neutral-700 dark:text-neutral-300">
                  <td className="py-3 px-6 font-medium text-neutral-900 dark:text-neutral-100">
                    {row.label}
                  </td>
                  <td className="py-3 px-4">{row.freeValue}</td>
                  <td className="py-3 px-4">{row.premiumValue}</td>
                  <td className="py-3 px-4">{row.proValue}</td>
                  <td className="py-3 px-4">
                    <span
                      className={
                        row.status === 'active'
                          ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                          : 'text-amber-700 dark:text-amber-400 font-medium'
                      }
                    >
                      {row.status === 'active' ? 'Available Now' : 'Planned'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Trust footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-neutral-500 dark:text-neutral-400 pt-2">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="h-4 w-4 text-violet-600 dark:text-violet-400" />
          Quotas are verified server-side. No paid AI resources are consumed without your action.
        </span>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => openLegalModal('privacy')}
            className="hover:text-neutral-900 dark:hover:text-neutral-100 underline underline-offset-4"
          >
            Privacy Policy (Draft)
          </button>
          <button
            type="button"
            onClick={() => openLegalModal('terms')}
            className="hover:text-neutral-900 dark:hover:text-neutral-100 underline underline-offset-4"
          >
            Terms (Draft)
          </button>
          <button
            type="button"
            onClick={() => openLegalModal('ai-disclosure')}
            className="hover:text-neutral-900 dark:hover:text-neutral-100 underline underline-offset-4"
          >
            AI Disclosure
          </button>
        </div>
      </div>
    </div>
  );
}
