import { Sparkles, LayoutTemplate, PlusSquare, ArrowRight, X, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useWorkspace } from '../../context/WorkspaceContext';

export function OnboardingModal() {
  const { showOnboardingModal, dismissOnboardingModal, userProfile, quotaSummary } = useAuth();
  const { openCreateWithMode, navigate } = useWorkspace();

  if (!showOnboardingModal) return null;

  const firstName = (userProfile?.displayName || 'Creator').split(' ')[0];

  const handleStartAI = () => {
    dismissOnboardingModal();
    openCreateWithMode('ai');
  };

  const handleBrowseTemplates = () => {
    dismissOnboardingModal();
    navigate('templates');
  };

  const handleBlankCanvas = () => {
    dismissOnboardingModal();
    openCreateWithMode('blank');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/50 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to PIXORA STUDIO"
    >
      <div className="w-full max-w-xl rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-2xl overflow-hidden">
        <div className="px-6 py-5 border-b border-neutral-200 dark:border-neutral-800 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-violet-600 dark:text-violet-400">
              Welcome to PIXORA STUDIO
            </p>
            <h2 className="mt-1 text-xl font-semibold text-neutral-900 dark:text-neutral-100">
              Ready to create, {firstName}?
            </h2>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
              Your Free Plan includes the full canvas editor, starter templates, exact-dimension exports,
              and {quotaSummary.monthlyLimit} monthly AI actions.
            </p>
          </div>
          <button
            type="button"
            onClick={dismissOnboardingModal}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            aria-label="Dismiss welcome guide"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-3">
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">
            Choose your first step
          </p>

          <button
            type="button"
            onClick={handleStartAI}
            className="w-full text-left p-4 rounded-xl border border-violet-200 dark:border-violet-800/70 bg-violet-50/50 dark:bg-violet-950/30 hover:border-violet-400 dark:hover:border-violet-600 transition-colors flex items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3">
              <div className="h-9 w-9 rounded-lg bg-violet-600 text-white flex items-center justify-center shrink-0">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                  Generate an Editable Design with AI
                </p>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                  Describe a sale poster, YouTube thumbnail, or Hindi quote and refine every layer on canvas.
                </p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-violet-600 dark:text-violet-400 shrink-0" />
          </button>

          <button
            type="button"
            onClick={handleBrowseTemplates}
            className="w-full text-left p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700 bg-white dark:bg-neutral-900 transition-colors flex items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3">
              <div className="h-9 w-9 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 flex items-center justify-center shrink-0">
                <LayoutTemplate className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                  Customize a Starter Template
                </p>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                  Pick from Instagram, YouTube, Poster, Flyer, and Presentation layouts — zero AI credits needed.
                </p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-neutral-400 shrink-0" />
          </button>

          <button
            type="button"
            onClick={handleBlankCanvas}
            className="w-full text-left p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700 bg-white dark:bg-neutral-900 transition-colors flex items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3">
              <div className="h-9 w-9 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 flex items-center justify-center shrink-0">
                <PlusSquare className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                  Start on a Blank Canvas
                </p>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                  Choose any preset or custom pixel dimensions and build with text, shapes, images, and layers.
                </p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-neutral-400 shrink-0" />
          </button>

          <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-500 dark:text-neutral-400">
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              Autosave & crash recovery enabled
            </span>
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              Hindi & English typography ready
            </span>
          </div>
        </div>

        <div className="px-6 py-3.5 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-end bg-neutral-50/70 dark:bg-neutral-950/40">
          <button
            type="button"
            onClick={dismissOnboardingModal}
            className="text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100"
          >
            Skip for now
          </button>
        </div>
      </div>
    </div>
  );
}
