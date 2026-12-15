import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Clock,
  Layers,
  Loader2,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { calculateAspectRatio, FORMAT_PRESETS_WITHOUT_CUSTOM } from '../../data/presets';
import { AIClientError, requestGenerateDesign } from '../../lib/aiClient';
import { buildProjectDocumentFromAISpec } from '../../lib/editor/aiCanvasEngine';
import { generateId } from '../../lib/storage';
import type {
  AIDesignSpec,
  AILanguageOption,
  AIStyleOption,
} from '../../types/ai';
import type { DesignFormatId } from '../../types/workspace';

const EXAMPLE_PROMPTS: Array<{
  label: string;
  prompt: string;
  formatId: DesignFormatId | 'auto';
  language: AILanguageOption;
}> = [
  {
    label: 'Clothing Shop Sale Poster',
    prompt:
      'Create a professional festive sale poster for my clothing shop "Aarav Attire" offering flat 40% off on ethnic and casual wear this weekend.',
    formatId: 'poster',
    language: 'english',
  },
  {
    label: 'AI Tech YouTube Thumbnail',
    prompt:
      'Make a high-impact YouTube thumbnail about AI technology in 2026: "5 AI Tools Changing Design Forever" with bold contrast and a photo frame.',
    formatId: 'youtube-thumbnail',
    language: 'english',
  },
  {
    label: 'Restaurant Offer IG Post',
    prompt:
      'Create an Instagram post for a restaurant weekend combo offer: Masala Chai & Artisan Samosa platter at ₹199, cozy minimal style.',
    formatId: 'instagram-post',
    language: 'english',
  },
  {
    label: 'Hindi Motivational Quote',
    prompt:
      'एक प्रेरणादायक हिंदी मोटिवेशनल कोट पोस्टर बनाएं: "सफलता उन्हीं को मिलती है जो हर दिन थोड़ा और बेहतर बनते हैं" — स्वच्छ और प्रीमियम डिज़ाइन।',
    formatId: 'instagram-post',
    language: 'hindi',
  },
  {
    label: 'New Mobile Phone Ad',
    prompt:
      'Create a sleek product advertisement for a new smartphone "Nova X5 5G" highlighting 108MP camera, 120Hz AMOLED display, starting ₹18,999.',
    formatId: 'instagram-story',
    language: 'english',
  },
];

const LANGUAGE_CHOICES: Array<{ value: AILanguageOption; label: string }> = [
  { value: 'auto', label: 'Auto-detect' },
  { value: 'english', label: 'English' },
  { value: 'hindi', label: 'हिन्दी (Hindi)' },
  { value: 'hinglish', label: 'Hinglish' },
  { value: 'marathi', label: 'मराठी (Marathi)' },
  { value: 'regional', label: 'Other Indian Language' },
];

const STYLE_CHOICES: Array<{ value: AIStyleOption; label: string }> = [
  { value: 'auto', label: 'Auto style' },
  { value: 'minimal-premium', label: 'Minimal Premium' },
  { value: 'bold-promotional', label: 'Bold Promotional' },
  { value: 'editorial', label: 'Editorial' },
  { value: 'modern-tech', label: 'Modern Tech' },
  { value: 'festive-indian', label: 'Festive Indian' },
];

interface GeneratedResultState {
  projectId: string;
  spec: AIDesignSpec;
  thumbnailDataUrl: string;
  model: string;
}

