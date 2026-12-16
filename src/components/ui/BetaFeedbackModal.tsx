import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bug,
  CheckCircle2,
  Lightbulb,
  LogIn,
  MessageSquarePlus,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { FeedbackCategory } from '../../types/saas';

const CATEGORY_OPTIONS: Array<{
  value: FeedbackCategory;
  label: string;
  hint: string;
}> = [
  { value: 'suggestion', label: 'General Feedback', hint: 'Share overall impressions or workflow tips' },
  { value: 'bug', label: 'Report a Bug', hint: 'Layout glitch, export issue, or broken button' },
  { value: 'ai_failure', label: 'Failed AI Generation', hint: 'AI Writer, Layout, or Design Checker error' },
  { value: 'feature_request', label: 'Request a Feature', hint: 'New template, tool, or editor request' },
  { value: 'rating', label: 'Rate Experience', hint: 'Score your beta experience' },
];

export function BetaFeedbackModal() {
  const {
    authReady,
    firebaseConfigured,
    isSignedIn,
    signingIn,
    signInWithGoogle,
    submitUserFeedback,
  } = useAuth();
  const {
    activeSection,
    feedbackModalOpen,
    feedbackModalPreset,
    closeFeedbackModal,
    pushToast,
  } = useWorkspace();

  const [category, setCategory] = useState<FeedbackCategory>('suggestion');
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedSuccess, setSubmittedSuccess] = useState(false);

  useEffect(() => {
    if (!feedbackModalOpen) return;
    setCategory(feedbackModalPreset?.category ?? 'suggestion');
    setTitle(feedbackModalPreset?.title ?? '');
    setMessage(feedbackModalPreset?.message ?? '');
    setRating(feedbackModalPreset?.category === 'ai_failure' || feedbackModalPreset?.category === 'bug' ? 3 : 5);
    setSubmitError(null);
    setSubmittedSuccess(false);
  }, [feedbackModalOpen, feedbackModalPreset]);

  useEffect(() => {
    if (!feedbackModalOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeFeedbackModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [feedbackModalOpen, closeFeedbackModal]);

  if (!feedbackModalOpen) return null;

  const pageContext = feedbackModalPreset?.pageContext || `/${activeSection}`;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const cleanTitle = title.trim();
    const cleanMessage = message.trim();
    if (!cleanTitle || !cleanMessage) {
      setSubmitError('Please enter both a short summary and details before submitting.');
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    try {
      await submitUserFeedback({
        category,
        rating,
        title: cleanTitle.slice(0, 140),
        message: cleanMessage.slice(0, 2000),
        pageContext: pageContext.slice(0, 60),
      });
      setSubmittedSuccess(true);
      setTitle('');
      setMessage('');
      pushToast({
        title: 'Beta feedback recorded',
        description: 'Saved to your account feedback queue. Thank you!',
        tone: 'success',
      });
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      if (raw.includes('permission-denied') || raw.includes('PERMISSION_DENIED')) {
        setSubmitError(
          'Firestore denied saving this feedback category. Confirm your account is verified and updated firestore.rules are deployed on pixora-studio-5b8dd.'
        );
      } else {
        setSubmitError('Unable to save feedback right now. Please check your sign-in status and retry.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="PIXORA STUDIO Beta Feedback"
      onClick={closeFeedbackModal}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[#E4E4E8] bg-white shadow-2xl dark:border-[#272732] dark:bg-[#15151B]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#E4E4E8] px-6 py-4 dark:border-[#272732]">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6D28D9] dark:text-[#A78BFA]">
              Controlled Beta Feedback
            </p>
            <h2 className="mt-0.5 font-display text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              Share Feedback, Bugs, or AI Issues
            </h2>
            <p className="mt-0.5 text-xs text-[#71717A] dark:text-[#8A8A98]">
              Context: <span className="font-mono">{pageContext}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={closeFeedbackModal}
            aria-label="Close feedback dialog"
            className="rounded-lg p-1.5 text-[#71717A] hover:bg-[#F4F4F6] hover:text-[#18181B] dark:text-[#8A8A98] dark:hover:bg-[#1C1C24] dark:hover:text-[#F4F4F5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6">
          {!authReady ? (
            <p className="py-8 text-center text-xs text-[#71717A]">Checking session status...</p>
          ) : !isSignedIn ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#E4E4E8] bg-[#FAFAFB] p-4 text-xs leading-relaxed text-[#52525B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#B4B4C0]">
                Sign in with Google to submit bug reports, failed AI generation logs, feature requests, or ratings. Feedback is linked securely to your UID so we can follow up without spam.
              </div>
              <button
                type="button"
                disabled={signingIn || !firebaseConfigured}
                onClick={() => void signInWithGoogle()}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#6D28D9] px-4 text-xs font-medium text-white hover:bg-[#5B21B6] disabled:opacity-60 dark:bg-[#7C3AED]"
              >
                <LogIn className="h-4 w-4" />
                {signingIn ? 'Opening Google Sign-In...' : 'Continue with Google to Submit Feedback'}
              </button>
            </div>
          ) : submittedSuccess ? (
            <div className="space-y-4 text-center py-4">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-display text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                  Thank you for helping improve PIXORA STUDIO
                </h3>
                <p className="mt-1 text-xs text-[#52525B] dark:text-[#B4B4C0]">
                  Your beta report has been saved to Firestore under your account.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSubmittedSuccess(false)}
                  className="rounded-lg border border-[#E4E4E8] px-3.5 py-2 text-xs font-medium text-[#18181B] hover:bg-[#F4F4F6] dark:border-[#272732] dark:text-[#F4F4F5] dark:hover:bg-[#1C1C24]"
                >
                  Submit Another Note
                </button>
                <button
                  type="button"
                  onClick={closeFeedbackModal}
                  className="rounded-lg bg-[#6D28D9] px-4 py-2 text-xs font-medium text-white hover:bg-[#5B21B6]"
                >
                  Back to Workspace
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
                  What are you sharing?
                </label>
                <div className="mt-1.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {CATEGORY_OPTIONS.map((opt) => {
                    const active = category === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setCategory(opt.value)}
                        className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-left transition-studio ${
                          active
                            ? 'border-[#6D28D9] bg-[#F5F3FF] text-[#5B21B6] dark:border-[#8B5CF6] dark:bg-[#7C3AED]/15 dark:text-[#DDD6FE]'
                            : 'border-[#E4E4E8] bg-white text-[#52525B] hover:border-[#D4D4DC] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#B4B4C0]'
                        }`}
                      >
                        <span className="mt-0.5 shrink-0">
                          {opt.value === 'bug' ? (
                            <Bug className="h-3.5 w-3.5" />
                          ) : opt.value === 'ai_failure' ? (
                            <AlertTriangle className="h-3.5 w-3.5" />
                          ) : opt.value === 'feature_request' ? (
                            <Lightbulb className="h-3.5 w-3.5" />
                          ) : opt.value === 'rating' ? (
                            <Star className="h-3.5 w-3.5" />
                          ) : (
                            <MessageSquarePlus className="h-3.5 w-3.5" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold">{opt.label}</p>
                          <p className="text-[10px] opacity-80">{opt.hint}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] px-3.5 py-2.5 dark:border-[#272732] dark:bg-[#1C1C24]">
                <span className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
                  Beta Experience Rating
                </span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      aria-label={`Rate ${star} out of 5 stars`}
                      className="p-1 text-amber-500 transition-transform hover:scale-110"
                    >
                      <Star className="h-4 w-4" fill={star <= rating ? 'currentColor' : 'none'} />
                    </button>
                  ))}
                </div>
              </div>

              <label className="block">
                <span className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
                  Summary
                </span>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    category === 'ai_failure'
                      ? 'e.g. AI Content Writer failed with UPSTREAM_ERROR on Hindi prompt'
                      : category === 'bug'
                        ? 'e.g. Crop modal button clipped on 360px Android screen'
                        : 'Short summary of your feedback or idea'
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E8] bg-white px-3 text-xs text-[#18181B] focus:border-[#6D28D9] focus:outline-none dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
                  Details
                </span>
                <textarea
                  required
                  rows={4}
                  maxLength={2000}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Share what happened, what you expected, device/browser used, or the prompt you tried..."
                  className="mt-1 w-full rounded-lg border border-[#E4E4E8] bg-white p-3 text-xs text-[#18181B] focus:border-[#6D28D9] focus:outline-none dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
                />
              </label>

              {submitError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900 dark:border-red-900/50 dark:bg-red-950/35 dark:text-red-200"
                >
                  {submitError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={closeFeedbackModal}
                  className="rounded-lg border border-[#E4E4E8] px-3.5 py-2 text-xs font-medium text-[#52525B] hover:bg-[#F4F4F6] dark:border-[#272732] dark:text-[#B4B4C0] dark:hover:bg-[#1C1C24]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#6D28D9] px-4 py-2 text-xs font-medium text-white hover:bg-[#5B21B6] disabled:opacity-60 dark:bg-[#7C3AED]"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {submitting ? 'Submitting...' : 'Submit Beta Feedback'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
