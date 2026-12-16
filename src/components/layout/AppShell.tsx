import React, { useEffect, useState } from 'react';
import {
  CalendarDays,
  Compass,
  CreditCard,
  Eraser,
  FolderKanban,
  Globe,
  HelpCircle,
  Home,
  Images,
  Info,
  LayoutTemplate,
  LogIn,
  Menu,
  MessageSquarePlus,
  Moon,
  Palette,
  PenTool,
  Plus,
  PlusSquare,
  ScanSearch,
  Settings,
  Shield,
  Sparkles,
  Sun,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useI18n } from '../../lib/i18n/translations';
import { APP_ROUTES, getPathForSection } from '../../lib/routes';
import type { NavSection } from '../../types/workspace';
import { BrandMark } from '../ui/BrandMark';

interface NavItemConfig {
  id: NavSection;
  labelKey: keyof ReturnType<typeof useI18n>['t']['nav'];
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

const PRIMARY_NAV_ITEMS: NavItemConfig[] = [
  { id: 'home', labelKey: 'home', mobileLabel: 'Home', icon: Home },
  { id: 'create', labelKey: 'create', mobileLabel: 'Create', icon: PlusSquare },
  { id: 'templates', labelKey: 'templates', mobileLabel: 'Templates', icon: LayoutTemplate },
  { id: 'projects', labelKey: 'projects', mobileLabel: 'Projects', icon: FolderKanban },
];

const TOOLS_NAV_ITEMS: NavItemConfig[] = [
  { id: 'writer', labelKey: 'writer', mobileLabel: 'Writer', icon: PenTool },
  { id: 'bg-remover', labelKey: 'bgRemover', mobileLabel: 'BG Cut', icon: Eraser },
  { id: 'design-checker', labelKey: 'designChecker', mobileLabel: 'Checker', icon: ScanSearch },
];

const WORKSPACE_NAV_ITEMS: NavItemConfig[] = [
  { id: 'planner', labelKey: 'planner', mobileLabel: 'Planner', icon: CalendarDays },
  { id: 'library', labelKey: 'library', mobileLabel: 'Library', icon: Images },
  { id: 'brand', labelKey: 'brand', mobileLabel: 'Brand', icon: Palette },
  { id: 'teams', labelKey: 'teams', mobileLabel: 'Teams', icon: Users },
  { id: 'plans', labelKey: 'plans', mobileLabel: 'Pricing', icon: CreditCard },
  { id: 'account', labelKey: 'account', mobileLabel: 'Account', icon: UserIcon },
  { id: 'settings', labelKey: 'settings', mobileLabel: 'Settings', icon: Settings },
];

const PUBLIC_INFO_NAV_ITEMS: NavItemConfig[] = [
  { id: 'features', labelKey: 'features', mobileLabel: 'Features', icon: Sparkles },
  { id: 'about', labelKey: 'about', mobileLabel: 'About', icon: Info },
  { id: 'help', labelKey: 'help', mobileLabel: 'Help', icon: HelpCircle },
];

const ADMIN_NAV_ITEM: NavItemConfig = {
  id: 'admin',
  labelKey: 'admin',
  mobileLabel: 'Admin',
  icon: Shield,
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const { activeSection, navigate, resolvedTheme, updateSettings, openFeedbackModal } =
    useWorkspace();
  const {
    isSignedIn,
    isAdmin,
    firebaseUser,
    userProfile,
    quotaSummary,
    signInWithGoogle,
    signInWithGoogleRedirect,
    signingIn,
    authError,
    isEmbeddedPreview,
    clearAuthError,
    openOnboardingModal,
  } = useAuth();
  const { t, isHindi, toggleHindiEnglish } = useI18n();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const visibleWorkspaceItems = isAdmin
    ? [...WORKSPACE_NAV_ITEMS, ADMIN_NAV_ITEM]
    : WORKSPACE_NAV_ITEMS;
  const allMobileNavItems = [
    ...PRIMARY_NAV_ITEMS,
    ...TOOLS_NAV_ITEMS,
    ...visibleWorkspaceItems,
    ...PUBLIC_INFO_NAV_ITEMS,
  ];

  const isSecondaryActive =
    TOOLS_NAV_ITEMS.some((item) => item.id === activeSection) ||
    visibleWorkspaceItems.some((item) => item.id === activeSection) ||
    PUBLIC_INFO_NAV_ITEMS.some((item) => item.id === activeSection) ||
    activeSection === 'contact' ||
    activeSection === 'privacy' ||
    activeSection === 'terms';

  const currentMeta = APP_ROUTES[activeSection] ?? APP_ROUTES.home;

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [mobileMenuOpen]);