export function AIDesignGenerator() {
  const {
    brandKit,
    settings,
    createProjectFromDocument,
    openProjectInEditor,
    aiPromptHistory,
    addAIPromptHistory,
    deleteAIPromptHistory,
    navigate,
    pushToast,
  } = useWorkspace();
  const {
    authReady,
    firebaseConfigured,
    missingFirebaseKeys,
    isSignedIn,
    quotaSummary,
    signInWithGoogle,
    signingIn,
    authError,
    refreshAccountData,
  } = useAuth();

  const [prompt, setPrompt] = useState('');
  const [formatId, setFormatId] = useState<DesignFormatId | 'auto'>('auto');
  const [language, setLanguage] = useState<AILanguageOption>(
    settings.language === 'hi-IN' ? 'hindi' : 'auto'
  );
  const [style, setStyle] = useState<AIStyleOption>('auto');
  const [useBrandKit, setUseBrandKit] = useState<boolean>(Boolean(brandKit.updatedAt));

  const [isGenerating, setIsGenerating] = useState(false);
  const [errorState, setErrorState] = useState<{
    message: string;
    code?: string;
    retryable: boolean;
  } | null>(null);
  const [generated, setGenerated] = useState<GeneratedResultState | null>(null);

  const handleGenerate = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (!authReady) {
      return;
    }
    if (!firebaseConfigured) {
      setErrorState({
        code: 'FIREBASE_NOT_CONFIGURED',
        message: `Firebase authentication is not yet configured (${missingFirebaseKeys.join(', ')}). Add your pixora-studio-5b8dd Web App variables in AI Studio Secrets and reload.`,
        retryable: false,
      });
      return;
    }
    if (!isSignedIn) {
      setErrorState({
        code: 'AUTH_REQUIRED',
        message: 'Please sign in with your Google account first to generate editable AI designs.',
        retryable: false,
      });
      return;
    }
    const cleanPrompt = prompt.trim();
    if (cleanPrompt.length < 3) {
      setErrorState({
        message: 'Describe the design you want to create (at least a few words).',
        retryable: false,
      });
      return;
    }

    setIsGenerating(true);
    setErrorState(null);

    try {
      const response = await requestGenerateDesign({
        prompt: cleanPrompt,
        formatId,
        language,
        style,
        brandKit:
          useBrandKit && brandKit.updatedAt
            ? {
                brandName: brandKit.brandName,
                primaryColor: brandKit.primaryColor,
                secondaryColor: brandKit.secondaryColor,
                headingFont: brandKit.headingFont,
                bodyFont: brandKit.bodyFont,
              }
            : null,
      });

      const { spec, model } = response;
      const projectId = generateId('proj');
      const built = await buildProjectDocumentFromAISpec(projectId, spec);

      const created = await createProjectFromDocument({
        projectId,
        title: spec.title,
        formatId: spec.formatId,
        formatLabel: spec.formatLabel,
        width: spec.width,
        height: spec.height,
        aspectRatio: calculateAspectRatio(spec.width, spec.height),
        backdropColor: built.backdropColor,
        thumbnailDataUrl: built.thumbnailDataUrl,
        document: built.document,
      });

      if (!created) {
        setErrorState({
          message: 'Design was generated, but saving it locally failed. Check browser storage.',
          retryable: true,
        });
        return;
      }

      addAIPromptHistory({
        prompt: cleanPrompt,
        formatLabel: spec.formatLabel,
        language,
        style,
      });

      setGenerated({
        projectId: created.id,
        spec,
        thumbnailDataUrl: built.thumbnailDataUrl,
        model,
      });

      void refreshAccountData();

      pushToast({
        title: 'Editable AI design ready',
        description: `${spec.title} · ${spec.elements.length} editable layers created.`,
        tone: 'success',
      });
    } catch (err) {
      if (err instanceof AIClientError) {
        setErrorState({
          message: err.message,
          code: err.code,
          retryable: err.retryable,
        });
      } else {
        setErrorState({
          message:
            err instanceof Error
              ? err.message
              : 'Could not generate design right now. Please try again.',
          retryable: true,
        });
      }
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
      {/* Prompt & Configuration Form */}
      <section className="space-y-6 lg:col-span-7">
        {/* Transparent Free/Pro Quota & Auth Status */}
        <div className="space-y-2 rounded-xl border border-[#E4E4E8] bg-white px-4 py-3 text-xs dark:border-[#272732] dark:bg-[#15151B]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {!authReady ? (
              <div className="flex items-center gap-2 text-[#52525B] dark:text-[#B4B4C0]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#6D28D9] dark:text-[#A78BFA]" />
                <span>Checking Google sign-in status...</span>
              </div>
            ) : !firebaseConfigured ? (
              <div className="space-y-1 text-[#52525B] dark:text-[#B4B4C0]">
                <p className="font-medium text-[#18181B] dark:text-[#F4F4F5]">
                  Firebase configuration required for AI &amp; Cloud Accounts (`pixora-studio-5b8dd`)
                </p>
                <p className="text-[11px] leading-relaxed">
                  Missing environment variables:{' '}
                  <span className="font-mono text-[#6D28D9] dark:text-[#A78BFA]">
                    {missingFirebaseKeys.join(', ')}
                  </span>
                </p>
              </div>
            ) : isSignedIn ? (
              <>
                <div className="text-[#52525B] dark:text-[#B4B4C0]">
                  <span className="font-medium text-[#18181B] dark:text-[#F4F4F5]">
                    {quotaSummary.plan === 'pro'
                      ? 'PIXORA Pro'
                      : quotaSummary.plan === 'premium'
                        ? 'PIXORA Premium'
                        : 'Free Plan'}{' '}
                    AI Quota:
                  </span>{' '}
                  <span className="font-mono-tabular font-semibold text-[#6D28D9] dark:text-[#A78BFA]">
                    {quotaSummary.remaining} / {quotaSummary.monthlyLimit}
                  </span>{' '}
                  actions remaining this month
                </div>
                <button
                  type="button"
                  onClick={() => navigate('plans')}
                  className="font-medium text-[#6D28D9] hover:underline dark:text-[#A78BFA]"
                >
                  View Plans &amp; Limits
                </button>
              </>
            ) : (
              <>
                <p className="text-[#52525B] dark:text-[#B4B4C0]">
                  Sign in with Google to activate your <strong className="text-[#18181B] dark:text-[#F4F4F5]">10 Free monthly AI actions</strong>.
                </p>
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={() => void signInWithGoogle()}
                  className="rounded-lg bg-[#6D28D9] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#5B21B6] disabled:opacity-60"
                >
                  {signingIn ? 'Signing in...' : 'Sign in with Google'}
                </button>
              </>
            )}
          </div>
          {authReady && authError && !isSignedIn && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
              {authError}
            </p>
          )}
        </div>

        <form
          onSubmit={(e) => void handleGenerate(e)}
          className="space-y-5 rounded-xl border border-[#E4E4E8] bg-white p-5 sm:p-6 dark:border-[#272732] dark:bg-[#15151B]"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="ai-design-prompt"
                className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]"
              >
                Describe your design idea
              </label>
              <span className="font-mono-tabular text-[11px] text-[#71717A] dark:text-[#8A8A98]">
                {prompt.length} / 1200
              </span>
            </div>
            <p className="mt-1 text-xs text-[#71717A] dark:text-[#8A8A98]">
              Write in English, Hindi (हिन्दी), Hinglish, or regional Indian languages. Every layer is generated as real editable text and vector shapes.
            </p>
            <textarea
              id="ai-design-prompt"
              rows={4}
              maxLength={1200}
              value={prompt}
              onChange={(event) => {
                setPrompt(event.target.value);
                if (errorState) setErrorState(null);
              }}
              placeholder='Example: "Create a professional festive sale poster for my clothing shop with 40% off and clean modern typography"'
              className="mt-2.5 w-full resize-y rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] px-3.5 py-3 text-sm leading-relaxed text-[#18181B] placeholder:text-[#71717A] focus:border-[#6D28D9] focus:bg-white focus:outline-none dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5] dark:placeholder:text-[#8A8A98] dark:focus:border-[#8B5CF6]"
            />
          </div>

          {/* Example Prompts */}
          <div>
            <p className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
              Try a starting brief
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {EXAMPLE_PROMPTS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  disabled={isGenerating}
                  onClick={() => {
                    setPrompt(item.prompt);
                    setFormatId(item.formatId);
                    setLanguage(item.language);
                    setErrorState(null);
                  }}
                  className="rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] px-2.5 py-1.5 text-left text-xs text-[#52525B] transition-studio hover:border-[#6D28D9]/50 hover:bg-white hover:text-[#18181B] disabled:opacity-50 dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#B4B4C0] dark:hover:border-[#8B5CF6]/50 dark:hover:text-[#F4F4F5]"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Format, Language, Style Controls */}
          <div className="grid grid-cols-1 gap-3.5 border-t border-[#E4E4E8] pt-4 sm:grid-cols-3 dark:border-[#272732]">
            <label className="block">
              <span className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
                Platform &amp; Size
              </span>
              <select
                value={formatId}
                onChange={(e) => setFormatId(e.target.value as DesignFormatId | 'auto')}
                disabled={isGenerating}
                className="mt-1.5 h-10 w-full rounded-lg border border-[#E4E4E8] bg-white px-2.5 text-xs text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
              >
                <option value="auto">Auto-detect from prompt</option>
                {FORMAT_PRESETS_WITHOUT_CUSTOM.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.name} ({preset.width}×{preset.height})
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
                Language
              </span>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as AILanguageOption)}
                disabled={isGenerating}
                className="mt-1.5 h-10 w-full rounded-lg border border-[#E4E4E8] bg-white px-2.5 text-xs text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
              >
                {LANGUAGE_CHOICES.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
                Design Style
              </span>
              <select
                value={style}
                onChange={(e) => setStyle(e.target.value as AIStyleOption)}
                disabled={isGenerating}
                className="mt-1.5 h-10 w-full rounded-lg border border-[#E4E4E8] bg-white px-2.5 text-xs text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
              >
                {STYLE_CHOICES.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {brandKit.updatedAt && (
            <label className="flex cursor-pointer items-center gap-2.5 text-xs text-[#52525B] dark:text-[#B4B4C0]">
              <input
                type="checkbox"
                checked={useBrandKit}
                onChange={(e) => setUseBrandKit(e.target.checked)}
                className="h-4 w-4 rounded border-[#D4D4DC] accent-[#6D28D9]"
              />
              <span>
                Use Brand Kit palette &amp; typography
                {brandKit.brandName ? ` (${brandKit.brandName})` : ''}
              </span>
            </label>
          )}

          {errorState && (
            <div
              role="alert"
              className="flex flex-col gap-2.5 rounded-lg border border-red-200 bg-red-50/90 p-3.5 text-xs text-[#991B1B] dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <div className="space-y-0.5">
                  <p className="font-medium">Unable to generate design</p>
                  <p className="leading-relaxed">{errorState.message}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {errorState.code === 'AUTH_REQUIRED' && (
                  <button
                    type="button"
                    disabled={signingIn}
                    onClick={() => void signInWithGoogle()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#6D28D9] px-3 text-xs font-medium text-white hover:bg-[#5B21B6]"
                  >
                    Sign in with Google
                  </button>
                )}
                {errorState.code === 'FREE_QUOTA_EXCEEDED' && (
                  <button
                    type="button"
                    onClick={() => navigate('plans')}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-red-300 bg-white px-3 text-xs font-medium text-[#991B1B] hover:bg-red-50 dark:border-red-800 dark:bg-[#1C1C24] dark:text-red-200"
                  >
                    View Plans &amp; Quota Reset
                  </button>
                )}
                {errorState.retryable && (
                  <button
                    type="button"
                    onClick={() => void handleGenerate()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-red-300 bg-white px-3 text-xs font-medium text-[#991B1B] hover:bg-red-50 dark:border-red-800 dark:bg-[#1C1C24] dark:text-red-200"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Retry
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-[11px] text-[#71717A] dark:text-[#8A8A98]">
              Generates structured editable layers — never a flat uneditable image.
            </p>
            <button
              type="submit"
              disabled={!authReady || isGenerating || prompt.trim().length < 3}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#6D28D9] px-5 text-sm font-medium text-white transition-studio hover:bg-[#5B21B6] disabled:opacity-50 whitespace-nowrap shrink-0 dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
            >
              {!authReady ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Checking Sign-In...
                </>
              ) : isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Generating Editable Design...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Generate Design
                </>
              )}
            </button>
          </div>
        </form>

        {/* Prompt History */}
        {aiPromptHistory.length > 0 && (
          <div className="rounded-xl border border-[#E4E4E8] bg-white p-5 dark:border-[#272732] dark:bg-[#15151B]">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#71717A] dark:text-[#8A8A98]" />
              <h2 className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                Recent Prompt History
              </h2>
            </div>
            <ul className="mt-3 divide-y divide-[#E4E4E8] dark:divide-[#272732]">
              {aiPromptHistory.slice(0, 6).map((item) => (
                <li key={item.id} className="flex items-start justify-between gap-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPrompt(item.prompt);
                      setLanguage(item.language);
                      setStyle(item.style);
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="line-clamp-2 text-xs text-[#18181B] hover:text-[#6D28D9] dark:text-[#F4F4F5] dark:hover:text-[#C4B5FD]">
                      {item.prompt}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#71717A] dark:text-[#8A8A98]">
                      {item.formatLabel} · {item.language}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteAIPromptHistory(item.id)}
                    aria-label="Remove prompt from history"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#71717A] hover:bg-[#F4F4F6] hover:text-[#DC2626] dark:text-[#8A8A98] dark:hover:bg-[#1C1C24]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Right Column: Generated Editable Design Preview & AI Understanding Brief */}
      <aside className="lg:col-span-5">
        {generated ? (
          <div className="sticky top-20 space-y-5 rounded-xl border border-[#E4E4E8] bg-white p-5 dark:border-[#272732] dark:bg-[#15151B]">
            <div className="flex items-start justify-between gap-2 border-b border-[#E4E4E8] pb-3.5 dark:border-[#272732]">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#6D28D9] dark:text-[#A78BFA]">
                  Saved to My Projects · Editable Canvas
                </p>
                <h2 className="mt-0.5 truncate font-display text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                  {generated.spec.title}
                </h2>
              </div>
              <span className="shrink-0 font-mono-tabular text-[11px] text-[#71717A] dark:text-[#8A8A98]">
                {generated.spec.width} × {generated.spec.height}
              </span>
            </div>

            {/* Real Rendered Fabric.js Thumbnail */}
            <div className="flex max-h-72 items-center justify-center overflow-hidden rounded-lg border border-[#E4E4E8] bg-[#F4F4F6] p-3 dark:border-[#272732] dark:bg-[#1C1C24]">
              <img
                src={generated.thumbnailDataUrl}
                alt={`Preview of ${generated.spec.title}`}
                className="max-h-64 w-auto rounded-xs object-contain shadow-xs"
              />
            </div>

            <button
              type="button"
              onClick={() => openProjectInEditor(generated.projectId)}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#6D28D9] px-4 text-sm font-medium text-white transition-studio hover:bg-[#5B21B6] dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
            >
              Open in Design Editor
              <ArrowRight className="h-4 w-4" />
            </button>

            {/* AI Understanding Summary */}
            <div className="space-y-3 border-t border-[#E4E4E8] pt-4 text-xs dark:border-[#272732]">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                  AI Design Understanding
                </h3>
                <span className="inline-flex items-center gap-1 font-mono-tabular text-[11px] text-[#71717A] dark:text-[#8A8A98]">
                  <Layers className="h-3.5 w-3.5" />
                  {generated.spec.elements.length} layers
                </span>
              </div>

              <dl className="space-y-2">
                <div>
                  <dt className="text-[11px] text-[#71717A] dark:text-[#8A8A98]">Purpose</dt>
                  <dd className="text-[#18181B] dark:text-[#F4F4F5]">
                    {generated.spec.understanding.purpose}
                  </dd>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <dt className="text-[11px] text-[#71717A] dark:text-[#8A8A98]">Audience</dt>
                    <dd className="text-[#18181B] dark:text-[#F4F4F5]">
                      {generated.spec.understanding.targetAudience}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[#71717A] dark:text-[#8A8A98]">
                      Language &amp; Style
                    </dt>
                    <dd className="text-[#18181B] dark:text-[#F4F4F5]">
                      {generated.spec.understanding.language} · {generated.spec.understanding.style}
                    </dd>
                  </div>
                </div>
                <div>
                  <dt className="text-[11px] text-[#71717A] dark:text-[#8A8A98]">Hierarchy</dt>
                  <dd className="leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
                    {generated.spec.understanding.hierarchyNotes}
                  </dd>
                </div>
                {generated.spec.understanding.colorPalette.length > 0 && (
                  <div>
                    <dt className="text-[11px] text-[#71717A] dark:text-[#8A8A98]">Palette</dt>
                    <dd className="mt-1.5 flex flex-wrap items-center gap-2">
                      {generated.spec.understanding.colorPalette.slice(0, 6).map((hex, idx) => (
                        <span
                          key={`${hex}-${idx}`}
                          className="inline-flex items-center gap-1.5 rounded-md border border-[#E4E4E8] px-2 py-0.5 font-mono-tabular text-[11px] text-[#52525B] dark:border-[#272732] dark:text-[#B4B4C0]"
                        >
                          <span
                            className="h-3 w-3 rounded-xs border border-black/15"
                            style={{ backgroundColor: hex }}
                          />
                          {hex}
                        </span>
                      ))}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          </div>
        ) : (
          <div className="sticky top-20 rounded-xl border border-dashed border-[#D4D4DC] bg-white p-6 dark:border-[#363645] dark:bg-[#15151B]">
            <Sparkles className="h-5 w-5 text-[#6D28D9] dark:text-[#A78BFA]" />
            <h2 className="mt-3 font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              One Idea → Real Editable Canvas
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
              Enter a prompt on the left to generate a complete layout specification with separate headlines, subtitles, shapes, backgrounds, and photo frames.
            </p>
            <ol className="mt-4 space-y-2 border-t border-[#E4E4E8] pt-4 text-xs text-[#52525B] dark:border-[#272732] dark:text-[#B4B4C0]">
              <li>1. AI analyzes purpose, audience, dimensions, language, and hierarchy.</li>
              <li>2. PIXORA builds real Fabric.js text, shape, and photo frame layers.</li>
              <li>3. Open immediately in the editor to tweak copy, swap photos, run Quality Check, Smart Resize, or export.</li>
            </ol>
          </div>
        )}
      </aside>
    </div>
  );
}
