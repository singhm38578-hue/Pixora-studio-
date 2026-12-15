import { useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Loader2,
  Maximize2,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Undo2,
  Wand2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { FORMAT_PRESETS_WITHOUT_CUSTOM, getPresetById } from '../../data/presets';
import { AIClientError } from '../../lib/aiClient';
import type { AIEditPlan, AIQualityReport, QualityCategory } from '../../types/ai';
import type { DesignFormatId } from '../../types/workspace';

type AISubTab = 'talk' | 'quality' | 'resize';

interface TalkHistoryEntry {
  id: string;
  command: string;
  summary: string;
  appliedAt: string;
}

interface EditorAIToolsPanelProps {
  currentFormatId: DesignFormatId;
  currentFormatLabel: string;
  currentWidth: number;
  currentHeight: number;
  canvasRevision: number;
  canUndo: boolean;
  onUndo: () => void;
  onRunTalkCommand: (command: string) => Promise<{ summary: string; updatedCount: number }>;
  onRunQualityCheck: () => Promise<AIQualityReport>;
  onApplyQualityFix: (plan: AIEditPlan) => Promise<{ summary: string }>;
  onRunSmartResize: (params: {
    targetFormatId: DesignFormatId;
    targetFormatLabel: string;
    targetWidth: number;
    targetHeight: number;
    mode: 'new-project' | 'replace-current';
  }) => Promise<{ summary: string; layoutStrategy: string }>;
}

const TALK_SUGGESTIONS = [
  'Make the headline bigger',
  'Change the background to dark blue',
  'Improve the text contrast',
  'Translate all text into Hindi',
  'Move the logo to the top-right',
  'Make the layout cleaner',
  'Make this design look more premium',
];

const QUALITY_CATEGORY_LABELS: Record<QualityCategory, string> = {
  readability: 'Readability',
  contrast: 'Contrast',
  alignment: 'Alignment',
  spacing: 'Spacing',
  hierarchy: 'Hierarchy',
  typography: 'Typography',
  overlap: 'No Overlap',
  balance: 'Balance',
};

export function EditorAIToolsPanel({
  currentFormatId,
  currentFormatLabel,
  currentWidth,
  currentHeight,
  canvasRevision,
  canUndo,
  onUndo,
  onRunTalkCommand,
  onRunQualityCheck,
  onApplyQualityFix,
  onRunSmartResize,
}: EditorAIToolsPanelProps) {
  const { authReady, firebaseConfigured, isSignedIn, quotaSummary, signInWithGoogle, signingIn } = useAuth();
  const [subTab, setSubTab] = useState<AISubTab>('talk');

  // Talk to Your Design state
  const [command, setCommand] = useState('');
  const [isApplyingTalk, setIsApplyingTalk] = useState(false);
  const [talkError, setTalkError] = useState<{ message: string; retryable: boolean } | null>(null);
  const [talkHistory, setTalkHistory] = useState<TalkHistoryEntry[]>([]);
  const [lastCommandAttempt, setLastCommandAttempt] = useState('');

  // Quality Checker state
  const [isCheckingQuality, setIsCheckingQuality] = useState(false);
  const [qualityError, setQualityError] = useState<{ message: string; retryable: boolean } | null>(
    null
  );
  const [qualityReport, setQualityReport] = useState<AIQualityReport | null>(null);
  const [checkedAtRevision, setCheckedAtRevision] = useState<number>(-1);
  const [appliedIssueIds, setAppliedIssueIds] = useState<Record<string, boolean>>({});
  const [applyingIssueId, setApplyingIssueId] = useState<string | null>(null);

  // Smart Resize state
  const defaultTargetId: DesignFormatId =
    currentFormatId === 'instagram-post' ? 'instagram-story' : 'instagram-post';
  const [targetFormatId, setTargetFormatId] = useState<DesignFormatId>(defaultTargetId);
  const [customW, setCustomW] = useState('1080');
  const [customH, setCustomH] = useState('1350');
  const [resizeMode, setResizeMode] = useState<'new-project' | 'replace-current'>('new-project');
  const [isResizing, setIsResizing] = useState(false);
  const [resizeError, setResizeError] = useState<{ message: string; retryable: boolean } | null>(
    null
  );
  const [resizeResultNote, setResizeResultNote] = useState<string | null>(null);

  const extractErr = (err: unknown, fallback: string) => {
    if (err instanceof AIClientError) {
      return { message: err.message, retryable: err.retryable };
    }
    return {
      message: err instanceof Error ? err.message : fallback,
      retryable: true,
    };
  };

  const executeTalk = async (cmdText: string) => {
    const clean = cmdText.trim();
    if (!clean) return;
    setIsApplyingTalk(true);
    setTalkError(null);
    setLastCommandAttempt(clean);

    try {
      const result = await onRunTalkCommand(clean);
      setTalkHistory((prev) => [
        {
          id: `${Date.now()}`,
          command: clean,
          summary: result.summary,
          appliedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
        ...prev.slice(0, 7),
      ]);
      setCommand('');
    } catch (err) {
      setTalkError(extractErr(err, 'Could not apply AI edit command. Please retry.'));
    } finally {
      setIsApplyingTalk(false);
    }
  };

  const executeQualityCheck = async () => {
    setIsCheckingQuality(true);
    setQualityError(null);
    try {
      const report = await onRunQualityCheck();
      setQualityReport(report);
      setCheckedAtRevision(canvasRevision);
      setAppliedIssueIds({});
    } catch (err) {
      setQualityError(extractErr(err, 'Quality check could not complete. Please retry.'));
    } finally {
      setIsCheckingQuality(false);
    }
  };

  const handleApplyFix = async (issueId: string, fix: AIEditPlan) => {
    setApplyingIssueId(issueId);
    try {
      await onApplyQualityFix(fix);
      setAppliedIssueIds((prev) => ({ ...prev, [issueId]: true }));
    } catch (err) {
      setQualityError(extractErr(err, 'Could not apply this suggestion to the canvas.'));
    } finally {
      setApplyingIssueId(null);
    }
  };

  const executeSmartResize = async () => {
    let width = 1080;
    let height = 1080;
    let label = 'Custom Size';

    if (targetFormatId === 'custom') {
      const w = Number.parseInt(customW, 10);
      const h = Number.parseInt(customH, 10);
      if (!Number.isFinite(w) || !Number.isFinite(h) || w < 100 || h < 100 || w > 8000 || h > 8000) {
        setResizeError({
          message: 'Custom dimensions must be between 100 px and 8000 px.',
          retryable: false,
        });
        return;
      }
      width = w;
      height = h;
    } else {
      const preset = getPresetById(targetFormatId);
      width = preset.width;
      height = preset.height;
      label = preset.name;
    }

    if (width === currentWidth && height === currentHeight) {
      setResizeError({
        message: 'Target dimensions match the current canvas size. Pick a different format.',
        retryable: false,
      });
      return;
    }

    setIsResizing(true);
    setResizeError(null);
    setResizeResultNote(null);

    try {
      const res = await onRunSmartResize({
        targetFormatId,
        targetFormatLabel: label,
        targetWidth: width,
        targetHeight: height,
        mode: resizeMode,
      });
      setResizeResultNote(`${res.layoutStrategy}: ${res.summary}`);
    } catch (err) {
      setResizeError(extractErr(err, 'Smart Resize failed. Please retry.'));
    } finally {
      setIsResizing(false);
    }
  };

  const isQualityStale = qualityReport !== null && checkedAtRevision !== canvasRevision;

  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 text-[#6D28D9] dark:text-[#A78BFA]" />
          <h2 className="font-display text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
            AI Design Studio
          </h2>
        </div>
        <p className="mt-0.5 text-[11px] text-[#71717A] dark:text-[#8A8A98]">
          Direct canvas edits, quality checks, and format reflow.
        </p>
      </div>

      {/* Live Quota / Sign-In Notice */}
      <div className="rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] px-2.5 py-2 text-[11px] dark:border-[#272732] dark:bg-[#1C1C24]">
        {!authReady ? (
          <div className="flex items-center gap-1.5 text-[#52525B] dark:text-[#B4B4C0]">
            <Loader2 className="h-3 w-3 animate-spin" />
            <span>Checking sign-in...</span>
          </div>
        ) : !firebaseConfigured ? (
          <p className="text-[#52525B] dark:text-[#B4B4C0]">
            Add <span className="font-mono">VITE_FIREBASE_*</span> env vars to enable AI tools.
          </p>
        ) : isSignedIn ? (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#52525B] dark:text-[#B4B4C0]">
              {quotaSummary.plan === 'pro'
                ? 'Pro'
                : quotaSummary.plan === 'premium'
                  ? 'Premium'
                  : 'Free'}{' '}
              AI Quota
            </span>
            <span className="font-mono-tabular font-semibold text-[#6D28D9] dark:text-[#A78BFA]">
              {quotaSummary.remaining} / {quotaSummary.monthlyLimit} left
            </span>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#52525B] dark:text-[#B4B4C0]">Sign in for 10 free AI/mo</span>
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void signInWithGoogle()}
              className="rounded bg-[#6D28D9] px-2 py-1 text-[10px] font-medium text-white hover:bg-[#5B21B6]"
            >
              Sign In
            </button>
          </div>
        )}
      </div>

      {/* Sub-navigation: Talk | Quality | Resize */}
      <div
        role="tablist"
        aria-label="AI editor tools"
        className="grid grid-cols-3 gap-1 rounded-lg border border-[#E4E4E8] bg-[#F4F4F6] p-1 dark:border-[#272732] dark:bg-[#1C1C24]"
      >
        {(
          [
            { id: 'talk', label: 'Talk', icon: MessageSquare },
            { id: 'quality', label: 'Quality', icon: ShieldCheck },
            { id: 'resize', label: 'Resize', icon: Maximize2 },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubTab(tab.id)}
              className={`flex h-8 items-center justify-center gap-1 rounded-md text-[11px] font-medium transition-studio ${
                active
                  ? 'bg-white text-[#6D28D9] shadow-xs dark:bg-[#15151B] dark:text-[#C4B5FD]'
                  : 'text-[#52525B] hover:text-[#18181B] dark:text-[#B4B4C0] dark:hover:text-[#F4F4F5]'
              }`}
            >
              <Icon className="h-3 w-3 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. TALK TO YOUR DESIGN */}
      {subTab === 'talk' && (
        <div className="space-y-3.5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void executeTalk(command);
            }}
            className="space-y-2"
          >
            <label className="block">
              <span className="text-[11px] font-medium text-[#52525B] dark:text-[#B4B4C0]">
                Command your canvas
              </span>
              <textarea
                rows={3}
                maxLength={800}
                value={command}
                disabled={isApplyingTalk}
                onChange={(e) => {
                  setCommand(e.target.value);
                  if (talkError) setTalkError(null);
                }}
                placeholder='e.g. "Make the headline bigger", "Translate all text into Hindi", "Change background to dark blue"'
                className="mt-1 w-full resize-none rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] px-2.5 py-2 text-xs leading-relaxed text-[#18181B] placeholder:text-[#71717A] focus:border-[#6D28D9] focus:bg-white focus:outline-none dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5] dark:placeholder:text-[#8A8A98]"
              />
            </label>

            <button
              type="submit"
              disabled={isApplyingTalk || command.trim().length < 2}
              className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[#6D28D9] px-3 text-xs font-medium text-white transition-studio hover:bg-[#5B21B6] disabled:opacity-50 dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
            >
              {isApplyingTalk ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Applying to Canvas...
                </>
              ) : (
                <>
                  <Send className="h-3.5 w-3.5" />
                  Apply Edit
                </>
              )}
            </button>
          </form>

          {talkError && (
            <div
              role="alert"
              className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-[11px] text-[#991B1B] dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200"
            >
              <div className="flex items-start gap-1.5">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <p className="leading-relaxed">{talkError.message}</p>
              </div>
              {talkError.retryable && lastCommandAttempt && (
                <button
                  type="button"
                  onClick={() => void executeTalk(lastCommandAttempt)}
                  className="inline-flex h-7 items-center gap-1 rounded border border-red-300 bg-white px-2 text-[11px] font-medium text-[#991B1B] dark:border-red-800 dark:bg-[#1C1C24] dark:text-red-200"
                >
                  <RefreshCw className="h-3 w-3" />
                  Retry
                </button>
              )}
            </div>
          )}

          {/* Quick Command Presets */}
          <div>
            <p className="text-[11px] font-medium text-[#71717A] dark:text-[#8A8A98]">
              Quick commands
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {TALK_SUGGESTIONS.map((item) => (
                <button
                  key={item}
                  type="button"
                  disabled={isApplyingTalk}
                  onClick={() => setCommand(item)}
                  className="rounded-md border border-[#E4E4E8] bg-white px-2 py-1 text-left text-[11px] text-[#52525B] transition-studio hover:border-[#6D28D9]/50 hover:text-[#18181B] disabled:opacity-50 dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#B4B4C0] dark:hover:text-[#F4F4F5]"
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          {/* Applied Command Log */}
          {talkHistory.length > 0 && (
            <div className="space-y-2 border-t border-[#E4E4E8] pt-3 dark:border-[#272732]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-[#52525B] dark:text-[#B4B4C0]">
                  Applied edits
                </span>
                {canUndo && (
                  <button
                    type="button"
                    onClick={onUndo}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6D28D9] hover:underline dark:text-[#A78BFA]"
                  >
                    <Undo2 className="h-3 w-3" />
                    Undo last
                  </button>
                )}
              </div>
              <div className="space-y-2">
                {talkHistory.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] p-2.5 text-[11px] dark:border-[#272732] dark:bg-[#1C1C24]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#18181B] dark:text-[#F4F4F5]">
                        &ldquo;{entry.command}&rdquo;
                      </span>
                      <span className="shrink-0 font-mono-tabular text-[10px] text-[#71717A] dark:text-[#8A8A98]">
                        {entry.appliedAt}
                      </span>
                    </div>
                    <p className="mt-1 leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
                      {entry.summary}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. AI DESIGN QUALITY CHECKER */}
      {subTab === 'quality' && (
        <div className="space-y-3.5">
          <div className="rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] p-3 text-[11px] leading-relaxed text-[#52525B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#B4B4C0]">
            Inspects contrast ratios, alignment, spacing, hierarchy, typography, overlap, and canvas balance.
          </div>

          <button
            type="button"
            disabled={isCheckingQuality}
            onClick={() => void executeQualityCheck()}
            className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[#6D28D9] px-3 text-xs font-medium text-white transition-studio hover:bg-[#5B21B6] disabled:opacity-50 dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
          >
            {isCheckingQuality ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Analyzing Canvas...
              </>
            ) : (
              <>
                <ShieldCheck className="h-3.5 w-3.5" />
                {qualityReport ? 'Re-run Quality Check' : 'Analyze Design'}
              </>
            )}
          </button>

          {qualityError && (
            <div
              role="alert"
              className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-[11px] text-[#991B1B] dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200"
            >
              <p className="leading-relaxed">{qualityError.message}</p>
              {qualityError.retryable && (
                <button
                  type="button"
                  onClick={() => void executeQualityCheck()}
                  className="inline-flex h-7 items-center gap-1 rounded border border-red-300 bg-white px-2 text-[11px] font-medium text-[#991B1B] dark:border-red-800 dark:bg-[#1C1C24] dark:text-red-200"
                >
                  <RefreshCw className="h-3 w-3" />
                  Retry
                </button>
              )}
            </div>
          )}

          {!qualityReport && !isCheckingQuality && !qualityError && (
            <p className="text-[11px] text-[#71717A] dark:text-[#8A8A98]">
              Not checked yet. Run analysis to inspect the current layers before exporting.
            </p>
          )}

          {qualityReport && (
            <div className="space-y-3.5">
              {isQualityStale && (
                <p className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
                  Canvas changed since this check. Re-run to verify latest edits.
                </p>
              )}

              {/* Overall Score */}
              <div className="rounded-lg border border-[#E4E4E8] bg-white p-3 dark:border-[#272732] dark:bg-[#1C1C24]">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-medium text-[#18181B] dark:text-[#F4F4F5]">
                    Quality Score
                  </span>
                  <span className="font-mono-tabular text-base font-semibold text-[#6D28D9] dark:text-[#C4B5FD]">
                    {qualityReport.overallScore} / 100
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
                  {qualityReport.summary}
                </p>

                {/* 8 Category Subscores */}
                <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-[#E4E4E8] pt-2.5 text-[10px] dark:border-[#272732]">
                  {(Object.keys(QUALITY_CATEGORY_LABELS) as QualityCategory[]).map((cat) => (
                    <div key={cat} className="flex items-center justify-between">
                      <dt className="text-[#71717A] dark:text-[#8A8A98]">
                        {QUALITY_CATEGORY_LABELS[cat]}
                      </dt>
                      <dd className="font-mono-tabular font-medium text-[#18181B] dark:text-[#F4F4F5]">
                        {qualityReport.categoryScores[cat]}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>

              {/* Actionable Issues */}
              <div className="space-y-2">
                <p className="text-[11px] font-medium text-[#52525B] dark:text-[#B4B4C0]">
                  Suggestions ({qualityReport.issues.length})
                </p>
                {qualityReport.issues.length === 0 ? (
                  <div className="flex items-center gap-2 rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] p-3 text-xs text-[#52525B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#B4B4C0]">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    No major layout issues flagged in this pass.
                  </div>
                ) : (
                  qualityReport.issues.map((issue) => {
                    const hasFix =
                      Boolean(issue.fix) &&
                      (Boolean(issue.fix?.backgroundUpdate) ||
                        (issue.fix?.elementUpdates?.length ?? 0) > 0 ||
                        (issue.fix?.addElements?.length ?? 0) > 0);
                    const applied = Boolean(appliedIssueIds[issue.id]);
                    const applying = applyingIssueId === issue.id;

                    return (
                      <div
                        key={issue.id}
                        className="space-y-1.5 rounded-lg border border-[#E4E4E8] bg-white p-2.5 text-[11px] dark:border-[#272732] dark:bg-[#1C1C24]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-medium text-[#18181B] dark:text-[#F4F4F5]">
                            {issue.title}
                          </span>
                          <span
                            className={`shrink-0 font-mono-tabular text-[10px] uppercase ${
                              issue.severity === 'high'
                                ? 'text-[#DC2626] dark:text-red-400'
                                : issue.severity === 'medium'
                                  ? 'text-amber-700 dark:text-amber-300'
                                  : 'text-[#71717A] dark:text-[#8A8A98]'
                            }`}
                          >
                            {issue.severity}
                          </span>
                        </div>
                        <p className="leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
                          {issue.explanation}
                        </p>
                        <p className="leading-relaxed text-[#18181B] dark:text-[#E4E4E7]">
                          {issue.suggestion}
                        </p>
                        {hasFix && issue.fix && (
                          <div className="pt-1">
                            <button
                              type="button"
                              disabled={applied || applying}
                              onClick={() => void handleApplyFix(issue.id, issue.fix!)}
                              className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[11px] font-medium transition-studio ${
                                applied
                                  ? 'border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300'
                                  : 'border border-[#6D28D9]/40 bg-[#F5F3FF] text-[#5B21B6] hover:bg-[#EDE9FE] dark:border-[#8B5CF6]/40 dark:bg-[#7C3AED]/15 dark:text-[#C4B5FD]'
                              }`}
                            >
                              {applied ? (
                                <>
                                  <Check className="h-3 w-3" />
                                  Applied to Canvas
                                </>
                              ) : applying ? (
                                <>
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                  Applying...
                                </>
                              ) : (
                                <>
                                  <Wand2 className="h-3 w-3" />
                                  Apply Fix
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. SMART RESIZE */}
      {subTab === 'resize' && (
        <div className="space-y-3.5">
          <div className="rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] p-2.5 text-[11px] dark:border-[#272732] dark:bg-[#1C1C24]">
            <p className="text-[#71717A] dark:text-[#8A8A98]">Current canvas</p>
            <p className="mt-0.5 font-mono-tabular font-medium text-[#18181B] dark:text-[#F4F4F5]">
              {currentFormatLabel} · {currentWidth} × {currentHeight} px
            </p>
          </div>

          <label className="block">
            <span className="text-[11px] font-medium text-[#52525B] dark:text-[#B4B4C0]">
              Adapt to format
            </span>
            <select
              value={targetFormatId}
              disabled={isResizing}
              onChange={(e) => {
                setTargetFormatId(e.target.value as DesignFormatId);
                setResizeError(null);
              }}
              className="mt-1 h-9 w-full rounded-lg border border-[#E4E4E8] bg-white px-2.5 text-xs text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
            >
              {FORMAT_PRESETS_WITHOUT_CUSTOM.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.name} ({preset.width} × {preset.height})
                </option>
              ))}
              <option value="custom">Custom Dimensions</option>
            </select>
          </label>

          {targetFormatId === 'custom' && (
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-[10px] text-[#71717A] dark:text-[#8A8A98]">Width (px)</span>
                <input
                  type="number"
                  min={100}
                  max={8000}
                  value={customW}
                  onChange={(e) => setCustomW(e.target.value)}
                  className="mt-1 h-8 w-full rounded-lg border border-[#E4E4E8] bg-white px-2 font-mono-tabular text-xs dark:border-[#272732] dark:bg-[#1C1C24]"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-[#71717A] dark:text-[#8A8A98]">Height (px)</span>
                <input
                  type="number"
                  min={100}
                  max={8000}
                  value={customH}
                  onChange={(e) => setCustomH(e.target.value)}
                  className="mt-1 h-8 w-full rounded-lg border border-[#E4E4E8] bg-white px-2 font-mono-tabular text-xs dark:border-[#272732] dark:bg-[#1C1C24]"
                />
              </label>
            </div>
          )}

          <div className="space-y-1.5">
            <span className="text-[11px] font-medium text-[#52525B] dark:text-[#B4B4C0]">
              Output mode
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setResizeMode('new-project')}
                className={`rounded-lg border px-2 py-2 text-left text-[11px] transition-studio ${
                  resizeMode === 'new-project'
                    ? 'border-[#6D28D9] bg-[#F5F3FF] text-[#5B21B6] dark:border-[#8B5CF6] dark:bg-[#7C3AED]/15 dark:text-[#C4B5FD]'
                    : 'border-[#E4E4E8] bg-white text-[#52525B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#B4B4C0]'
                }`}
              >
                <p className="font-medium">New Copy</p>
                <p className="text-[10px] opacity-80">Keep original safe</p>
              </button>
              <button
                type="button"
                onClick={() => setResizeMode('replace-current')}
                className={`rounded-lg border px-2 py-2 text-left text-[11px] transition-studio ${
                  resizeMode === 'replace-current'
                    ? 'border-[#6D28D9] bg-[#F5F3FF] text-[#5B21B6] dark:border-[#8B5CF6] dark:bg-[#7C3AED]/15 dark:text-[#C4B5FD]'
                    : 'border-[#E4E4E8] bg-white text-[#52525B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#B4B4C0]'
                }`}
              >
                <p className="font-medium">This Canvas</p>
                <p className="text-[10px] opacity-80">Resize in place</p>
              </button>
            </div>
          </div>

          <button
            type="button"
            disabled={isResizing}
            onClick={() => void executeSmartResize()}
            className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[#6D28D9] px-3 text-xs font-medium text-white transition-studio hover:bg-[#5B21B6] disabled:opacity-50 dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
          >
            {isResizing ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Reflowing Layout...
              </>
            ) : (
              <>
                <Maximize2 className="h-3.5 w-3.5" />
                Smart Resize Design
              </>
            )}
          </button>

          {resizeError && (
            <div
              role="alert"
              className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-[11px] text-[#991B1B] dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200"
            >
              <p className="leading-relaxed">{resizeError.message}</p>
              {resizeError.retryable && (
                <button
                  type="button"
                  onClick={() => void executeSmartResize()}
                  className="inline-flex h-7 items-center gap-1 rounded border border-red-300 bg-white px-2 text-[11px] font-medium text-[#991B1B] dark:border-red-800 dark:bg-[#1C1C24] dark:text-red-200"
                >
                  <RefreshCw className="h-3 w-3" />
                  Retry
                </button>
              )}
            </div>
          )}

          {resizeResultNote && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/80 p-2.5 text-[11px] leading-relaxed text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200">
              {resizeResultNote}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
