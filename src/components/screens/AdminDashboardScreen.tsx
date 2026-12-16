import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Download,
  Info,
  RefreshCw,
  Shield,
  Sparkles,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { fetchAdminMetrics } from '../../lib/aiClient';
import { updateFeedbackStatusAsAdmin } from '../../lib/firestoreWorkspace';
import { formatDateTimeInTimezone } from '../../lib/saas/plans';
import type { AdminMetricsResponse, FeedbackStatus } from '../../types/saas';

export function AdminDashboardScreen() {
  const { authReady, isAdmin, userProfile } = useAuth();
  const { settings, pushToast, navigate } = useWorkspace();

  const [metrics, setMetrics] = useState<AdminMetricsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const activeTimezone = userProfile?.timezone || settings.timezone || 'UTC';
  const activeLocale = userProfile?.language || settings.language || 'en-US';

  const loadMetrics = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAdminMetrics();
      setMetrics(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load admin metrics from server.'
      );
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin) {
      void loadMetrics();
    } else {
      setLoading(false);
    }
  }, [isAdmin, loadMetrics]);

  const handleFeedbackStatusChange = async (feedbackId: string, status: FeedbackStatus) => {
    try {
      await updateFeedbackStatusAsAdmin(feedbackId, status);
      setMetrics((prev) =>
        prev
          ? {
              ...prev,
              feedbackItems: prev.feedbackItems.map((item) =>
                item.id === feedbackId ? { ...item, status } : item
              ),
            }
          : prev
      );
      pushToast({ title: 'Feedback status updated', description: status, tone: 'success' });
    } catch {
      pushToast({
        title: 'Update failed',
        description: 'Could not update feedback status.',
        tone: 'warning',
      });
    }
  };

  if (!authReady) {
    return (
      <div className="max-w-4xl mx-auto py-16 text-center text-sm text-neutral-500 dark:text-neutral-400">
        Verifying session status...
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="max-w-xl mx-auto py-14 text-center space-y-4">
        <div className="h-12 w-12 rounded-2xl bg-neutral-100 dark:bg-neutral-800 mx-auto flex items-center justify-center text-neutral-500">
          <Shield className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100">
          Administrator Access Required
        </h1>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          This business analytics dashboard is protected by server-side Firebase token verification
          and Firestore Security Rules.
        </p>
        <button
          type="button"
          onClick={() => navigate('home')}
          className="rounded-lg bg-violet-600 text-white text-xs font-medium px-4 py-2"
        >
          Return to Workspace
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-violet-600 dark:text-violet-400 flex items-center gap-1.5">
            <Shield className="h-3.5 w-3.5" />
            Protected Admin & Business Dashboard
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-100">
            Live Firestore Business Metrics
          </h1>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            Every figure below is computed directly from live Firestore collections — zero mock or placeholder numbers.
            {metrics
              ? ` Last refreshed ${formatDateTimeInTimezone(metrics.generatedAt, activeTimezone, activeLocale)}.`
              : ''}
          </p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void loadMetrics()}
          className="inline-flex items-center gap-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-xs font-medium text-neutral-700 dark:text-neutral-200 px-3.5 py-2 transition-colors self-start"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Metrics
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-4 text-xs text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      {loading && !metrics ? (
        <div className="py-16 text-center text-sm text-neutral-500 dark:text-neutral-400">
          Verifying admin credentials and loading live metrics...
        </div>
      ) : metrics ? (
        <>
          {/* User & Subscription KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4">
              <div className="flex items-center justify-between text-xs text-neutral-500">
                <span>Total Users</span>
                <Users className="h-3.5 w-3.5 text-violet-500" />
              </div>
              <p className="mt-2 text-2xl font-semibold text-neutral-900 dark:text-neutral-100 tabular-nums">
                {metrics.users.total}
              </p>
              <p className="mt-1 text-[11px] text-neutral-500">
                New 7d: {metrics.users.new7d} · New 30d: {metrics.users.new30d}
              </p>
            </div>

            <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4">
              <div className="flex items-center justify-between text-xs text-neutral-500">
                <span>Active Users (DAU / MAU)</span>
                <BarChart3 className="h-3.5 w-3.5 text-violet-500" />
              </div>
              <p className="mt-2 text-2xl font-semibold text-neutral-900 dark:text-neutral-100 tabular-nums">
                {metrics.users.dau24h} / {metrics.users.mau30d}
              </p>
              <p className="mt-1 text-[11px] text-neutral-500">
                24h active vs 30d active
              </p>
            </div>

            <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4">
              <div className="flex items-center justify-between text-xs text-neutral-500">
                <span>Free / Premium / Pro</span>
                <Sparkles className="h-3.5 w-3.5 text-violet-500" />
              </div>
              <p className="mt-2 text-2xl font-semibold text-neutral-900 dark:text-neutral-100 tabular-nums">
                {metrics.users.freeCount} / {metrics.users.premiumCount} / {metrics.users.proCount}
              </p>
              <p className="mt-1 text-[11px] text-neutral-500">
                Active subs: {metrics.users.activeSubscriptions} · Canceled: {metrics.users.cancellations}
              </p>
            </div>

            <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4">
              <div className="flex items-center justify-between text-xs text-neutral-500">
                <span>Exports & Referrals</span>
                <Download className="h-3.5 w-3.5 text-violet-500" />
              </div>
              <p className="mt-2 text-2xl font-semibold text-neutral-900 dark:text-neutral-100 tabular-nums">
                {metrics.activity.totalExports}
              </p>
              <p className="mt-1 text-[11px] text-neutral-500">
                Shares: {metrics.activity.totalShares} · Referrals: {metrics.activity.totalReferrals}
              </p>
            </div>
          </div>

          {/* AI Usage & Cost Section */}
          <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 space-y-4">
            <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
              AI Usage & Estimated Cost Tracking
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
              <div className="rounded-xl bg-neutral-50 dark:bg-neutral-950/60 border border-neutral-200/70 dark:border-neutral-800 p-3">
                <p className="text-neutral-500">AI Requests</p>
                <p className="mt-1 text-lg font-semibold text-neutral-900 dark:text-neutral-100 tabular-nums">
                  {metrics.aiUsage.totalRequests}
                </p>
              </div>
              <div className="rounded-xl bg-neutral-50 dark:bg-neutral-950/60 border border-neutral-200/70 dark:border-neutral-800 p-3">
                <p className="text-neutral-500">Quota Blocked</p>
                <p className="mt-1 text-lg font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                  {metrics.aiUsage.quotaBlockedRequests}
                </p>
              </div>
              <div className="rounded-xl bg-neutral-50 dark:bg-neutral-950/60 border border-neutral-200/70 dark:border-neutral-800 p-3">
                <p className="text-neutral-500">AI / App Errors</p>
                <p className="mt-1 text-lg font-semibold text-rose-700 dark:text-rose-400 tabular-nums">
                  {metrics.aiUsage.errorRequests}
                </p>
              </div>
              <div className="rounded-xl bg-neutral-50 dark:bg-neutral-950/60 border border-neutral-200/70 dark:border-neutral-800 p-3">
                <p className="text-neutral-500">Recorded Tokens</p>
                <p className="mt-1 text-lg font-semibold text-neutral-900 dark:text-neutral-100 tabular-nums">
                  {metrics.aiUsage.totalTokens.toLocaleString()}
                </p>
              </div>
              <div className="rounded-xl bg-neutral-50 dark:bg-neutral-950/60 border border-neutral-200/70 dark:border-neutral-800 p-3">
                <p className="text-neutral-500">Est. Reference Cost</p>
                <p className="mt-1 text-lg font-semibold text-neutral-900 dark:text-neutral-100 tabular-nums">
                  ${metrics.aiUsage.estimatedCostUsd.toFixed(4)}
                </p>
              </div>
            </div>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
              {metrics.aiUsage.costNote}
            </p>
          </section>

          {/* Controlled Beta Cohort Controls & ₹0 Cost Guardrails */}
          <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                Controlled Beta Controls &amp; Operating Cost Guardrails
              </h2>
              <span className="text-[11px] font-mono text-violet-700 dark:text-violet-300 tabular-nums">
                Beta cohort: {metrics.users.total} / 20 target testers
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl bg-neutral-50 dark:bg-neutral-950/60 border border-neutral-200/70 dark:border-neutral-800 p-3.5 space-y-1">
                <p className="font-semibold text-neutral-900 dark:text-neutral-100">
                  Access &amp; Auth Posture
                </p>
                <p className="text-neutral-600 dark:text-neutral-400 leading-relaxed">
                  Shared privately via app URL + Google Sign-In (`pixora-studio-5b8dd`). No hard email allowlist lock is enforced unless added later; every user workspace is strictly UID-isolated.
                </p>
              </div>
              <div className="rounded-xl bg-neutral-50 dark:bg-neutral-950/60 border border-neutral-200/70 dark:border-neutral-800 p-3.5 space-y-1">
                <p className="font-semibold text-neutral-900 dark:text-neutral-100">
                  AI &amp; Abuse Limits (Active)
                </p>
                <p className="text-neutral-600 dark:text-neutral-400 leading-relaxed">
                  Free Plan capped at 10 AI actions/user/month (`gemini-3.5-flash-lite`) + 25 req/min IP limiter. Paid AI image/video generation and automated billing remain disabled.
                </p>
              </div>
              <div className="rounded-xl bg-neutral-50 dark:bg-neutral-950/60 border border-neutral-200/70 dark:border-neutral-800 p-3.5 space-y-1">
                <p className="font-semibold text-neutral-900 dark:text-neutral-100">
                  Firebase Free-Tier Caps
                </p>
                <p className="text-neutral-600 dark:text-neutral-400 leading-relaxed">
                  Spark limits: 50k Firestore reads &amp; 20k writes/day, 1 GiB DB; Storage 5 GB / 1 GB/day download (note: `.firebasestorage.app` bucket requires Console initialization).
                </p>
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Most-Used Features */}
            <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 space-y-3">
              <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                Most-Used Features
              </h2>
              {metrics.activity.topFeatures.length === 0 ? (
                <p className="text-xs text-neutral-500 py-4">No feature usage events logged yet.</p>
              ) : (
                <ul className="space-y-2.5">
                  {metrics.activity.topFeatures.map((item) => {
                    const max = metrics.activity.topFeatures[0]?.count || 1;
                    const pct = Math.max(6, Math.round((item.count / max) * 100));
                    return (
                      <li key={item.feature} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-neutral-800 dark:text-neutral-200 font-medium">
                            {item.feature}
                          </span>
                          <span className="text-neutral-500 tabular-nums">{item.count}</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
                          <div className="h-full bg-violet-600 rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Recent Error Reports */}
            <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 space-y-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                  Recent Error Reports
                </h2>
              </div>
              {metrics.errorReports.length === 0 ? (
                <p className="text-xs text-neutral-500 py-4">
                  No system or AI errors recorded in Firestore.
                </p>
              ) : (
                <ul className="divide-y divide-neutral-100 dark:divide-neutral-800 max-h-60 overflow-y-auto">
                  {metrics.errorReports.map((err) => (
                    <li key={err.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-medium text-neutral-900 dark:text-neutral-100 truncate">
                          {err.feature} · <span className="font-mono text-rose-600 dark:text-rose-400">{err.errorCode}</span>
                        </p>
                        <p className="text-[11px] text-neutral-500">
                          {formatDateTimeInTimezone(err.createdAt, activeTimezone, activeLocale)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* User Feedback Inbox */}
          <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 space-y-3">
            <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
              User Feedback & Bug Reports ({metrics.feedbackItems.length})
            </h2>
            {metrics.feedbackItems.length === 0 ? (
              <p className="text-xs text-neutral-500 py-3">
                No user feedback submissions yet.
              </p>
            ) : (
              <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {metrics.feedbackItems.map((fb) => (
                  <div
                    key={fb.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <p className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                        [{fb.category.replace('_', ' ')}] {fb.title} · {fb.rating}/5
                      </p>
                      <p className="text-xs text-neutral-600 dark:text-neutral-400 whitespace-pre-wrap">
                        {fb.message}
                      </p>
                      <p className="text-[11px] text-neutral-400">
                        {formatDateTimeInTimezone(fb.createdAt, activeTimezone, activeLocale)}
                      </p>
                    </div>
                    <select
                      aria-label={`Update status for ${fb.title}`}
                      value={fb.status}
                      onChange={(e) =>
                        void handleFeedbackStatusChange(fb.id, e.target.value as FeedbackStatus)
                      }
                      className="shrink-0 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-2.5 py-1.5 text-xs text-neutral-800 dark:text-neutral-200"
                    >
                      <option value="open">Open</option>
                      <option value="reviewed">Reviewed</option>
                      <option value="planned">Planned</option>
                      <option value="resolved">Resolved</option>
                    </select>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Honest Unavailable Metrics Disclosure */}
          <section className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/80 dark:bg-neutral-950/50 p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-neutral-800 dark:text-neutral-200">
              <Info className="h-4 w-4 text-neutral-500" />
              Metrics Not Yet Available (Honestly Excluded)
            </div>
            <ul className="list-disc pl-5 text-xs text-neutral-600 dark:text-neutral-400 space-y-1">
              {metrics.unavailableMetrics.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </section>
        </>
      ) : null}
    </div>
  );
}
