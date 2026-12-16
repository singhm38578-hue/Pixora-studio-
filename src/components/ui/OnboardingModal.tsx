import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Download,
  LayoutTemplate,
  MessageSquarePlus,
  PenTool,
  PlusSquare,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useWorkspace } from '../../context/WorkspaceContext';

export function OnboardingModal() {
  const { showOnboardingModal, dismissOnboardingModal, userProfile, quotaSummary, isSignedIn } =
    useAuth();
  const { openCreateWithMode, openFeedbackModal, navigate } = useWorkspace();

  if (!showOnboardingModal) return null;

  const firstName = (userProfile?.displayName || 'Creator').split(' ')[0];

  const betaSteps = [
    {
      step: '1',
      title: 'Create your first design',
      detail: 'Start from 24 editable visual templates or open a blank custom canvas.',
      actionLabel: 'Browse Templates',
      icon: LayoutTemplate,
      onClick: () => {
        dismissOnboardingModal();
        navigate('templates');
      },
    },
    {
      step: '2',
      title: 'Upload your shop or product photo',
      detail: 'Use phone camera or gallery inside Create/Editor, or remove backgrounds 100% locally.',
      actionLabel: 'Remove Background',
      icon: Camera,
      onClick: () => {
        dismissOnboardingModal();
        navigate('bg-remover');
      },
    },
    {
      step: '3',
      title: 'Save & export exact PNG / JPG files',
      detail: 'Designs autosave to your workspace with crash recovery and 1x / 2x export without forced watermarks.',
      actionLabel: 'My Projects',
      icon: Download,
      onClick: () => {
        dismissOnboardingModal();
        navigate('projects');
      },
    },
    {
      step: '4',
      title: 'Write copy with AI Content Writer',
      detail: `Generate headlines, captions & hashtags in English or हिन्दी (${quotaSummary.monthlyLimit} monthly AI actions on Free Plan).`,
      actionLabel: 'Open AI Writer',
      icon: PenTool,
      onClick: () => {
        dismissOnboardingModal();
        navigate('writer');
      },
    },
    {
      step: '5',
      title: 'Report bugs, failed AI runs, or ideas',
      detail: 'Help shape PIXORA STUDIO during this controlled beta — feedback saves directly to our team queue.',
      actionLabel: 'Open Feedback',
      icon: MessageSquarePlus,
      onClick: () => {
        dismissOnboardingModal();
        openFeedbackModal({ pageContext: 'beta-onboarding' });
      },
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/55 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to PIXORA STUDIO Controlled Beta"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#E4E4E8] dark:border-[#272732] bg-white dark:bg-[#15151B] shadow-2xl">
        <div className="px-6 py-5 border-b border-[#E4E4E8] dark:border-[#272732] flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#6D28D9] dark:text-[#A78BFA]">
              PIXORA STUDIO · Controlled Beta Guide
            </p>
            <h2 className="mt-1 font-display text-xl font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              {isSignedIn ? `Welcome to the Beta, ${firstName}!` : 'Welcome to PIXORA STUDIO Beta'}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
              You have full access to the layered canvas editor, 24 starter templates, shop photo upload, local Background Remover, Brand Workspace, Social Planner, and {quotaSummary.monthlyLimit} free server-enforced AI actions per month. Paid billing and paid AI image/video APIs are disabled.
            </p>
          </div>
          <button
            type="button"
            onClick={dismissOnboardingModal}
            className="p-1.5 rounded-lg text-[#71717A] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#F4F4F6] dark:hover:bg-[#1C1C24]"
            aria-label="Dismiss beta welcome guide"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                dismissOnboardingModal();
                openCreateWithMode('ai');
              }}
              className="flex items-center justify-between gap-3 rounded-xl border border-[#6D28D9]/35 bg-[#F5F3FF]/70 px-4 py-3 text-left transition-studio hover:border-[#6D28D9] dark:border-[#8B5CF6]/40 dark:bg-[#7C3AED]/15"
            >
              <div className="flex items-center gap-2.5">
                <Sparkles className="h-4 w-4 text-[#6D28D9] dark:text-[#A78BFA] shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                    AI Layout Generator
                  </p>
                  <p className="text-[11px] text-[#52525B] dark:text-[#B4B4C0]">
                    Prompt → editable layers
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-[#6D28D9] dark:text-[#A78BFA] shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => {
                dismissOnboardingModal();
                openCreateWithMode('blank');
              }}
              className="flex items-center justify-between gap-3 rounded-xl border border-[#E4E4E8] bg-[#FAFAFB] px-4 py-3 text-left transition-studio hover:border-[#6D28D9]/50 dark:border-[#272732] dark:bg-[#1C1C24]"
            >
              <div className="flex items-center gap-2.5">
                <PlusSquare className="h-4 w-4 text-[#52525B] dark:text-[#B4B4C0] shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                    Blank Canvas
                  </p>
                  <p className="text-[11px] text-[#52525B] dark:text-[#B4B4C0]">
                    Exact custom pixel sizes
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-[#71717A] shrink-0" />
            </button>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A] dark:text-[#8A8A98]">
              5-Step Beta Quick-Start Checklist
            </p>
            <div className="divide-y divide-[#E4E4E8] rounded-xl border border-[#E4E4E8] dark:divide-[#272732] dark:border-[#272732]">
              {betaSteps.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.step}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#F4F4F6] font-mono-tabular text-[11px] font-semibold text-[#18181B] dark:bg-[#1C1C24] dark:text-[#F4F4F5]">
                        {item.step}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] flex items-center gap-1.5">
                          <Icon className="h-3.5 w-3.5 text-[#6D28D9] dark:text-[#A78BFA] shrink-0" />
                          <span>{item.title}</span>
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#52525B] dark:text-[#B4B4C0]">
                          {item.detail}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={item.onClick}
                      className="shrink-0 self-start sm:self-center rounded-lg border border-[#E4E4E8] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#18181B] hover:border-[#6D28D9]/50 dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
                    >
                      {item.actionLabel}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#71717A] dark:text-[#8A8A98]">
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              Autosave &amp; crash recovery active
            </span>
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              English &amp; हिन्दी (Devanagari) ready
            </span>
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              Reopen anytime from sidebar &ldquo;Quick Start Guide&rdquo;
            </span>
          </div>
        </div>

        <div className="px-6 py-3.5 border-t border-[#E4E4E8] dark:border-[#272732] flex items-center justify-between bg-[#FAFAFB] dark:bg-[#111116]">
          <button
            type="button"
            onClick={dismissOnboardingModal}
            className="text-xs font-medium text-[#71717A] hover:text-[#18181B] dark:hover:text-[#F4F4F5]"
          >
            Skip for now
          </button>
          <button
            type="button"
            onClick={dismissOnboardingModal}
            className="rounded-lg bg-[#6D28D9] px-4 py-2 text-xs font-medium text-white hover:bg-[#5B21B6] dark:bg-[#7C3AED]"
          >
            Start Creating
          </button>
        </div>
      </div>
    </div>
  );
}