  const handleMobileNavigate = (section: NavSection) => {
    navigate(section);
    setMobileMenuOpen(false);
  };

  const toggleQuickTheme = () => {
    updateSettings({ appearance: resolvedTheme === 'dark' ? 'light' : 'dark' });
  };

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#FAFAFB] text-[#18181B] dark:bg-[#0D0D11] dark:text-[#F4F4F5]">
      {/* Desktop Sidebar */}
      <aside
        aria-label="Primary navigation"
        className="fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col border-r border-[#E4E4E8] bg-white lg:flex dark:border-[#272732] dark:bg-[#15151B]"
      >
        <div className="flex h-14 items-center gap-2.5 border-b border-[#E4E4E8] px-5 dark:border-[#272732]">
          <a
            href={getPathForSection('home')}
            onClick={(e) => {
              e.preventDefault();
              navigate('home');
            }}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0"
          >
            <BrandMark size={24} />
            <span className="font-display text-[15px] font-semibold tracking-tight text-[#18181B] dark:text-[#F4F4F5]">
              PIXORA STUDIO
            </span>
          </a>
        </div>

        <nav className="flex flex-1 flex-col justify-between overflow-y-auto px-3 py-4">
          <div className="space-y-5">
            <div className="space-y-1">
              {PRIMARY_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-studio whitespace-nowrap ${
                      active
                        ? 'bg-[#F5F3FF] text-[#5B21B6] dark:bg-[#7C3AED]/15 dark:text-[#C4B5FD]'
                        : 'text-[#52525B] hover:bg-[#F4F4F6] hover:text-[#18181B] dark:text-[#B4B4C0] dark:hover:bg-[#1C1C24] dark:hover:text-[#F4F4F5]'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active
                          ? 'text-[#6D28D9] dark:text-[#A78BFA]'
                          : 'text-[#71717A] dark:text-[#8A8A98]'
                      }`}
                    />
                    <span className="truncate">{t.nav[item.labelKey]}</span>
                  </button>
                );
              })}
            </div>

            <div className="border-t border-[#E4E4E8] pt-3.5 dark:border-[#272732]">
              <p className="px-3 pb-1.5 text-xs font-medium text-[#71717A] dark:text-[#8A8A98]">
                {t.nav.toolsGroup}
              </p>
              <div className="space-y-0.5">
                {TOOLS_NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigate(item.id)}
                      aria-current={active ? 'page' : undefined}
                      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-studio whitespace-nowrap ${
                        active
                          ? 'bg-[#F5F3FF] text-[#5B21B6] dark:bg-[#7C3AED]/15 dark:text-[#C4B5FD]'
                          : 'text-[#52525B] hover:bg-[#F4F4F6] hover:text-[#18181B] dark:text-[#B4B4C0] dark:hover:bg-[#1C1C24] dark:hover:text-[#F4F4F5]'
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active
                            ? 'text-[#6D28D9] dark:text-[#A78BFA]'
                            : 'text-[#71717A] dark:text-[#8A8A98]'
                        }`}
                      />
                      <span className="truncate">{t.nav[item.labelKey]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-[#E4E4E8] pt-3.5 dark:border-[#272732]">
              <p className="px-3 pb-1.5 text-xs font-medium text-[#71717A] dark:text-[#8A8A98]">
                {t.nav.workspaceGroup}
              </p>
              <div className="space-y-0.5">
                {visibleWorkspaceItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigate(item.id)}
                      aria-current={active ? 'page' : undefined}
                      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-studio whitespace-nowrap ${
                        active
                          ? 'bg-[#F5F3FF] text-[#5B21B6] dark:bg-[#7C3AED]/15 dark:text-[#C4B5FD]'
                          : 'text-[#52525B] hover:bg-[#F4F4F6] hover:text-[#18181B] dark:text-[#B4B4C0] dark:hover:bg-[#1C1C24] dark:hover:text-[#F4F4F5]'
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active
                            ? 'text-[#6D28D9] dark:text-[#A78BFA]'
                            : 'text-[#71717A] dark:text-[#8A8A98]'
                        }`}
                      />
                      <span className="truncate">{t.nav[item.labelKey]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="space-y-2 border-t border-[#E4E4E8] pt-3 dark:border-[#272732]">
            {isSignedIn && (
              <button
                type="button"
                onClick={() => navigate('plans')}
                className="w-full rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] px-3 py-2 text-left transition-studio hover:border-[#6D28D9]/40 dark:border-[#272732] dark:bg-[#1C1C24]"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-[#18181B] dark:text-[#F4F4F5]">
                    {quotaSummary.plan === 'pro'
                      ? 'PIXORA Pro'
                      : quotaSummary.plan === 'premium'
                        ? 'PIXORA Premium'
                        : 'Free Plan'}
                  </span>
                  <span className="font-mono-tabular text-[#6D28D9] dark:text-[#A78BFA]">
                    {quotaSummary.remaining}/{quotaSummary.monthlyLimit} AI
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E4E4E8] dark:bg-[#272732]">
                  <div
                    className="h-full rounded-full bg-[#6D28D9] dark:bg-[#8B5CF6]"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(
                          (quotaSummary.monthlyUsed / Math.max(1, quotaSummary.monthlyLimit)) * 100
                        )
                      )}%`,
                    }}
                  />
                </div>
              </button>
            )}

            <button
              type="button"
              onClick={toggleHindiEnglish}
              className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium text-[#52525B] transition-studio hover:bg-[#F4F4F6] hover:text-[#18181B] dark:text-[#B4B4C0] dark:hover:bg-[#1C1C24] dark:hover:text-[#F4F4F5]"
            >
              <span className="flex items-center gap-2.5">
                <Globe className="h-3.5 w-3.5 text-[#71717A] dark:text-[#8A8A98]" />
                <span>{isHindi ? 'हिन्दी (Hindi)' : 'English'}</span>
              </span>
              <span className="font-mono-tabular text-[11px] text-[#6D28D9] dark:text-[#A78BFA]">
                {isHindi ? 'EN' : 'हिं'}
              </span>
            </button>

            <button
              type="button"
              onClick={openOnboardingModal}
              className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium text-[#52525B] transition-studio hover:bg-[#F4F4F6] hover:text-[#18181B] dark:text-[#B4B4C0] dark:hover:bg-[#1C1C24] dark:hover:text-[#F4F4F5]"
            >
              <span className="flex items-center gap-2.5">
                <Compass className="h-3.5 w-3.5 text-[#6D28D9] dark:text-[#A78BFA]" />
                <span>Quick Start Guide</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => openFeedbackModal({ pageContext: `/${activeSection}` })}
              className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium text-[#52525B] transition-studio hover:bg-[#F4F4F6] hover:text-[#18181B] dark:text-[#B4B4C0] dark:hover:bg-[#1C1C24] dark:hover:text-[#F4F4F5]"
            >
              <span className="flex items-center gap-2.5">
                <MessageSquarePlus className="h-3.5 w-3.5 text-[#6D28D9] dark:text-[#A78BFA]" />
                <span>Beta Feedback / Bug</span>
              </span>
            </button>

            <button
              type="button"
              onClick={toggleQuickTheme}
              className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium text-[#52525B] transition-studio hover:bg-[#F4F4F6] hover:text-[#18181B] dark:text-[#B4B4C0] dark:hover:bg-[#1C1C24] dark:hover:text-[#F4F4F5]"
            >
              <span className="flex items-center gap-2.5">
                {resolvedTheme === 'dark' ? (
                  <Sun className="h-3.5 w-3.5 text-[#8A8A98]" />
                ) : (
                  <Moon className="h-3.5 w-3.5 text-[#71717A]" />
                )}
                <span>{resolvedTheme === 'dark' ? t.nav.lightMode : t.nav.darkMode}</span>
              </span>
            </button>
          </div>
        </nav>
      </aside>

      {/* Main Column */}
      <div className="flex min-h-screen min-w-0 max-w-full flex-col lg:pl-[248px]">
        {/* Desktop Compact Top Navigation */}
        <header className="sticky top-0 z-20 hidden h-14 items-center justify-between gap-6 border-b border-[#E4E4E8] bg-white/95 px-8 backdrop-blur-xs lg:flex dark:border-[#272732] dark:bg-[#15151B]/95">
          <p className="text-sm font-medium text-[#52525B] whitespace-nowrap shrink-0 dark:text-[#B4B4C0]">
            {currentMeta.breadcrumb}
          </p>

          <div className="flex items-center gap-3 shrink-0">
            <nav aria-label="Quick site links" className="hidden xl:flex items-center gap-5 pr-2 text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
              <a
                href={getPathForSection('templates')}
                onClick={(e) => {
                  e.preventDefault();
                  navigate('templates');
                }}
                className="hover:text-[#18181B] dark:hover:text-[#F4F4F5] whitespace-nowrap"
              >
                {t.nav.templates}
              </a>
              <a
                href={getPathForSection('features')}
                onClick={(e) => {
                  e.preventDefault();
                  navigate('features');
                }}
                className="hover:text-[#18181B] dark:hover:text-[#F4F4F5] whitespace-nowrap"
              >
                {t.nav.features}
              </a>
              <a
                href={getPathForSection('plans')}
                onClick={(e) => {
                  e.preventDefault();
                  navigate('plans');
                }}
                className="hover:text-[#18181B] dark:hover:text-[#F4F4F5] whitespace-nowrap"
              >
                {t.nav.plans}
              </a>
              <a
                href={getPathForSection('help')}
                onClick={(e) => {
                  e.preventDefault();
                  navigate('help');
                }}
                className="hover:text-[#18181B] dark:hover:text-[#F4F4F5] whitespace-nowrap"
              >
                {t.nav.help}
              </a>
            </nav>

            {isSignedIn && (
              <button
                type="button"
                onClick={() => navigate('plans')}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] px-2.5 text-xs font-medium text-[#52525B] hover:border-[#6D28D9]/40 hover:text-[#18181B] whitespace-nowrap shrink-0 dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#B4B4C0] dark:hover:text-[#F4F4F5]"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#6D28D9] dark:text-[#A78BFA]" />
                <span className="font-mono-tabular">
                  {quotaSummary.remaining}/{quotaSummary.monthlyLimit} AI
                </span>
              </button>
            )}

            {activeSection !== 'create' ? (
              <button
                type="button"
                onClick={() => navigate('create')}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#6D28D9] px-4 text-xs font-medium text-white transition-studio hover:bg-[#5B21B6] whitespace-nowrap shrink-0 dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
              >
                <Plus className="h-3.5 w-3.5" />
                {t.nav.create}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate('projects')}
                className="inline-flex h-9 items-center rounded-lg border border-[#E4E4E8] bg-white px-4 text-xs font-medium text-[#18181B] transition-studio hover:bg-[#F4F4F6] whitespace-nowrap shrink-0 dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5] dark:hover:bg-[#24242F]"
              >
                {t.nav.projects}
              </button>
            )}

            {isSignedIn ? (
              <button
                type="button"
                onClick={() => navigate('account')}
                aria-label="Open account workspace"
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#E4E4E8] bg-white px-2.5 text-xs font-medium text-[#18181B] hover:bg-[#F4F4F6] whitespace-nowrap shrink-0 dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5] dark:hover:bg-[#24242F]"
              >
                {firebaseUser?.photoURL ? (
                  <img
                    src={firebaseUser.photoURL}
                    alt=""
                    className="h-5 w-5 rounded-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <UserIcon className="h-3.5 w-3.5 text-[#6D28D9] dark:text-[#A78BFA]" />
                )}
                <span className="max-w-[110px] truncate">
                  {userProfile?.displayName || firebaseUser?.displayName || t.nav.account}
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled={signingIn}
                onClick={() => void signInWithGoogle()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E4E4E8] bg-white px-3 text-xs font-medium text-[#18181B] hover:bg-[#F4F4F6] disabled:opacity-60 whitespace-nowrap shrink-0 dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
              >
                <LogIn className="h-3.5 w-3.5" />
                {signingIn ? t.nav.signingIn : t.nav.signIn}
              </button>
            )}
          </div>
        </header>

        {/* Mobile Top Bar (non-sticky to stay well within 15% mobile sticky cap) */}
        <header className="flex h-14 items-center justify-between gap-3 border-b border-[#E4E4E8] bg-white px-4 lg:hidden dark:border-[#272732] dark:bg-[#15151B]">
          <a
            href={getPathForSection('home')}
            onClick={(e) => {
              e.preventDefault();
              navigate('home');
            }}
            className="flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <BrandMark size={22} />
            <span className="font-display text-sm font-semibold tracking-tight text-[#18181B] dark:text-[#F4F4F5]">
              PIXORA STUDIO
            </span>
          </a>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleHindiEnglish}
              aria-label="Switch language between English and Hindi"
              className="inline-flex h-9 items-center rounded-lg border border-[#E4E4E8] px-2 text-xs font-medium text-[#52525B] dark:border-[#272732] dark:text-[#B4B4C0]"
            >
              {isHindi ? 'EN' : 'हिं'}
            </button>

            {isSignedIn ? (
              <button
                type="button"
                onClick={() => navigate('account')}
                aria-label="Open account"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E4E4E8] dark:border-[#272732]"
              >
                {firebaseUser?.photoURL ? (
                  <img
                    src={firebaseUser.photoURL}
                    alt=""
                    className="h-6 w-6 rounded-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <UserIcon className="h-4 w-4 text-[#6D28D9] dark:text-[#A78BFA]" />
                )}
              </button>
            ) : (
              <button
                type="button"
                disabled={signingIn}
                onClick={() => void signInWithGoogle()}
                className="inline-flex h-9 items-center gap-1 rounded-lg bg-[#6D28D9] px-3 text-xs font-medium text-white whitespace-nowrap"
              >
                {t.nav.signIn}
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open workspace menu"
              className="flex h-11 w-11 items-center justify-center rounded-lg text-[#52525B] transition-studio hover:bg-[#F4F4F6] dark:text-[#B4B4C0] dark:hover:bg-[#1C1C24]"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </header>

        {/* Viewport Content */}
        <main className="mx-auto w-full min-w-0 max-w-[1160px] flex-1 px-3.5 pt-5 pb-12 sm:px-6 lg:px-8 lg:pt-8">
          {authError && activeSection !== 'account' && (
            <div
              role="alert"
              className="mb-5 rounded-xl border border-amber-200 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/35 px-4 py-3 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-3"
            >
              <span className="leading-relaxed">{authError}</span>
              <div className="flex items-center gap-3 shrink-0">
                {!isSignedIn && !isEmbeddedPreview && (
                  <button
                    type="button"
                    disabled={signingIn}
                    onClick={() => void signInWithGoogleRedirect()}
                    className="font-semibold underline underline-offset-2 hover:text-amber-950 dark:hover:text-amber-100 disabled:opacity-60"
                  >
                    Try Redirect Sign-In
                  </button>
                )}
                <button
                  type="button"
                  onClick={clearAuthError}
                  className="font-medium underline underline-offset-2 opacity-80 hover:opacity-100"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}
          {children}
        </main>

        {/* Clean Public Website Footer */}
        <footer className="mt-auto border-t border-[#E4E4E8] bg-white pb-20 lg:pb-8 dark:border-[#272732] dark:bg-[#15151B]">
          <div className="mx-auto max-w-[1160px] px-4 py-8 sm:px-6 lg:px-8">
            <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
              <div className="col-span-2 sm:col-span-1 space-y-2">
                <div className="flex items-center gap-2">
                  <BrandMark size={20} />
                  <span className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                    PIXORA STUDIO
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-[#71717A] dark:text-[#8A8A98]">
                  {t.brandTagline}
                </p>
              </div>

              <div className="space-y-2">
                <h2 className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                  {t.footer.productHeading}
                </h2>
                <ul className="space-y-1.5 text-xs text-[#52525B] dark:text-[#B4B4C0]">
                  <li>
                    <a
                      href={getPathForSection('home')}
                      onClick={(e) => {
                        e.preventDefault();
                        navigate('home');
                      }}
                      className="hover:text-[#6D28D9] dark:hover:text-[#C4B5FD]"
                    >
                      {t.nav.home}
                    </a>
                  </li>
                  <li>
                    <a
                      href={getPathForSection('templates')}
                      onClick={(e) => {
                        e.preventDefault();
                        navigate('templates');
                      }}
                      className="hover:text-[#6D28D9] dark:hover:text-[#C4B5FD]"
                    >
                      {t.nav.templates}
                    </a>
                  </li>
                  <li>
                    <a
                      href={getPathForSection('features')}
                      onClick={(e) => {
                        e.preventDefault();
                        navigate('features');
                      }}
                      className="hover:text-[#6D28D9] dark:hover:text-[#C4B5FD]"
                    >
                      {t.nav.features}
                    </a>
                  </li>
                  <li>
                    <a
                      href={getPathForSection('plans')}
                      onClick={(e) => {
                        e.preventDefault();
                        navigate('plans');
                      }}
                      className="hover:text-[#6D28D9] dark:hover:text-[#C4B5FD]"
                    >
                      {t.nav.plans}
                    </a>
                  </li>
                </ul>
              </div>

              <div className="space-y-2">
                <h2 className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                  {t.footer.companyHeading}
                </h2>
                <ul className="space-y-1.5 text-xs text-[#52525B] dark:text-[#B4B4C0]">
                  <li>
                    <a
                      href={getPathForSection('about')}
                      onClick={(e) => {
                        e.preventDefault();
                        navigate('about');
                      }}
                      className="hover:text-[#6D28D9] dark:hover:text-[#C4B5FD]"
                    >
                      {t.nav.about}
                    </a>
                  </li>
                  <li>
                    <a
                      href={getPathForSection('contact')}
                      onClick={(e) => {
                        e.preventDefault();
                        navigate('contact');
                      }}
                      className="hover:text-[#6D28D9] dark:hover:text-[#C4B5FD]"
                    >
                      {t.nav.contact}
                    </a>
                  </li>
                  <li>
                    <a
                      href={getPathForSection('help')}
                      onClick={(e) => {
                        e.preventDefault();
                        navigate('help');
                      }}
                      className="hover:text-[#6D28D9] dark:hover:text-[#C4B5FD]"
                    >
                      {t.nav.help}
                    </a>
                  </li>
                </ul>
              </div>

              <div className="space-y-2">
                <h2 className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                  {t.footer.legalHeading}
                </h2>
                <ul className="space-y-1.5 text-xs text-[#52525B] dark:text-[#B4B4C0]">
                  <li>
                    <a
                      href={getPathForSection('privacy')}
                      onClick={(e) => {
                        e.preventDefault();
                        navigate('privacy');
                      }}
                      className="hover:text-[#6D28D9] dark:hover:text-[#C4B5FD]"
                    >
                      {t.nav.privacy} (Draft)
                    </a>
                  </li>
                  <li>
                    <a
                      href={getPathForSection('terms')}
                      onClick={(e) => {
                        e.preventDefault();
                        navigate('terms');
                      }}
                      className="hover:text-[#6D28D9] dark:hover:text-[#C4B5FD]"
                    >
                      {t.nav.terms} (Draft)
                    </a>
                  </li>
                </ul>
              </div>
            </div>

            <div className="mt-6 flex flex-col justify-between gap-2 border-t border-[#E4E4E8] pt-4 text-[11px] text-[#71717A] sm:flex-row sm:items-center dark:border-[#272732] dark:text-[#8A8A98]">
              <p>{t.footer.draftNotice}</p>
              <button
                type="button"
                onClick={toggleHindiEnglish}
                className="inline-flex w-fit items-center gap-1.5 font-medium text-[#52525B] hover:text-[#18181B] dark:text-[#B4B4C0] dark:hover:text-[#F4F4F5]"
              >
                <Globe className="h-3.5 w-3.5" />
                {t.footer.languageLabel}: {isHindi ? 'हिन्दी → English' : 'English → हिन्दी'}
              </button>
            </div>
          </div>
        </footer>
      </div>

      {/* Mobile Bottom Navigation Bar (56px fixed) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid h-14 grid-cols-5 border-t border-[#E4E4E8] bg-white/98 backdrop-blur-xs lg:hidden dark:border-[#272732] dark:bg-[#15151B]/98"
      >
        {PRIMARY_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-studio ${
                active
                  ? 'text-[#6D28D9] dark:text-[#C4B5FD]'
                  : 'text-[#71717A] hover:text-[#18181B] dark:text-[#8A8A98] dark:hover:text-[#F4F4F5]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="whitespace-nowrap">{item.mobileLabel}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-expanded={mobileMenuOpen}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-studio ${
            isSecondaryActive || mobileMenuOpen
              ? 'text-[#6D28D9] dark:text-[#C4B5FD]'
              : 'text-[#71717A] hover:text-[#18181B] dark:text-[#8A8A98] dark:hover:text-[#F4F4F5]'
          }`}
        >
          <Menu className="h-4 w-4" />
          <span className="whitespace-nowrap">{t.nav.more}</span>
        </button>
      </nav>

      {/* Accessible Mobile Secondary Sheet */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end bg-black/45 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Workspace sections"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-full max-h-[82vh] overflow-y-auto rounded-t-2xl border-t border-[#E4E4E8] bg-white p-5 pb-7 shadow-xl dark:border-[#272732] dark:bg-[#15151B]"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BrandMark size={20} />
                <span className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                  PIXORA STUDIO
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-[#71717A] hover:bg-[#F4F4F6] dark:text-[#8A8A98] dark:hover:bg-[#24242F]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-1">
              {allMobileNavItems.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleMobileNavigate(item.id)}
                    className={`flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-studio ${
                      active
                        ? 'bg-[#F5F3FF] text-[#5B21B6] dark:bg-[#7C3AED]/15 dark:text-[#C4B5FD]'
                        : 'text-[#18181B] hover:bg-[#F4F4F6] dark:text-[#F4F4F5] dark:hover:bg-[#1C1C24]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{t.nav[item.labelKey]}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 flex flex-wrap gap-3 border-t border-[#E4E4E8] pt-3 text-xs text-[#52525B] dark:border-[#272732] dark:text-[#B4B4C0]">
              <a
                href={getPathForSection('contact')}
                onClick={(e) => {
                  e.preventDefault();
                  handleMobileNavigate('contact');
                }}
                className="hover:text-[#6D28D9]"
              >
                {t.nav.contact}
              </a>
              <a
                href={getPathForSection('privacy')}
                onClick={(e) => {
                  e.preventDefault();
                  handleMobileNavigate('privacy');
                }}
                className="hover:text-[#6D28D9]"
              >
                {t.nav.privacy}
              </a>
              <a
                href={getPathForSection('terms')}
                onClick={(e) => {
                  e.preventDefault();
                  handleMobileNavigate('terms');
                }}
                className="hover:text-[#6D28D9]"
              >
                {t.nav.terms}
              </a>
            </div>

            <div className="mt-3 space-y-1 border-t border-[#E4E4E8] pt-3 dark:border-[#272732]">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  openOnboardingModal();
                }}
                className="flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium text-[#18181B] hover:bg-[#F4F4F6] dark:text-[#F4F4F5] dark:hover:bg-[#1C1C24]"
              >
                <Compass className="h-4 w-4 shrink-0 text-[#6D28D9] dark:text-[#A78BFA]" />
                <span>Quick Start Guide</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  openFeedbackModal({ pageContext: `/${activeSection}` });
                }}
                className="flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium text-[#18181B] hover:bg-[#F4F4F6] dark:text-[#F4F4F5] dark:hover:bg-[#1C1C24]"
              >
                <MessageSquarePlus className="h-4 w-4 shrink-0 text-[#6D28D9] dark:text-[#A78BFA]" />
                <span>Beta Feedback / Bug</span>
              </button>
              <button
                type="button"
                onClick={toggleQuickTheme}
                className="flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium text-[#52525B] hover:bg-[#F4F4F6] dark:text-[#B4B4C0] dark:hover:bg-[#1C1C24]"
              >
                {resolvedTheme === 'dark' ? (
                  <Sun className="h-4 w-4 shrink-0" />
                ) : (
                  <Moon className="h-4 w-4 shrink-0" />
                )}
                <span>{resolvedTheme === 'dark' ? t.nav.lightMode : t.nav.darkMode}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
