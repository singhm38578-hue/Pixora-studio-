import { useState } from 'react';
import { Download, Monitor, Moon, ShieldCheck, Sun, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  CURRENT_WORKSPACE_PLAN,
  PLANNED_FUTURE_MODULES,
} from '../../lib/platform/capabilities';
import { CURRENCY_PRICING, detectBrowserTimezone } from '../../lib/saas/plans';
import { exportWorkspaceBackup, formatBytes } from '../../lib/storage';
import type { CurrencyCode } from '../../types/saas';
import type {
  AppearanceMode,
  CreatorFocus,
  WorkspaceLanguage,
} from '../../types/workspace';
import { ConfirmDialog } from '../ui/ConfirmDialog';

const APPEARANCE_OPTIONS: Array<{
  id: AppearanceMode;
  label: string;
  icon: typeof Sun;
}> = [
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark', icon: Moon },
  { id: 'system', label: 'System', icon: Monitor },
];

const LANGUAGE_OPTIONS: Array<{ value: WorkspaceLanguage; label: string }> = [
  { value: 'en-US', label: 'English (United States)' },
  { value: 'en-GB', label: 'English (United Kingdom)' },
  { value: 'hi-IN', label: 'हिन्दी (Hindi)' },
  { value: 'es-ES', label: 'Español (Spanish)' },
  { value: 'fr-FR', label: 'Français (French)' },
];

const CREATOR_FOCUS_OPTIONS: Array<{ value: CreatorFocus; label: string }> = [
  { value: 'creator', label: 'Content Creator' },
  { value: 'business', label: 'Business / Marketing' },
  { value: 'designer', label: 'Designer' },
  { value: 'personal', label: 'Personal Projects' },
];

