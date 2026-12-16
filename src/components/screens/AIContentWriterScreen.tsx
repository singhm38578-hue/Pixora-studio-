import { useState } from 'react';
import {
  AlertCircle,
  CalendarPlus,
  Check,
  Copy,
  Loader2,
  PenTool,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { AIClientError, requestAIContentWriter } from '../../lib/aiClient';
import type {
  AIContentLanguage,
  AIContentOutputType,
  AIContentTone,
  AIContentWriterOutputs,
} from '../../types/ai';
import { BetaAccessGate } from '../ui/BetaAccessGate';

const LANGUAGE_OPTIONS: Array<{ value: AIContentLanguage; label: string; hint: string }> = [
  { value: 'en', label: 'English', hint: 'Crisp global copy' },
  { value: 'hi', label: 'हिन्दी (Hindi)', hint: 'Devanagari script' },
  { value: 'both', label: 'English + हिन्दी', hint: 'Bilingual variations' },
];

const TONE_OPTIONS: Array<{ value: AIContentTone; label: string }> = [
  { value: 'professional', label: 'Professional' },
  { value: 'friendly', label: 'Friendly & Warm' },
  { value: 'festive', label: 'Festive & Celebratory' },
  { value: 'urgent-sales', label: 'Sales & Urgency' },
  { value: 'luxury', label: 'Premium & Luxury' },
  { value: 'educational', label: 'Informative' },
];

const OUTPUT_TYPE_OPTIONS: Array<{ value: AIContentOutputType; label: string; desc: string }> = [
  { value: 'headlines', label: 'Headlines', desc: 'Punchy poster & ad titles' },
  { value: 'captions', label: 'Social Captions', desc: 'Ready-to-post feed copy' },
  { value: 'descriptions', label: 'Descriptions', desc: 'Product & offer summaries' },
  { value: 'hashtags', label: 'Hashtags', desc: 'Relevant reach tags' },
  { value: 'promotionalCopy', label: 'Promotional Copy', desc: 'WhatsApp & flyer blasts' },
];

const EXAMPLE_TOPICS: Array<{ label: string; topic: string; language: AIContentLanguage; tone: AIContentTone }> = [
  {
    label: 'Clothing Shop Diwali Sale',
    topic:
      'Festive ethnic wear collection sale at our clothing store — Flat 35% off on sarees, kurtas, and kids festive wear this Friday to Sunday. Free alteration included.',
    language: 'both',
    tone: 'festive',
  },
  {
    label: 'Cafe Weekend Combo (EN)',
    topic:
      'Weekend brunch combo at our neighborhood cafe: Fresh sourdough sandwich + artisan iced cold brew coffee for ₹299. Available Sat & Sun 9 AM - 3 PM.',
    language: 'en',
    tone: 'friendly',
  },
  {
    label: 'कोचिंग क्लास एडमिशन (हिन्दी)',
    topic:
      'कक्षा 10 और 12 बोर्ड परीक्षा के लिए नया बैच शुरू हो रहा है। अनुभवी शिक्षक, साप्ताहिक टेस्ट सीरीज़ और सीमित सीटें — 15 तारीख तक रजिस्ट्रेशन पर विशेष छूट।',
    language: 'hi',
    tone: 'professional',
  },
];

export function AIContentWriterScreen() {
  const {
    brandKit,
    openPlannerWithDraft,
    openFeedbackModal,
    navigate,
    pushToast,
  } = useWorkspace();
  const {
    authReady,
    firebaseConfigured,
    isSignedIn,
    betaAccess,
    quotaSummary,
    signInWithGoogle,
    signingIn,
    refreshAccountData,
  } = useAuth();

  const [topic, setTopic] = useState('');
  const [language, setLanguage] = useState<AIContentLanguage>('en');
  const [tone, setTone] = useState<AIContentTone>('professional');
  const [platform, setPlatform] = useState('Instagram, WhatsApp & Print');
  const [audience, setAudience] = useState('');
  const [useBrandContext, setUseBrandContext] = useState(Boolean(brandKit.brandName));
  const [selectedTypes, setSelectedTypes] = useState<AIContentOutputType[]>([
    'headlines',
    'captions',
    'descriptions',
    'hashtags',
    'promotionalCopy',
  ]);

  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<{ message: string; code?: string; retryable: boolean } | null>(null);
  const [result, setResult] = useState<{ outputs: AIContentWriterOutputs; model: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const toggleOutputType = (type: AIContentOutputType) => {
    setSelectedTypes((prev) => {
      if (prev.includes(type)) {
        return prev.length > 1 ? prev.filter((item) => item !== type) : prev;
      }
      return [...prev, type];
    });
  };

  const handleCopyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      pushToast({ title: 'Copied to clipboard', tone: 'success' });
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      pushToast({
        title: 'Clipboard blocked',
        description: 'Select and copy the text manually.',
        tone: 'warning',
      });
    }
  };

  const handleCopyAll = async () => {
    if (!result) return;
    const sections: string[] = [];
    if (result.outputs.headlines.length) {
      sections.push(`HEADLINES:\n${result.outputs.headlines.map((h) => `- ${h}`).join('\n')}`);
    }
    if (result.outputs.captions.length) {
      sections.push(`CAPTIONS:\n${result.outputs.captions.join('\n\n')}`);
    }
    if (result.outputs.descriptions.length) {
      sections.push(`DESCRIPTIONS:\n${result.outputs.descriptions.join('\n\n')}`);
    }
    if (result.outputs.promotionalCopy.length) {
      sections.push(`PROMOTIONAL COPY:\n${result.outputs.promotionalCopy.join('\n\n')}`);
    }
    if (result.outputs.hashtags.length) {
      sections.push(`HASHTAGS:\n${result.outputs.hashtags.join(' ')}`);
    }
    await handleCopyText('copy_all', sections.join('\n\n'));
  };

  const handleGenerate = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (!authReady) return;
    if (!firebaseConfigured) {
      setError({
        code: 'FIREBASE_NOT_CONFIGURED',
        message: 'Firebase authentication is required to verify your account and quota.',
        retryable: false,
      });
      return;
    }
    if (!isSignedIn) {
      setError({
        code: 'AUTH_REQUIRED',
        message: 'Sign in with Google to generate copy using your monthly PIXORA AI quota.',
        retryable: false,
      });
      return;
    }
    const cleanTopic = topic.trim();
    if (cleanTopic.length < 3) {
      setError({
        message: 'Describe your product, offer, or campaign topic first (at least 3 characters).',
        retryable: false,
      });
      return;
    }

    setIsGenerating(true);
    setError(null);
    try {
      const response = await requestAIContentWriter({
        topic: cleanTopic,
        language,
        tone,
        contentTypes: selectedTypes,
        platform: platform.trim() || undefined,
        audience: audience.trim() || undefined,
        brandContext:
          useBrandContext && (brandKit.brandName || brandKit.businessDescription)
            ? {
                brandName: brandKit.brandName,
                businessDescription: brandKit.businessDescription,
                tagline: brandKit.tagline,
              }
            : null,
      });

      setResult({ outputs: response.outputs, model: response.model });
      void refreshAccountData();
      pushToast({
        title: 'Marketing copy ready',
        description: `Generated via ${response.model}`,
        tone: 'success',
      });
    } catch (err) {
      if (err instanceof AIClientError) {
        setError({ message: err.message, code: err.code, retryable: err.retryable });
      } else {
        setError({
          message: err instanceof Error ? err.message : 'Unable to generate copy right now.',
          retryable: true,
        });
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const sendCaptionToPlanner = (captionText: string) => {
    const hashtagsText = result?.outputs.hashtags.join(' ') || '';
    const titleSeed =
      result?.outputs.headlines[0] ||
      topic.trim().split(/\s+/).slice(0, 6).join(' ') ||
      'Planned Campaign Post';
    openPlannerWithDraft({
      title: titleSeed.slice(0, 90),
      caption: captionText,
      hashtags: hashtagsText,
    });
  };

  if (isSignedIn && betaAccess.checked && !betaAccess.allowed) {
    return <BetaAccessGate featureName="AI Content Writer" />;
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 border-b border-[#E4E4E8] pb-5 sm:flex-row sm:items-end dark:border-[#272732]">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#18181B] sm:text-3xl dark:text-[#F4F4F5]">
            AI Content Writer
          </h1>
          <p className="mt-1 text-sm text-[#52525B] dark:text-[#B4B4C0]">
            Write ready-to-use headlines, social captions, descriptions, hashtags, and promotional copy in English and हिन्दी (Hindi).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isSignedIn ? (
            <button
              type="button"
              onClick={() => navigate('plans')}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E4E4E8] bg-white px-3 text-xs font-medium text-[#52525B] hover:border-[#6D28D9]/40 dark:border-[#272732] dark:bg-[#15151B] dark:text-[#B4B4C0]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#6D28D9] dark:text-[#A78BFA]" />
              <span className="font-mono-tabular">
                {quotaSummary.remaining}/{quotaSummary.monthlyLimit} AI actions left
              </span>
            </button>
          ) : (
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void signInWithGoogle()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#6D28D9] px-3.5 text-xs font-medium text-white hover:bg-[#5B21B6] disabled:opacity-60"
            >
              {signingIn ? 'Signing in...' : 'Sign in with Google'}
            </button>
          )}
        </div>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Form */}
        <form
          onSubmit={(e) => void handleGenerate(e)}
          className="space-y-5 rounded-xl border border-[#E4E4E8] bg-white p-5 lg:col-span-5 dark:border-[#272732] dark:bg-[#15151B]"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="writer-topic"
                className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]"
              >
                Product, Offer, or Campaign Brief
              </label>
              <span className="font-mono-tabular text-[11px] text-[#71717A]">
                {topic.length}/1000
              </span>
            </div>
            <textarea
              id="writer-topic"
              rows={4}
              maxLength={1000}
              value={topic}
              onChange={(e) => {
                setTopic(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Example: Flat 30% weekend discount on fresh handmade sweets and gift boxes at Sharma Sweets, Jaipur. Free delivery over ₹500."
              className="mt-2 w-full resize-y rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] px-3.5 py-2.5 text-sm text-[#18181B] placeholder:text-[#71717A] focus:border-[#6D28D9] focus:bg-white focus:outline-none dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {EXAMPLE_TOPICS.map((ex) => (
                <button
                  key={ex.label}
                  type="button"
                  onClick={() => {
                    setTopic(ex.topic);
                    setLanguage(ex.language);
                    setTone(ex.tone);
                    setError(null);
                  }}
                  className="rounded-md border border-[#E4E4E8] bg-[#FAFAFB] px-2.5 py-1 text-[11px] font-medium text-[#52525B] hover:border-[#6D28D9]/50 hover:text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#B4B4C0]"
                >
                  {ex.label}
                </button>
              ))}
            </div>
          </div>

          {/* Language */}
          <div>
            <p className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">Language</p>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {LANGUAGE_OPTIONS.map((opt) => {
                const active = language === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setLanguage(opt.value)}
                    className={`rounded-lg border px-2.5 py-2 text-left transition-studio ${
                      active
                        ? 'border-[#6D28D9] bg-[#F5F3FF] text-[#5B21B6] dark:border-[#8B5CF6] dark:bg-[#7C3AED]/15 dark:text-[#DDD6FE]'
                        : 'border-[#E4E4E8] bg-white text-[#52525B] hover:border-[#D4D4DC] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#B4B4C0]'
                    }`}
                  >
                    <p className="text-xs font-semibold">{opt.label}</p>
                    <p className="mt-0.5 text-[10px] opacity-80">{opt.hint}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tone */}
          <div>
            <p className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">Tone of Voice</p>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {TONE_OPTIONS.map((opt) => {
                const active = tone === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setTone(opt.value)}
                    className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition-studio ${
                      active
                        ? 'border-[#6D28D9] bg-[#F5F3FF] text-[#5B21B6] dark:border-[#8B5CF6] dark:bg-[#7C3AED]/15 dark:text-[#DDD6FE]'
                        : 'border-[#E4E4E8] bg-white text-[#52525B] hover:border-[#D4D4DC] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#B4B4C0]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Output Types */}
          <div>
            <p className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
              Copy Formats to Generate
            </p>
            <div className="mt-1.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {OUTPUT_TYPE_OPTIONS.map((opt) => {
                const checked = selectedTypes.includes(opt.value);
                return (
                  <label
                    key={opt.value}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs transition-studio ${
                      checked
                        ? 'border-[#6D28D9]/50 bg-[#F5F3FF]/50 text-[#18181B] dark:border-[#8B5CF6]/50 dark:bg-[#7C3AED]/10 dark:text-[#F4F4F5]'
                        : 'border-[#E4E4E8] bg-white text-[#52525B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#B4B4C0]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleOutputType(opt.value)}
                      className="h-3.5 w-3.5 rounded accent-[#6D28D9]"
                    />
                    <span className="min-w-0 truncate font-medium">{opt.label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Optional Platform & Brand Context */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
                Platform
              </span>
              <input
                type="text"
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
                placeholder="Instagram, WhatsApp..."
                className="mt-1 h-9 w-full rounded-lg border border-[#E4E4E8] bg-white px-3 text-xs text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
                Target Audience (Optional)
              </span>
              <input
                type="text"
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                placeholder="Local shoppers, students..."
                className="mt-1 h-9 w-full rounded-lg border border-[#E4E4E8] bg-white px-3 text-xs text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
              />
            </label>
          </div>

          {(brandKit.brandName || brandKit.businessDescription) && (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] p-3 text-xs dark:border-[#272732] dark:bg-[#1C1C24]">
              <input
                type="checkbox"
                checked={useBrandContext}
                onChange={(e) => setUseBrandContext(e.target.checked)}
                className="mt-0.5 h-3.5 w-3.5 accent-[#6D28D9]"
              />
              <div className="min-w-0">
                <p className="font-medium text-[#18181B] dark:text-[#F4F4F5]">
                  Use Active Brand Profile: {brandKit.brandName || 'Saved Brand'}
                </p>
                {brandKit.businessDescription && (
                  <p className="mt-0.5 line-clamp-2 text-[11px] text-[#71717A] dark:text-[#8A8A98]">
                    {brandKit.businessDescription}
                  </p>
                )}
              </div>
            </label>
          )}

          {error && (
            <div
              role="alert"
              className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900 dark:border-red-900/50 dark:bg-red-950/35 dark:text-red-200"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <p className="leading-relaxed">{error.message}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {error.code === 'AUTH_REQUIRED' && (
                  <button
                    type="button"
                    disabled={signingIn}
                    onClick={() => void signInWithGoogle()}
                    className="rounded-md bg-[#6D28D9] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#5B21B6]"
                  >
                    Sign in with Google
                  </button>
                )}
                {error.retryable && (
                  <button
                    type="button"
                    onClick={() => void handleGenerate()}
                    className="inline-flex items-center gap-1 rounded-md border border-current/30 bg-white px-2.5 py-1 text-xs font-medium dark:bg-[#1C1C24]"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Retry
                  </button>
                )}
                {error.code !== 'AUTH_REQUIRED' && (
                  <button
                    type="button"
                    onClick={() =>
                      openFeedbackModal({
                        category: 'ai_failure',
                        title: `AI Content Writer failed (${error.code || 'ERROR'})`,
                        message: `Error message: ${error.message}\nLanguage: ${language}, Tone: ${tone}`,
                        pageContext: '/writer',
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-current/30 bg-white px-2.5 py-1 text-xs font-medium dark:bg-[#1C1C24]"
                  >
                    Report Failed AI
                  </button>
                )}
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={isGenerating || topic.trim().length < 3}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#6D28D9] px-4 text-sm font-medium text-white transition-studio hover:bg-[#5B21B6] disabled:opacity-50 dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Writing Marketing Copy...
              </>
            ) : (
              <>
                <PenTool className="h-4 w-4" />
                Generate Copy
              </>
            )}
          </button>
        </form>

        {/* Right Output Panel */}
        <section className="space-y-4 lg:col-span-7">
          {!result ? (
            <div className="rounded-xl border border-dashed border-[#D4D4DC] bg-white p-8 text-center dark:border-[#363645] dark:bg-[#15151B]">
              <PenTool className="mx-auto h-6 w-6 text-[#6D28D9] dark:text-[#A78BFA]" />
              <h2 className="mt-3 font-display text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                Ready for your campaign brief
              </h2>
              <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
                Enter your shop offer, product launch, or event details on the left. PIXORA will write structured headlines, captions, descriptions, hashtags, and promotional messages in English or Hindi using your server-verified AI quota.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4E4E8] bg-white px-4 py-3 dark:border-[#272732] dark:bg-[#15151B]">
                <div className="text-xs text-[#52525B] dark:text-[#B4B4C0]">
                  Generated with <span className="font-mono font-medium text-[#18181B] dark:text-[#F4F4F5]">{result.model}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyAll()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] px-3 text-xs font-medium text-[#18181B] hover:border-[#6D28D9]/50 dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
                >
                  {copiedId === 'copy_all' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  Copy All Output
                </button>
              </div>

              {result.outputs.headlines.length > 0 && (
                <div className="rounded-xl border border-[#E4E4E8] bg-white p-5 dark:border-[#272732] dark:bg-[#15151B]">
                  <h2 className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                    Headlines ({result.outputs.headlines.length})
                  </h2>
                  <div className="mt-3 space-y-2">
                    {result.outputs.headlines.map((item, idx) => {
                      const id = `hl_${idx}`;
                      return (
                        <div
                          key={id}
                          className="flex items-center justify-between gap-3 rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] px-3.5 py-2.5 dark:border-[#272732] dark:bg-[#1C1C24]"
                        >
                          <p className="text-sm font-medium text-[#18181B] dark:text-[#F4F4F5]">
                            {item}
                          </p>
                          <button
                            type="button"
                            onClick={() => void handleCopyText(id, item)}
                            aria-label="Copy headline"
                            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-[#E4E4E8] bg-white px-2.5 text-[11px] font-medium text-[#52525B] hover:text-[#18181B] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#B4B4C0]"
                          >
                            {copiedId === id ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                            Copy
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {result.outputs.captions.length > 0 && (
                <div className="rounded-xl border border-[#E4E4E8] bg-white p-5 dark:border-[#272732] dark:bg-[#15151B]">
                  <h2 className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                    Social Media Captions ({result.outputs.captions.length})
                  </h2>
                  <div className="mt-3 space-y-3">
                    {result.outputs.captions.map((item, idx) => {
                      const id = `cap_${idx}`;
                      return (
                        <div
                          key={id}
                          className="space-y-2.5 rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] p-3.5 dark:border-[#272732] dark:bg-[#1C1C24]"
                        >
                          <p className="whitespace-pre-line text-sm leading-relaxed text-[#18181B] dark:text-[#F4F4F5]">
                            {item}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => void handleCopyText(id, item)}
                              className="inline-flex h-8 items-center gap-1 rounded-md border border-[#E4E4E8] bg-white px-2.5 text-[11px] font-medium text-[#52525B] hover:text-[#18181B] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#B4B4C0]"
                            >
                              {copiedId === id ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                              Copy Caption
                            </button>
                            <button
                              type="button"
                              onClick={() => sendCaptionToPlanner(item)}
                              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#F5F3FF] px-2.5 text-[11px] font-medium text-[#5B21B6] hover:bg-[#EDE9FE] dark:bg-[#7C3AED]/20 dark:text-[#DDD6FE]"
                            >
                              <CalendarPlus className="h-3.5 w-3.5" />
                              Send to Social Planner
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {result.outputs.descriptions.length > 0 && (
                <div className="rounded-xl border border-[#E4E4E8] bg-white p-5 dark:border-[#272732] dark:bg-[#15151B]">
                  <h2 className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                    Product &amp; Offer Descriptions ({result.outputs.descriptions.length})
                  </h2>
                  <div className="mt-3 space-y-2.5">
                    {result.outputs.descriptions.map((item, idx) => {
                      const id = `desc_${idx}`;
                      return (
                        <div
                          key={id}
                          className="flex items-start justify-between gap-3 rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] p-3.5 dark:border-[#272732] dark:bg-[#1C1C24]"
                        >
                          <p className="text-sm leading-relaxed text-[#18181B] dark:text-[#F4F4F5]">
                            {item}
                          </p>
                          <button
                            type="button"
                            onClick={() => void handleCopyText(id, item)}
                            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-[#E4E4E8] bg-white px-2.5 text-[11px] font-medium text-[#52525B] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#B4B4C0]"
                          >
                            {copiedId === id ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                            Copy
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {result.outputs.promotionalCopy.length > 0 && (
                <div className="rounded-xl border border-[#E4E4E8] bg-white p-5 dark:border-[#272732] dark:bg-[#15151B]">
                  <h2 className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                    Promotional Copy ({result.outputs.promotionalCopy.length})
                  </h2>
                  <div className="mt-3 space-y-2.5">
                    {result.outputs.promotionalCopy.map((item, idx) => {
                      const id = `promo_${idx}`;
                      return (
                        <div
                          key={id}
                          className="flex items-start justify-between gap-3 rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] p-3.5 dark:border-[#272732] dark:bg-[#1C1C24]"
                        >
                          <p className="whitespace-pre-line text-sm leading-relaxed text-[#18181B] dark:text-[#F4F4F5]">
                            {item}
                          </p>
                          <button
                            type="button"
                            onClick={() => void handleCopyText(id, item)}
                            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-[#E4E4E8] bg-white px-2.5 text-[11px] font-medium text-[#52525B] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#B4B4C0]"
                          >
                            {copiedId === id ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                            Copy
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {result.outputs.hashtags.length > 0 && (
                <div className="rounded-xl border border-[#E4E4E8] bg-white p-5 dark:border-[#272732] dark:bg-[#15151B]">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                      Hashtags ({result.outputs.hashtags.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => void handleCopyText('hashtags', result.outputs.hashtags.join(' '))}
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-[#E4E4E8] bg-[#FAFAFB] px-2.5 text-[11px] font-medium text-[#52525B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#B4B4C0]"
                    >
                      {copiedId === 'hashtags' ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                      Copy Hashtags
                    </button>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {result.outputs.hashtags.map((tag, idx) => (
                      <button
                        key={`${tag}_${idx}`}
                        type="button"
                        onClick={() => void handleCopyText(`tag_${idx}`, tag)}
                        className="rounded-md border border-[#E4E4E8] bg-[#FAFAFB] px-2.5 py-1 text-xs font-medium text-[#5B21B6] hover:border-[#6D28D9]/50 dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#C4B5FD]"
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
