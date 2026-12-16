import { useState } from 'react';
import {
  Activity,
  Check,
  Copy,
  CreditCard,
  Gift,
  LogIn,
  LogOut,
  MessageSquarePlus,
  Shield,
  Sparkles,
  Star,
  Trash2,
  User as UserIcon,
  Compass,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  CURRENCY_PRICING,
  formatCurrencyAmount,
  formatDateOnlyInTimezone,
  formatDateTimeInTimezone,
  formatSubscriptionStatus,
  getPlanDisplayName,
} from '../../lib/saas/plans';
import type { CurrencyCode, FeedbackCategory } from '../../types/saas';
import type { WorkspaceLanguage } from '../../types/workspace';

const CURRENCIES: CurrencyCode[] = ['INR', 'USD', 'EUR', 'GBP'];
const LANGUAGES: Array<{ value: WorkspaceLanguage; label: string }> = [
  { value: 'en-US', label: 'English (US)' },
  { value: 'en-GB', label: 'English (UK)' },
  { value: 'hi-IN', label: 'हिन्दी (Hindi — India)' },
  { value: 'es-ES', label: 'Español (Preview)' },
  { value: 'fr-FR', label: 'Français (Preview)' },
];

export function AccountScreen() {
  const {
    firebaseConfigured,
    missingFirebaseKeys,
    authReady,
    isSignedIn,
    isAdmin,
    firebaseUser,
    userProfile,
    signingIn,
    authError,
    isEmbeddedPreview,
    clearAuthError,
    quotaSummary,
    recentUsageLogs,
    referrals,
    billingHistory,
    userFeedback,
    pendingReferralCode,
    signInWithGoogle,
    signInWithGoogleRedirect,
    signOutUser,
    updateProfilePreferences,
    submitUserFeedback,
    deleteAccountAndAllData,
    openOnboardingModal,
  } = useAuth();

  const {
    projects,
    settings,
    updateSettings,
    clearAllLocalData,
    navigate,
    openLegalModal,
    pushToast,
  } = useWorkspace();

  const [displayNameInput, setDisplayNameInput] = useState(
    userProfile?.displayName || settings.displayName || ''
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [copiedReferral, setCopiedReferral] = useState(false);

  // Feedback form state
  const [fbCategory, setFbCategory] = useState<FeedbackCategory>('suggestion');
  const [fbRating, setFbRating] = useState(5);
  const [fbTitle, setFbTitle] = useState('');
  const [fbMessage, setFbMessage] = useState('');
  const [submittingFb, setSubmittingFb] = useState(false);

  // Account deletion confirmation state
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  const activeTimezone = userProfile?.timezone || settings.timezone || 'UTC';
  const activeLocale = userProfile?.language || settings.language || 'en-US';
  const activeCurrency: CurrencyCode = userProfile?.currency || settings.currency || 'INR';

  const referralShareUrl =
    typeof window !== 'undefined' && userProfile?.referralCode
      ? `${window.location.origin}/?ref=${userProfile.referralCode}`
      : '';

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) return;
    const trimmed = displayNameInput.trim();
    if (!trimmed) return;
    setSavingProfile(true);
    try {
      await updateProfilePreferences({ displayName: trimmed });
      updateSettings({ displayName: trimmed });
      pushToast({ title: 'Profile updated', description: trimmed, tone: 'success' });
    } catch {
      pushToast({
        title: 'Could not update profile',
        description: 'Please retry in a moment.',
        tone: 'warning',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCopyReferral = async () => {
    if (!referralShareUrl) return;
    try {
      await navigator.clipboard.writeText(referralShareUrl);
      setCopiedReferral(true);
      pushToast({
        title: 'Referral link copied',
        description: 'Share it with fellow creators or businesses.',
        tone: 'success',
      });
      window.setTimeout(() => setCopiedReferral(false), 2400);
    } catch {
      pushToast({ title: 'Copy failed', description: referralShareUrl, tone: 'neutral' });
    }
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fbTitle.trim() || !fbMessage.trim()) return;
    setSubmittingFb(true);
    try {
      await submitUserFeedback({
        category: fbCategory,
        rating: fbRating,
        title: fbTitle,
        message: fbMessage,
        pageContext: 'account',
      });
      setFbTitle('');
      setFbMessage('');
      pushToast({
        title: 'Feedback submitted',
        description: 'Thank you for helping improve PIXORA STUDIO.',
        tone: 'success',
      });
    } catch {
      pushToast({
        title: 'Could not submit feedback',
        description: 'Please make sure you are signed in and try again.',
        tone: 'warning',
      });
    } finally {
      setSubmittingFb(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') return;
    setDeletingAccount(true);
    const result = await deleteAccountAndAllData(clearAllLocalData);
    setDeletingAccount(false);
    setShowDeleteConfirm(false);
    setDeleteConfirmText('');
    pushToast({
      title: result.ok ? 'Account deleted' : 'Deletion incomplete',
      description: result.message,
      tone: result.ok ? 'neutral' : 'warning',
    });
  };

  if (!authReady) {
    return (
      <div className="max-w-4xl mx-auto py-16 text-center text-sm text-neutral-500 dark:text-neutral-400">
        Loading account workspace...
      </div>
    );
  }

  if (!isSignedIn || !firebaseUser) {
    return (
      <div className="max-w-2xl mx-auto py-8 space-y-6">
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-8 space-y-6">
          <div className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-wider text-violet-600 dark:text-violet-400">
              PIXORA STUDIO Account
            </p>
            <h1 className="text-2xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-100">
              Sign in to your private creative workspace
            </h1>
            <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
              Sign in with Google to isolate your personal project library, unlock your Free Plan
              monthly AI quota (10 actions/month), track activity history, share referrals, and
              manage your preferences securely.
            </p>
          </div>

          {pendingReferralCode && (
            <div className="rounded-xl border border-violet-200 dark:border-violet-800/70 bg-violet-50/70 dark:bg-violet-950/30 px-4 py-3 text-xs text-violet-900 dark:text-violet-200">
              Referral code <strong className="font-mono">{pendingReferralCode}</strong> detected — it will be linked automatically when you create your account.
            </div>
          )}

          {!firebaseConfigured && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-4 py-3.5 text-xs text-amber-900 dark:text-amber-200 space-y-1.5">
              <p className="font-semibold">
                Firebase Web App configuration pending for project `pixora-studio-5b8dd`
              </p>
              <p className="leading-relaxed">
                Add these public Vite environment variables from Firebase Console → Project Settings → Your apps (PIXORA STUDIO) into AI Studio Secrets, then reload:
              </p>
              <p className="font-mono text-[11px] break-all">
                {missingFirebaseKeys.join(', ')}
              </p>
            </div>
          )}

          {authError && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-800 dark:text-amber-300 flex items-center justify-between gap-2">
              <span>{authError}</span>
              <button
                type="button"
                onClick={clearAuthError}
                className="underline font-medium shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={signingIn || !firebaseConfigured}
              onClick={() => void signInWithGoogle()}
              className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-60 text-white text-sm font-medium px-5 py-3 transition-colors"
            >
              <LogIn className="h-4 w-4" />
              {signingIn ? 'Opening Google Sign-In...' : 'Continue with Google'}
            </button>
            {authError && !isEmbeddedPreview && firebaseConfigured && (
              <button
                type="button"
                disabled={signingIn}
                onClick={() => void signInWithGoogleRedirect()}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-700 disabled:opacity-60 text-neutral-800 dark:text-neutral-100 text-sm font-medium px-4 py-3 transition-colors"
              >
                Use Redirect Sign-In
              </button>
            )}
          </div>

          <div className="pt-4 border-t border-neutral-100 dark:border-neutral-800 flex flex-wrap gap-4 text-xs text-neutral-500 dark:text-neutral-400">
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
              Terms of Service (Draft)
            </button>
            <button
              type="button"
              onClick={() => openLegalModal('ai-disclosure')}
              className="hover:text-neutral-900 dark:hover:text-neutral-100 underline underline-offset-4"
            >
              AI Usage Disclosure
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-10">
      {authError && (
        <div
          role="alert"
          className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-800 dark:text-amber-300 flex items-center justify-between gap-2"
        >
          <span>{authError}</span>
          <button
            type="button"
            onClick={clearAuthError}
            className="underline font-medium shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          {firebaseUser.photoURL ? (
            <img
              src={firebaseUser.photoURL}
              alt={userProfile?.displayName || 'User avatar'}
              className="h-12 w-12 rounded-full border border-neutral-200 dark:border-neutral-700 object-cover"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="h-12 w-12 rounded-full bg-violet-100 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 flex items-center justify-center font-semibold">
              <UserIcon className="h-5 w-5" />
            </div>
          )}
          <div>
            <h1 className="text-xl font-semibold text-neutral-900 dark:text-neutral-100">
              {userProfile?.displayName || firebaseUser.displayName || 'Creator'}
            </h1>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {firebaseUser.email} · {getPlanDisplayName(quotaSummary.plan)}
              {isAdmin ? ' · Verified Admin' : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openOnboardingModal}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-xs font-medium text-neutral-700 dark:text-neutral-200 px-3 py-2 transition-colors"
          >
            <Compass className="h-3.5 w-3.5" />
            Quick Start Guide
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => navigate('admin')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-violet-200 dark:border-violet-800 bg-violet-50/70 dark:bg-violet-950/40 text-xs font-medium text-violet-700 dark:text-violet-300 px-3 py-2 transition-colors"
            >
              <Shield className="h-3.5 w-3.5" />
              Admin Dashboard
            </button>
          )}
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-xs font-medium text-neutral-700 dark:text-neutral-200 px-3 py-2 transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Account Usage Overview */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4">
          <p className="text-xs text-neutral-500 dark:text-neutral-400">Monthly AI Quota</p>
          <p className="mt-1.5 text-2xl font-semibold text-neutral-900 dark:text-neutral-100 tabular-nums">
            {quotaSummary.remaining} / {quotaSummary.monthlyLimit}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
            Resets {formatDateOnlyInTimezone(quotaSummary.resetDateIso, activeTimezone, activeLocale)}
          </p>
        </div>

        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4">
          <p className="text-xs text-neutral-500 dark:text-neutral-400">Personal Projects</p>
          <p className="mt-1.5 text-2xl font-semibold text-neutral-900 dark:text-neutral-100 tabular-nums">
            {projects.length}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
            Isolated strictly to your UID
          </p>
        </div>

        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4">
          <p className="text-xs text-neutral-500 dark:text-neutral-400">Total Exports</p>
          <p className="mt-1.5 text-2xl font-semibold text-neutral-900 dark:text-neutral-100 tabular-nums">
            {quotaSummary.exportsCount}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
            PNG & JPG exact exports
          </p>
        </div>

        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4">
          <p className="text-xs text-neutral-500 dark:text-neutral-400">Registered Referrals</p>
          <p className="mt-1.5 text-2xl font-semibold text-neutral-900 dark:text-neutral-100 tabular-nums">
            {referrals.length}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
            Verified invite sign-ups
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Profile & Global Locale Settings */}
        <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 space-y-4">
          <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
            Profile & Global Preferences
          </h2>

          <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                Display Name
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={100}
                  value={displayNameInput}
                  onChange={(e) => setDisplayNameInput(e.target.value)}
                  className="flex-1 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-violet-500"
                />
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="rounded-lg bg-violet-600 hover:bg-violet-700 disabled:opacity-60 text-white text-xs font-medium px-4 py-2 transition-colors"
                >
                  {savingProfile ? 'Saving...' : 'Save'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                  Display Currency
                </label>
                <select
                  value={activeCurrency}
                  onChange={(e) => {
                    const currency = e.target.value as CurrencyCode;
                    updateSettings({ currency });
                    void updateProfilePreferences({ currency });
                  }}
                  className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs text-neutral-900 dark:text-neutral-100"
                >
                  {CURRENCIES.map((cur) => (
                    <option key={cur} value={cur}>
                      {cur} ({CURRENCY_PRICING[cur].symbol})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                  Workspace Language
                </label>
                <select
                  value={activeLocale}
                  onChange={(e) => {
                    const language = e.target.value as WorkspaceLanguage;
                    updateSettings({ language });
                    void updateProfilePreferences({ language });
                  }}
                  className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs text-neutral-900 dark:text-neutral-100"
                >
                  {LANGUAGES.map((lang) => (
                    <option key={lang.value} value={lang.value}>
                      {lang.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Timezone: <span className="font-mono text-neutral-700 dark:text-neutral-300">{activeTimezone}</span>
            </p>
          </form>
        </section>

        {/* Referral Sharing (Organic Growth — Zero Fake Rewards) */}
        <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Gift className="h-4 w-4 text-violet-600 dark:text-violet-400" />
              <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                Invite Creators & Businesses
              </h2>
            </div>
            <span className="text-xs font-mono font-semibold text-violet-700 dark:text-violet-300">
              {userProfile?.referralCode || '—'}
            </span>
          </div>

          <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
            Share your personal PIXORA STUDIO referral link. New accounts that sign up with your
            link are tracked honestly with anti-self-referral protection. No cash or monetary payouts
            are promised.
          </p>

          <div className="flex gap-2">
            <input
              type="text"
              readOnly
              value={referralShareUrl}
              className="flex-1 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 px-3 py-2 text-xs font-mono text-neutral-700 dark:text-neutral-300"
            />
            <button
              type="button"
              onClick={() => void handleCopyReferral()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 text-xs font-medium px-3.5 py-2 hover:opacity-90 transition-opacity"
            >
              {copiedReferral ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedReferral ? 'Copied' : 'Copy Link'}
            </button>
          </div>

          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Verified registrations from your link: <strong className="text-neutral-900 dark:text-neutral-100">{referrals.length}</strong>
          </p>
        </section>
      </div>

      {/* Subscription Status & Billing History */}
      <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-violet-600 dark:text-violet-400" />
            <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
              Subscription & Billing History
            </h2>
          </div>
          <button
            type="button"
            onClick={() => navigate('plans')}
            className="text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline"
          >
            Compare Free, Premium &amp; Pro
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl bg-neutral-50 dark:bg-neutral-950/60 border border-neutral-200/70 dark:border-neutral-800 p-3">
            <p className="text-neutral-500 dark:text-neutral-400">Current Tier</p>
            <p className="mt-1 font-semibold text-neutral-900 dark:text-neutral-100">
              {getPlanDisplayName(userProfile?.plan ?? 'free')}
            </p>
          </div>
          <div className="rounded-xl bg-neutral-50 dark:bg-neutral-950/60 border border-neutral-200/70 dark:border-neutral-800 p-3">
            <p className="text-neutral-500 dark:text-neutral-400">Subscription Status</p>
            <p className="mt-1 font-semibold text-neutral-900 dark:text-neutral-100">
              {formatSubscriptionStatus(userProfile?.subscriptionStatus)}
            </p>
          </div>
          <div className="rounded-xl bg-neutral-50 dark:bg-neutral-950/60 border border-neutral-200/70 dark:border-neutral-800 p-3">
            <p className="text-neutral-500 dark:text-neutral-400">Payment Gateway</p>
            <p className="mt-1 font-semibold text-neutral-900 dark:text-neutral-100">
              {quotaSummary.gatewayConfigured ? 'Configured' : 'Not Connected Yet'}
            </p>
          </div>
        </div>

        {billingHistory.length === 0 ? (
          <p className="text-xs text-neutral-500 dark:text-neutral-400 py-2">
            No billing transactions recorded. PIXORA STUDIO Free Plan requires no payment details.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500">
                  <th className="py-2 pr-4">Date</th>
                  <th className="py-2 pr-4">Plan</th>
                  <th className="py-2 pr-4">Amount</th>
                  <th className="py-2 pr-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {billingHistory.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2 pr-4">
                      {formatDateTimeInTimezone(item.createdAt, activeTimezone, activeLocale)}
                    </td>
                    <td className="py-2 pr-4 uppercase">{item.plan} ({item.billingCycle})</td>
                    <td className="py-2 pr-4">
                      {formatCurrencyAmount(item.amountMinor / 100, item.currency)}
                    </td>
                    <td className="py-2 pr-4 capitalize">{item.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Activity History */}
        <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-violet-600 dark:text-violet-400" />
            <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
              Recent Activity History
            </h2>
          </div>

          {recentUsageLogs.length === 0 ? (
            <p className="text-xs text-neutral-500 dark:text-neutral-400 py-4">
              Your real AI design runs, project creations, and exports will appear here as you create.
            </p>
          ) : (
            <ul className="divide-y divide-neutral-100 dark:divide-neutral-800 max-h-72 overflow-y-auto">
              {recentUsageLogs.map((log) => (
                <li key={log.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-neutral-900 dark:text-neutral-100 truncate">
                      {log.feature}
                    </p>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {formatDateTimeInTimezone(log.createdAt, activeTimezone, activeLocale)}
                      {log.estimatedTokens > 0 ? ` · ${log.estimatedTokens.toLocaleString()} tokens` : ''}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-[11px] font-medium ${
                      log.status === 'success'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : log.status === 'quota_blocked'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {log.status === 'success'
                      ? 'Completed'
                      : log.status === 'quota_blocked'
                        ? 'Quota Limit'
                        : log.errorCode || 'Error'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* User Feedback, Bug Reports & Feature Requests */}
        <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <MessageSquarePlus className="h-4 w-4 text-violet-600 dark:text-violet-400" />
            <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
              Send Feedback, Report a Bug, or Request a Feature
            </h2>
          </div>

          <form onSubmit={(e) => void handleSubmitFeedback(e)} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <select
                value={fbCategory}
                onChange={(e) => setFbCategory(e.target.value as FeedbackCategory)}
                className="rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs text-neutral-900 dark:text-neutral-100"
              >
                <option value="suggestion">Suggestion</option>
                <option value="feature_request">Feature Request</option>
                <option value="bug">Bug Report</option>
                <option value="ai_failure">Failed AI Generation</option>
                <option value="rating">Product Rating</option>
              </select>

              <div className="flex items-center justify-end gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setFbRating(star)}
                    className="p-1 text-amber-500 hover:scale-110 transition-transform"
                    aria-label={`Rate ${star} stars`}
                  >
                    <Star
                      className="h-4 w-4"
                      fill={star <= fbRating ? 'currentColor' : 'none'}
                    />
                  </button>
                ))}
              </div>
            </div>

            <input
              type="text"
              required
              maxLength={140}
              placeholder="Short summary (e.g., Add SVG export or report mobile touch issue)"
              value={fbTitle}
              onChange={(e) => setFbTitle(e.target.value)}
              className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-violet-500"
            />

            <textarea
              required
              rows={3}
              maxLength={2000}
              placeholder="Share details so we can build what helps you most..."
              value={fbMessage}
              onChange={(e) => setFbMessage(e.target.value)}
              className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-violet-500 resize-none"
            />

            <button
              type="submit"
              disabled={submittingFb}
              className="rounded-lg bg-violet-600 hover:bg-violet-700 disabled:opacity-60 text-white text-xs font-medium px-4 py-2 transition-colors"
            >
              {submittingFb ? 'Submitting...' : 'Submit Feedback'}
            </button>
          </form>

          {userFeedback.length > 0 && (
            <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 space-y-1.5">
              <p className="text-[11px] font-medium text-neutral-500 uppercase tracking-wider">
                Your Recent Submissions ({userFeedback.length})
              </p>
              {userFeedback.slice(0, 3).map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between text-xs text-neutral-700 dark:text-neutral-300"
                >
                  <span className="truncate pr-3">{item.title}</span>
                  <span className="text-[11px] capitalize text-neutral-500 shrink-0">
                    {item.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Legal Links & Danger Zone Account Deletion */}
      <section className="rounded-2xl border border-rose-200/80 dark:border-rose-900/60 bg-white dark:bg-neutral-900 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-rose-700 dark:text-rose-400 flex items-center gap-2">
              <Trash2 className="h-4 w-4" />
              Delete Account & Workspace Data
            </h2>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
              Permanently deletes your PIXORA STUDIO profile, synced project metadata, usage logs,
              feedback, referral code, local workspace data, and Firebase Auth account.
            </p>
          </div>
          {!showDeleteConfirm && (
            <button
              type="button"
              onClick={() => setShowDeleteConfirm(true)}
              className="shrink-0 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-medium px-3.5 py-2 transition-colors"
            >
              Delete Account
            </button>
          )}
        </div>

        {showDeleteConfirm && (
          <div className="rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 p-4 space-y-3">
            <p className="text-xs text-rose-900 dark:text-rose-200 font-medium">
              Type <span className="font-mono font-bold">DELETE</span> below to permanently remove your account. This action cannot be undone.
            </p>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="Type DELETE"
                className="rounded-lg border border-rose-300 dark:border-rose-800 bg-white dark:bg-neutral-950 px-3 py-1.5 text-xs text-neutral-900 dark:text-neutral-100"
              />
              <button
                type="button"
                disabled={deletingAccount || deleteConfirmText.trim().toUpperCase() !== 'DELETE'}
                onClick={() => void handleDeleteAccount()}
                className="rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-medium px-4 py-1.5"
              >
                {deletingAccount ? 'Deleting...' : 'Confirm Permanent Deletion'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowDeleteConfirm(false);
                  setDeleteConfirmText('');
                }}
                className="rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs px-3 py-1.5 text-neutral-700 dark:text-neutral-300"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 flex flex-wrap items-center gap-4 text-xs text-neutral-500 dark:text-neutral-400">
          <span className="inline-flex items-center gap-1">
            <Sparkles className="h-3.5 w-3.5 text-violet-500" />
            Policies:
          </span>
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
            Terms of Service (Draft)
          </button>
          <button
            type="button"
            onClick={() => openLegalModal('ai-disclosure')}
            className="hover:text-neutral-900 dark:hover:text-neutral-100 underline underline-offset-4"
          >
            AI Usage Disclosure
          </button>
        </div>
      </section>
    </div>
  );
}