export function SettingsScreen() {
  const {
    settings,
    updateSettings,
    storageBreakdown,
    projects,
    favoriteTemplateIds,
    libraryAssets,
    brandKit,
    clearAllLocalData,
    navigate,
    openLegalModal,
    pushToast,
  } = useWorkspace();
  const { isSignedIn, userProfile, updateProfilePreferences } = useAuth();

  const [displayNameDraft, setDisplayNameDraft] = useState(settings.displayName);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const activeCurrency: CurrencyCode = userProfile?.currency || settings.currency || 'INR';
  const activeTimezone = userProfile?.timezone || settings.timezone || detectBrowserTimezone();

  const usedPercent = Math.min(
    100,
    Math.round((storageBreakdown.totalBytes / storageBreakdown.quotaEstimateBytes) * 100)
  );

  const handleSaveProfile = (event: React.FormEvent) => {
    event.preventDefault();
    updateSettings({ displayName: displayNameDraft.trim() });
    pushToast({
      title: 'Profile preferences saved',
      description: 'Stored locally on this device.',
      tone: 'success',
    });
  };

  const handleExportBackup = () => {
    exportWorkspaceBackup({
      projects,
      favoriteTemplateIds,
      libraryAssets,
      brandKit,
      settings,
    });
    pushToast({
      title: 'Backup exported',
      description: 'Downloaded your local PIXORA STUDIO JSON archive.',
      tone: 'success',
    });
  };

  return (
    <div className="max-w-3xl space-y-10">
      <header className="border-b border-[#E4E4E8] pb-6 dark:border-[#272732]">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-[#18181B] sm:text-3xl dark:text-[#F4F4F5]">
          Settings
        </h1>
        <p className="mt-1.5 text-sm text-[#52525B] dark:text-[#B4B4C0]">
          Customize your workspace appearance, language, local storage, and privacy preferences.
        </p>
      </header>

      {/* 1. Profile Preferences */}
      <section aria-labelledby="settings-profile-heading" className="space-y-4">
        <div>
          <h2
            id="settings-profile-heading"
            className="font-display text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]"
          >
            Profile Preferences
          </h2>
          <p className="mt-1 text-xs text-[#71717A] dark:text-[#8A8A98]">
            Personalize how PIXORA STUDIO greets you. No account or sign-in is required in Phase 1.
          </p>
        </div>

        <form
          onSubmit={handleSaveProfile}
          className="space-y-4 rounded-xl border border-[#E4E4E8] bg-white p-5 dark:border-[#272732] dark:bg-[#15151B]"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
                Display Name (Local Only)
              </span>
              <input
                type="text"
                value={displayNameDraft}
                onChange={(event) => setDisplayNameDraft(event.target.value)}
                placeholder="Optional workspace name"
                className="mt-1.5 h-10 w-full rounded-lg border border-[#E4E4E8] bg-white px-3 text-sm text-[#18181B] placeholder:text-[#71717A] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5] dark:placeholder:text-[#8A8A98]"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
                Creative Focus
              </span>
              <select
                value={settings.creatorFocus}
                onChange={(event) =>
                  updateSettings({ creatorFocus: event.target.value as CreatorFocus })
                }
                className="mt-1.5 h-10 w-full rounded-lg border border-[#E4E4E8] bg-white px-3 text-sm text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
              >
                {CREATOR_FOCUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex h-9 items-center rounded-lg bg-[#6D28D9] px-4 text-xs font-medium text-white transition-studio hover:bg-[#5B21B6] whitespace-nowrap dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
            >
              Save Preferences
            </button>
          </div>
        </form>
      </section>

      {/* 2. Appearance */}
      <section
        aria-labelledby="settings-appearance-heading"
        className="space-y-4 border-t border-[#E4E4E8] pt-8 dark:border-[#272732]"
      >
        <div>
          <h2
            id="settings-appearance-heading"
            className="font-display text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]"
          >
            Appearance
          </h2>
          <p className="mt-1 text-xs text-[#71717A] dark:text-[#8A8A98]">
            Switch between crisp light surfaces, calm dark mode, or follow your operating system preference.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3">
          {APPEARANCE_OPTIONS.map((option) => {
            const Icon = option.icon;
            const active = settings.appearance === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => updateSettings({ appearance: option.id })}
                aria-pressed={active}
                className={`flex flex-col items-center justify-center gap-2 rounded-xl border p-4 text-xs font-medium transition-studio ${
                  active
                    ? 'border-[#6D28D9] bg-[#F5F3FF] text-[#5B21B6] dark:border-[#8B5CF6] dark:bg-[#7C3AED]/15 dark:text-[#C4B5FD]'
                    : 'border-[#E4E4E8] bg-white text-[#52525B] hover:border-[#D4D4DC] hover:text-[#18181B] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#B4B4C0] dark:hover:border-[#363645] dark:hover:text-[#F4F4F5]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{option.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Language */}
      <section
        aria-labelledby="settings-language-heading"
        className="space-y-4 border-t border-[#E4E4E8] pt-8 dark:border-[#272732]"
      >
        <div>
          <h2
            id="settings-language-heading"
            className="font-display text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]"
          >
            Language
          </h2>
          <p className="mt-1 text-xs text-[#71717A] dark:text-[#8A8A98]">
            Choose your preferred language and regional date format for the workspace.
          </p>
        </div>

        <div className="rounded-xl border border-[#E4E4E8] bg-white p-5 space-y-4 dark:border-[#272732] dark:bg-[#15151B]">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
                Workspace Language
              </span>
              <select
                value={settings.language}
                onChange={(event) => {
                  const nextLang = event.target.value as WorkspaceLanguage;
                  updateSettings({ language: nextLang });
                  if (isSignedIn) void updateProfilePreferences({ language: nextLang });
                  pushToast({
                    title: 'Language preference updated',
                    description:
                      LANGUAGE_OPTIONS.find((item) => item.value === nextLang)?.label ?? nextLang,
                    tone: 'neutral',
                  });
                }}
                className="mt-1.5 h-10 w-full rounded-lg border border-[#E4E4E8] bg-white px-3 text-sm text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
              >
                {LANGUAGE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
                Pricing Display Currency
              </span>
              <select
                value={activeCurrency}
                onChange={(event) => {
                  const nextCurrency = event.target.value as CurrencyCode;
                  updateSettings({ currency: nextCurrency });
                  if (isSignedIn) void updateProfilePreferences({ currency: nextCurrency });
                  pushToast({
                    title: 'Currency preference updated',
                    description: `${nextCurrency} (${CURRENCY_PRICING[nextCurrency].symbol})`,
                    tone: 'neutral',
                  });
                }}
                className="mt-1.5 h-10 w-full rounded-lg border border-[#E4E4E8] bg-white px-3 text-sm text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
              >
                {(['INR', 'USD', 'EUR', 'GBP'] as CurrencyCode[]).map((cur) => (
                  <option key={cur} value={cur}>
                    {cur} ({CURRENCY_PRICING[cur].symbol})
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="text-xs text-[#71717A] dark:text-[#8A8A98]">
            Detected timezone for dates and quota resets:{' '}
            <span className="font-mono-tabular text-[#18181B] dark:text-[#F4F4F5]">
              {activeTimezone}
            </span>
          </p>
        </div>
      </section>

      {/* 4. Storage Information */}
      <section
        aria-labelledby="settings-storage-heading"
        className="space-y-4 border-t border-[#E4E4E8] pt-8 dark:border-[#272732]"
      >
        <div>
          <h2
            id="settings-storage-heading"
            className="font-display text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]"
          >
            Storage Information
          </h2>
          <p className="mt-1 text-xs text-[#71717A] dark:text-[#8A8A98]">
            Live breakdown of browser local storage currently used by PIXORA STUDIO on this device.
          </p>
        </div>

        <div className="rounded-xl border border-[#E4E4E8] bg-white p-5 dark:border-[#272732] dark:bg-[#15151B]">
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-sm font-medium text-[#18181B] dark:text-[#F4F4F5]">
              Local Browser Storage
            </span>
            <span className="font-mono-tabular text-xs text-[#52525B] dark:text-[#B4B4C0]">
              {formatBytes(storageBreakdown.totalBytes)} of ~
              {formatBytes(storageBreakdown.quotaEstimateBytes)} ({usedPercent}%)
            </span>
          </div>

          <div
            role="progressbar"
            aria-valuenow={usedPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Local storage usage"
            className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#F4F4F6] dark:bg-[#1C1C24]"
          >
            <div
              className="h-full rounded-full bg-[#6D28D9] transition-studio dark:bg-[#8B5CF6]"
              style={{ width: `${Math.max(usedPercent, storageBreakdown.totalBytes > 0 ? 2 : 0)}%` }}
            />
          </div>

          <dl className="mt-5 divide-y divide-[#E4E4E8] border-y border-[#E4E4E8] text-xs dark:divide-[#272732] dark:border-[#272732]">
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-[#52525B] dark:text-[#B4B4C0]">
                Project Index ({projects.length})
              </dt>
              <dd className="font-mono-tabular text-[#18181B] dark:text-[#F4F4F5]">
                {formatBytes(storageBreakdown.projectsBytes)}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-[#52525B] dark:text-[#B4B4C0]">
                Saved Canvas Data (IndexedDB)
              </dt>
              <dd className="font-mono-tabular text-[#18181B] dark:text-[#F4F4F5]">
                {formatBytes(storageBreakdown.editorDocsBytes)}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-[#52525B] dark:text-[#B4B4C0]">
                Creative Library Assets (IndexedDB, {libraryAssets.length})
              </dt>
              <dd className="font-mono-tabular text-[#18181B] dark:text-[#F4F4F5]">
                {formatBytes(storageBreakdown.libraryBytes)}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-[#52525B] dark:text-[#B4B4C0]">Brand Kit</dt>
              <dd className="font-mono-tabular text-[#18181B] dark:text-[#F4F4F5]">
                {formatBytes(storageBreakdown.brandBytes)}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-[#52525B] dark:text-[#B4B4C0]">Preferences & Favorites</dt>
              <dd className="font-mono-tabular text-[#18181B] dark:text-[#F4F4F5]">
                {formatBytes(storageBreakdown.settingsBytes)}
              </dd>
            </div>
          </dl>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleExportBackup}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E4E4E8] bg-white px-3.5 text-xs font-medium text-[#18181B] transition-studio hover:bg-[#F4F4F6] whitespace-nowrap dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5] dark:hover:bg-[#24242F]"
            >
              <Download className="h-3.5 w-3.5" />
              Export Local Backup (JSON)
            </button>

            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-medium text-[#DC2626] transition-studio hover:bg-red-50 whitespace-nowrap dark:text-red-400 dark:hover:bg-red-950/40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Local Data
            </button>
          </div>
        </div>
      </section>

      {/* 5. Privacy Information */}
      <section
        aria-labelledby="settings-privacy-heading"
        className="space-y-4 border-t border-[#E4E4E8] pt-8 dark:border-[#272732]"
      >
        <div>
          <h2
            id="settings-privacy-heading"
            className="font-display text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]"
          >
            Privacy Information
          </h2>
        </div>

        <div className="rounded-xl border border-[#E4E4E8] bg-white p-5 dark:border-[#272732] dark:bg-[#15151B]">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#6D28D9] dark:text-[#A78BFA]" />
            <div className="space-y-2 text-sm leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
              <p className="font-medium text-[#18181B] dark:text-[#F4F4F5]">
                Local-first storage, on-demand AI processing
              </p>
              <p className="text-xs leading-relaxed">
                Your projects, editable canvas documents, uploaded images, brand profiles, and preferences are stored privately on this device (and synced to Firebase when you sign in). Background Remover runs 100% locally in your browser. When you explicitly trigger AI Layout Generator, AI Content Writer, Talk to Your Design, or Smart Resize, only your prompt and lightweight layout metadata are sent to the server-side Gemini API; only the Uploaded Design Image mode in AI Design Checker sends the selected design image for visual critique.
              </p>
              <p className="text-xs leading-relaxed">
                Clearing your browser site data or clicking &ldquo;Clear Local Data&rdquo; above permanently removes your stored items from this device. Use &ldquo;Export Local Backup&rdquo; whenever you want a copy.
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-2 text-xs">
                <button
                  type="button"
                  onClick={() => openLegalModal('privacy')}
                  className="font-medium text-[#6D28D9] hover:underline dark:text-[#A78BFA]"
                >
                  Privacy Policy (Draft)
                </button>
                <button
                  type="button"
                  onClick={() => openLegalModal('terms')}
                  className="font-medium text-[#6D28D9] hover:underline dark:text-[#A78BFA]"
                >
                  Terms of Service (Draft)
                </button>
                <button
                  type="button"
                  onClick={() => openLegalModal('ai-disclosure')}
                  className="font-medium text-[#6D28D9] hover:underline dark:text-[#A78BFA]"
                >
                  AI Usage Disclosure
                </button>
                <button
                  type="button"
                  onClick={() => navigate('plans')}
                  className="font-medium text-[#6D28D9] hover:underline dark:text-[#A78BFA]"
                >
                  Compare Free vs Pro
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Workspace Plan & Roadmap Transparency */}
      <section
        aria-labelledby="settings-plan-heading"
        className="space-y-4 border-t border-[#E4E4E8] pt-8 dark:border-[#272732]"
      >
        <div>
          <h2
            id="settings-plan-heading"
            className="font-display text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]"
          >
            Workspace Plan &amp; Product Roadmap
          </h2>
          <p className="mt-1 text-xs text-[#71717A] dark:text-[#8A8A98]">
            Transparent status of what is currently active versus planned for future phases.
          </p>
        </div>

        <div className="space-y-5 rounded-xl border border-[#E4E4E8] bg-white p-5 dark:border-[#272732] dark:bg-[#15151B]">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#E4E4E8] pb-4 dark:border-[#272732]">
            <div>
              <p className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                {CURRENT_WORKSPACE_PLAN.name}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
                {CURRENT_WORKSPACE_PLAN.summary}
              </p>
            </div>
            <span className="font-mono-tabular text-xs font-medium text-[#6D28D9] dark:text-[#A78BFA]">
              Active · {CURRENT_WORKSPACE_PLAN.priceLabel} · No billing
            </span>
          </div>

          <div>
            <p className="text-xs font-medium text-[#18181B] dark:text-[#F4F4F5]">
              Planned Future Modules (Not Yet Implemented)
            </p>
            <dl className="mt-2.5 divide-y divide-[#E4E4E8] text-xs dark:divide-[#272732]">
              {PLANNED_FUTURE_MODULES.map((mod) => (
                <div
                  key={mod.id}
                  className="flex flex-col justify-between gap-1 py-2.5 sm:flex-row sm:items-center"
                >
                  <div>
                    <dt className="font-medium text-[#18181B] dark:text-[#F4F4F5]">{mod.name}</dt>
                    <dd className="mt-0.5 text-[11px] text-[#71717A] dark:text-[#8A8A98]">
                      {mod.summary}
                    </dd>
                  </div>
                  <span className="shrink-0 text-[11px] text-[#71717A] dark:text-[#8A8A98]">
                    Planned
                  </span>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear all local workspace data?"
        description="This permanently deletes all saved projects, uploaded library assets, favorites, brand kit settings, and preferences stored in this browser."
        confirmLabel="Clear all data"
        destructive
        onCancel={() => setConfirmClearOpen(false)}
        onConfirm={() => {
          clearAllLocalData();
          setDisplayNameDraft('');
          setConfirmClearOpen(false);
        }}
      />
    </div>
  );
}
