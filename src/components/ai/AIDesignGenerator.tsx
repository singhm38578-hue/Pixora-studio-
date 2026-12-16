import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Clock,
  ImagePlus,
  Layers,
  Loader2,
  RefreshCw,
  Replace,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { calculateAspectRatio, FORMAT_PRESETS_WITHOUT_CUSTOM } from '../../data/presets';
import {
  AIClientError,
  requestGenerateDesign,
} from '../../lib/aiClient';
import { saveProjectDocument } from '../../lib/editorDb';
import {
  buildProjectDocumentFromAISpec,
} from '../../lib/editor/aiCanvasEngine';
import { generateId } from '../../lib/storage';
import type {
  AIDesignSpec,
  AIImageGenerationReport,
  AILanguageOption,
  AIStyleOption,
} from '../../types/ai';
import type { DesignFormatId } from '../../types/workspace';
import {
  CustomerPhotoUploadModal,
  type CustomerPhotoSelection,
} from '../ui/CustomerPhotoUploadModal';
import { BetaAccessGate } from '../ui/BetaAccessGate';

const LAYOUT_EXAMPLE_PROMPTS: Array<{
  label: string;
  prompt: string;
  formatId: DesignFormatId | 'auto';
  language: AILanguageOption;
}> = [
  {
    label: 'Aarav Attire Festive Sale Ad',
    prompt:
      'Create a premium festive fashion sale advertisement for AARAV ATTIRE. Show a stylish Indian fashion model wearing elegant festive ethnic clothing. Use a premium maroon and golden color palette. Include FLAT 40% OFF, THIS WEEKEND and SHOP THE SALE.',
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

interface GeneratedLayoutResultState {
  projectId: string;
  spec: AIDesignSpec;
  thumbnailDataUrl: string;
  backdropColor: string;
  model: string;
  imageGeneration?: AIImageGenerationReport;
  insertedImageCount: number;
}

interface AttachedHeroPhoto {
  name: string;
  dataUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
  mimeType: string;
  fitMode: 'cover' | 'contain';
}

export function AIDesignGenerator() {
  const {
    brandKit,
    settings,
    aiGeneratorMode,
    setAiGeneratorMode,
    createProjectFromDocument,
    markProjectSaved,
    openProjectInEditor,
    addImageAsset,
    aiPromptHistory,
    addAIPromptHistory,
    deleteAIPromptHistory,
    openFeedbackModal,
    navigate,
    pushToast,
  } = useWorkspace();
  const {
    authReady,
    firebaseConfigured,
    missingFirebaseKeys,
    isSignedIn,
    betaAccess,
    quotaSummary,
    signInWithGoogle,
    signingIn,
    authError,
    refreshAccountData,
  } = useAuth();

  // Mode A — AI Visual Design & Layout State
  const [prompt, setPrompt] = useState('');
  const [formatId, setFormatId] = useState<DesignFormatId | 'auto'>('auto');
  const [language, setLanguage] = useState<AILanguageOption>(
    settings.language === 'hi-IN' ? 'hindi' : 'auto'
  );
  const [style, setStyle] = useState<AIStyleOption>('auto');
  const [useBrandKit, setUseBrandKit] = useState<boolean>(Boolean(brandKit.updatedAt));
  const [attachedPhoto, setAttachedPhoto] = useState<AttachedHeroPhoto | null>(null);
  const [photoModalMode, setPhotoModalMode] = useState<null | 'attach' | 'inject'>(null);
  const [isUpdatingPreviewPhoto, setIsUpdatingPreviewPhoto] = useState(false);
  const [isGeneratingLayout, setIsGeneratingLayout] = useState(false);
  const [layoutError, setLayoutError] = useState<{
    message: string;
    code?: string;
    retryable: boolean;
  } | null>(null);
  const [generatedLayout, setGeneratedLayout] = useState<GeneratedLayoutResultState | null>(null);

  const checkAuthPreconditions = (
    setErr: (val: { message: string; code?: string; retryable: boolean } | null) => void,
    featureLabel: string
  ): boolean => {
    if (!authReady) return false;
    if (!firebaseConfigured) {
      setErr({
        code: 'FIREBASE_NOT_CONFIGURED',
        message: `Firebase authentication is not yet configured (${missingFirebaseKeys.join(', ')}). Add your pixora-studio-5b8dd Web App variables in Settings > Secrets and reload.`,
        retryable: false,
      });
      return false;
    }
    if (!isSignedIn) {
      setErr({
        code: 'AUTH_REQUIRED',
        message: `Please sign in with your Google account first to use ${featureLabel}.`,
        retryable: false,
      });
      return false;
    }
    return true;
  };

  const handleAttachHeroPhotoSelection = (selection: CustomerPhotoSelection) => {
    setAttachedPhoto(selection);
    pushToast({
      title: 'Your photo is attached',
      description: `${selection.name} will be placed into the hero design area (${selection.fitMode === 'cover' ? 'Fill Frame' : 'Fit Inside'}).`,
      tone: 'success',
    });
  };

  const handleInjectPhotoIntoGeneratedLayout = async (selection: CustomerPhotoSelection) => {
    if (!generatedLayout || isUpdatingPreviewPhoto) return;

    setIsUpdatingPreviewPhoto(true);
    try {
      const baseName = selection.name.replace(/\.[^/.]+$/, '');
      const built = await buildProjectDocumentFromAISpec(
        generatedLayout.projectId,
        generatedLayout.spec,
        {
          uploadedHeroImageDataUrl: selection.dataUrl,
          uploadedHeroImageFit: selection.fitMode,
        }
      );

      await saveProjectDocument(built.document);
      await markProjectSaved(generatedLayout.projectId, {
        title: generatedLayout.spec.title,
        backdropColor: built.backdropColor,
        thumbnailDataUrl: built.thumbnailDataUrl,
        updatedAt: built.document.updatedAt,
      });

      addImageAsset({
        name: baseName,
        category: 'uploaded',
        dataUrl: selection.dataUrl,
        width: selection.width,
        height: selection.height,
        sizeBytes: selection.sizeBytes,
        mimeType: selection.mimeType,
      });

      setGeneratedLayout((prev) =>
        prev
          ? {
              ...prev,
              thumbnailDataUrl: built.thumbnailDataUrl,
              backdropColor: built.backdropColor,
              insertedImageCount: built.insertedImageCount,
              imageGeneration: {
                requested: true,
                attempted: prev.imageGeneration?.attempted ?? false,
                status: 'user_provided',
                count: built.insertedImageCount,
                targetElementIds: prev.imageGeneration?.targetElementIds,
                imagePrompts: prev.imageGeneration?.imagePrompts,
              },
            }
          : null
      );

      pushToast({
        title: 'Photo placed into design',
        description: `${selection.name} was inserted cleanly without distortion.`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Could not insert photo',
        description: err instanceof Error ? err.message : 'Please try another image file.',
        tone: 'warning',
      });
      throw err;
    } finally {
      setIsUpdatingPreviewPhoto(false);
    }
  };

  const handleGenerateLayout = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (!checkAuthPreconditions(setLayoutError, 'AI Visual Design Engine')) return;

    const cleanPrompt = prompt.trim();
    if (cleanPrompt.length < 3) {
      setLayoutError({
        message: 'Describe the design you want to create (at least a few words).',
        retryable: false,
      });
      return;
    }

    setIsGeneratingLayout(true);
    setLayoutError(null);

    try {
      const response = await requestGenerateDesign({
        prompt: cleanPrompt,
        formatId,
        language,
        style,
        autoGenerateImages: false,
        userProvidedImage: Boolean(attachedPhoto),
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

      const { spec, model, imageGeneration } = response;
      const projectId = generateId('proj');
      const built = await buildProjectDocumentFromAISpec(projectId, spec, {
        uploadedHeroImageDataUrl: attachedPhoto?.dataUrl ?? null,
        uploadedHeroImageFit: attachedPhoto?.fitMode ?? 'cover',
      });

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
        setLayoutError({
          message: 'Design was generated, but saving it locally failed. Check browser storage.',
          retryable: true,
        });
        return;
      }

      if (attachedPhoto) {
        addImageAsset({
          name: attachedPhoto.name.replace(/\.[^/.]+$/, ''),
          category: 'uploaded',
          dataUrl: attachedPhoto.dataUrl,
          width: attachedPhoto.width,
          height: attachedPhoto.height,
          sizeBytes: attachedPhoto.sizeBytes,
          mimeType: attachedPhoto.mimeType,
        });
      }

      addAIPromptHistory({
        prompt: cleanPrompt,
        formatLabel: spec.formatLabel,
        language,
        style,
      });

      setGeneratedLayout({
        projectId: created.id,
        spec,
        thumbnailDataUrl: built.thumbnailDataUrl,
        backdropColor: built.backdropColor,
        model,
        imageGeneration,
        insertedImageCount: built.insertedImageCount,
      });

      void refreshAccountData();

      pushToast({
        title:
          built.insertedImageCount > 0
            ? 'Visual AI advertisement ready'
            : 'Editable AI layout ready',
        description:
          built.insertedImageCount > 0
            ? `${spec.title} · ${spec.elements.length} editable layers with hero photo placed.`
            : `${spec.title} · ${spec.elements.length} editable layers created.`,
        tone: 'success',
      });
    } catch (err) {
      if (err instanceof AIClientError) {
        setLayoutError({
          message: err.message,
          code: err.code,
          retryable: err.retryable,
        });
      } else {
        setLayoutError({
          message:
            err instanceof Error
              ? err.message
              : 'Could not generate design layout right now. Please try again.',
          retryable: true,
        });
      }
    } finally {
      setIsGeneratingLayout(false);
    }
  };

  if (isSignedIn && betaAccess.checked && !betaAccess.allowed) {
    return <BetaAccessGate featureName="AI Design & Layout Studio" />;
  }

  return (
    <div className="space-y-6">
      {/* Clear Separation Between Mode A (AI Design Layout) and Mode B (AI Image Generation) */}
      <div
        role="tablist"
        aria-label="AI generator mode"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={aiGeneratorMode === 'layout'}
          onClick={() => setAiGeneratorMode('layout')}
          className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-studio ${
            aiGeneratorMode === 'layout'
              ? 'border-[#6D28D9] bg-[#F5F3FF]/65 dark:border-[#8B5CF6] dark:bg-[#7C3AED]/15'
              : 'border-[#E4E4E8] bg-white hover:border-[#D4D4DC] dark:border-[#272732] dark:bg-[#15151B] dark:hover:border-[#363645]'
          }`}
        >
          <div
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
              aiGeneratorMode === 'layout'
                ? 'bg-[#6D28D9] text-white dark:bg-[#7C3AED]'
                : 'bg-[#F4F4F6] text-[#52525B] dark:bg-[#1C1C24] dark:text-[#B4B4C0]'
            }`}
          >
            <Wand2 className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              Mode A · Editable AI Ad &amp; Layout
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
              Builds editable layouts with typography, brand colors, CTA buttons, and your uploaded shop or product photo.
            </p>
          </div>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={aiGeneratorMode === 'image'}
          onClick={() => setAiGeneratorMode('image')}
          className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-studio ${
            aiGeneratorMode === 'image'
              ? 'border-[#6D28D9] bg-[#F5F3FF]/65 dark:border-[#8B5CF6] dark:bg-[#7C3AED]/15'
              : 'border-[#E4E4E8] bg-white hover:border-[#D4D4DC] dark:border-[#272732] dark:bg-[#15151B] dark:hover:border-[#363645]'
          }`}
        >
          <div
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
              aiGeneratorMode === 'image'
                ? 'bg-[#6D28D9] text-white dark:bg-[#7C3AED]'
                : 'bg-[#F4F4F6] text-[#52525B] dark:bg-[#1C1C24] dark:text-[#B4B4C0]'
            }`}
          >
            <ImagePlus className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              Mode B · AI Image Generation (Deferred)
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
              Deferred for a future release because standalone AI image generation requires a paid API. Use uploaded shop photos or templates instead.
            </p>
          </div>
        </button>
      </div>

      {/* Shared Auth & Monthly Quota Bar */}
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
                Firebase configuration required for AI &amp; Cloud Accounts (pixora-studio-5b8dd)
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
                Sign in with Google to activate your{' '}
                <strong className="text-[#18181B] dark:text-[#F4F4F5]">
                  10 Free monthly AI actions
                </strong>
                .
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

      {/* MODE A — AI DESIGN LAYOUT */}
      {aiGeneratorMode === 'layout' ? (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <section className="space-y-6 lg:col-span-7">
            <form
              onSubmit={(e) => void handleGenerateLayout(e)}
              className="space-y-5 rounded-xl border border-[#E4E4E8] bg-white p-5 sm:p-6 dark:border-[#272732] dark:bg-[#15151B]"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="ai-design-prompt"
                    className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]"
                  >
                    Describe your editable design layout
                  </label>
                  <span className="font-mono-tabular text-[11px] text-[#71717A] dark:text-[#8A8A98]">
                    {prompt.length} / 1200
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#71717A] dark:text-[#8A8A98]">
                  Write in English, Hindi (हिन्दी), Hinglish, or regional Indian languages. Generates independent text boxes, vector shapes, colors, and photo frames.
                </p>
                <textarea
                  id="ai-design-prompt"
                  rows={4}
                  maxLength={1200}
                  value={prompt}
                  onChange={(event) => {
                    setPrompt(event.target.value);
                    if (layoutError) setLayoutError(null);
                  }}
                  placeholder='Example: "Create a professional festive sale poster for my clothing shop with 40% off and clean modern typography"'
                  className="mt-2.5 w-full resize-y rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] px-3.5 py-3 text-sm leading-relaxed text-[#18181B] placeholder:text-[#71717A] focus:border-[#6D28D9] focus:bg-white focus:outline-none dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5] dark:placeholder:text-[#8A8A98] dark:focus:border-[#8B5CF6]"
                />
              </div>

              <div>
                <p className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
                  Try a starting brief
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {LAYOUT_EXAMPLE_PROMPTS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      disabled={isGeneratingLayout}
                      onClick={() => {
                        setPrompt(item.prompt);
                        setFormatId(item.formatId);
                        setLanguage(item.language);
                        setLayoutError(null);
                      }}
                      className="rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] px-2.5 py-1.5 text-left text-xs text-[#52525B] transition-studio hover:border-[#6D28D9]/50 hover:bg-white hover:text-[#18181B] disabled:opacity-50 dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#B4B4C0] dark:hover:border-[#8B5CF6]/50 dark:hover:text-[#F4F4F5]"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 border-t border-[#E4E4E8] pt-4 sm:grid-cols-3 dark:border-[#272732]">
                <label className="block">
                  <span className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
                    Platform &amp; Size
                  </span>
                  <select
                    value={formatId}
                    onChange={(e) => setFormatId(e.target.value as DesignFormatId | 'auto')}
                    disabled={isGeneratingLayout}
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
                    disabled={isGeneratingLayout}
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
                    disabled={isGeneratingLayout}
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

              {/* Customer Shop / Product / Model Photo Upload */}
              <div className="rounded-xl border border-[#E4E4E8] bg-[#FAFAFB] p-3.5 sm:p-4 dark:border-[#272732] dark:bg-[#1C1C24]">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                      Upload Your Photo (Shop, Product, or Model)
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
                      Your exact photo is placed directly into the hero design area without AI replacement. Supports Gallery &amp; Camera (JPG, PNG, WebP).
                    </p>
                  </div>
                  {!attachedPhoto ? (
                    <button
                      type="button"
                      disabled={isGeneratingLayout}
                      onClick={() => setPhotoModalMode('attach')}
                      className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-lg bg-[#18181B] px-4 text-xs font-medium text-white transition-studio hover:bg-[#27272A] disabled:opacity-50 dark:bg-[#F4F4F5] dark:text-[#18181B] dark:hover:bg-white"
                    >
                      <Upload className="h-3.5 w-3.5 shrink-0" />
                      <span>Upload Your Photo</span>
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <img
                        src={attachedPhoto.dataUrl}
                        alt={attachedPhoto.name}
                        className="h-11 w-11 shrink-0 rounded-lg border border-[#E4E4E8] object-cover dark:border-[#2E2E3B]"
                      />
                      <div className="min-w-0 max-w-[150px]">
                        <p className="truncate text-xs font-medium text-[#18181B] dark:text-[#F4F4F5]">
                          {attachedPhoto.name}
                        </p>
                        <p className="text-[10px] text-[#71717A] dark:text-[#8A8A98]">
                          {attachedPhoto.fitMode === 'cover' ? 'Fill Frame' : 'Fit Inside'}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isGeneratingLayout}
                        onClick={() => setPhotoModalMode('attach')}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#E4E4E8] bg-white px-2.5 text-[11px] font-medium text-[#18181B] hover:bg-[#F4F4F6] dark:border-[#2E2E3B] dark:bg-[#15151B] dark:text-[#F4F4F5]"
                      >
                        <Replace className="h-3 w-3" />
                        Change
                      </button>
                      <button
                        type="button"
                        disabled={isGeneratingLayout}
                        onClick={() => setAttachedPhoto(null)}
                        aria-label="Remove attached photo"
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E4E4E8] bg-white text-[#71717A] hover:text-[#DC2626] dark:border-[#2E2E3B] dark:bg-[#15151B]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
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

              {layoutError && (
                <div
                  role="alert"
                  className="flex flex-col gap-2.5 rounded-lg border border-red-200 bg-red-50/90 p-3.5 text-xs text-[#991B1B] dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <div className="space-y-0.5">
                      <p className="font-medium">Unable to generate design layout</p>
                      <p className="leading-relaxed">{layoutError.message}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {layoutError.code === 'AUTH_REQUIRED' && (
                      <button
                        type="button"
                        disabled={signingIn}
                        onClick={() => void signInWithGoogle()}
                        className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#6D28D9] px-3 text-xs font-medium text-white hover:bg-[#5B21B6]"
                      >
                        Sign in with Google
                      </button>
                    )}
                    {layoutError.code === 'FREE_QUOTA_EXCEEDED' && (
                      <button
                        type="button"
                        onClick={() => navigate('plans')}
                        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-red-300 bg-white px-3 text-xs font-medium text-[#991B1B] hover:bg-red-50 dark:border-red-800 dark:bg-[#1C1C24] dark:text-red-200"
                      >
                        View Plans &amp; Quota Reset
                      </button>
                    )}
                    {layoutError.retryable && (
                      <button
                        type="button"
                        onClick={() => void handleGenerateLayout()}
                        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-red-300 bg-white px-3 text-xs font-medium text-[#991B1B] hover:bg-red-50 dark:border-red-800 dark:bg-[#1C1C24] dark:text-red-200"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Retry
                      </button>
                    )}
                    {layoutError.code !== 'AUTH_REQUIRED' && (
                      <button
                        type="button"
                        onClick={() =>
                          openFeedbackModal({
                            category: 'ai_failure',
                            title: `AI Layout Generator failed (${layoutError.code || 'ERROR'})`,
                            message: layoutError.message,
                            pageContext: '/create',
                          })
                        }
                        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-red-300 bg-white px-3 text-xs font-medium text-[#991B1B] hover:bg-red-50 dark:border-red-800 dark:bg-[#1C1C24] dark:text-red-200"
                      >
                        Report Failed AI
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="text-[11px] text-[#71717A] dark:text-[#8A8A98]">
                  Creates editable canvas layers (text, shapes, colors) — opens in Design Editor.
                </p>
                <button
                  type="submit"
                  disabled={!authReady || isGeneratingLayout || prompt.trim().length < 3}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#6D28D9] px-5 text-sm font-medium text-white transition-studio hover:bg-[#5B21B6] disabled:opacity-50 whitespace-nowrap shrink-0 dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
                >
                  {!authReady ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Checking Sign-In...
                    </>
                  ) : isGeneratingLayout ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Generating Layout...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Generate Editable Layout
                    </>
                  )}
                </button>
              </div>
            </form>

            {aiPromptHistory.length > 0 && (
              <div className="rounded-xl border border-[#E4E4E8] bg-white p-5 dark:border-[#272732] dark:bg-[#15151B]">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[#71717A] dark:text-[#8A8A98]" />
                  <h2 className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                    Recent Layout Prompt History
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

          <aside className="lg:col-span-5">
            {generatedLayout ? (
              <div className="sticky top-20 space-y-5 rounded-xl border border-[#E4E4E8] bg-white p-5 dark:border-[#272732] dark:bg-[#15151B]">
                <div className="flex items-start justify-between gap-2 border-b border-[#E4E4E8] pb-3.5 dark:border-[#272732]">
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-[#6D28D9] dark:text-[#A78BFA]">
                      Saved to My Projects · Editable Canvas
                    </p>
                    <h2 className="mt-0.5 truncate font-display text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                      {generatedLayout.spec.title}
                    </h2>
                  </div>
                  <span className="shrink-0 font-mono-tabular text-[11px] text-[#71717A] dark:text-[#8A8A98]">
                    {generatedLayout.spec.width} × {generatedLayout.spec.height}
                  </span>
                </div>

                <div className="relative flex max-h-72 items-center justify-center overflow-hidden rounded-lg border border-[#E4E4E8] bg-[#F4F4F6] p-3 dark:border-[#272732] dark:bg-[#1C1C24]">
                  <img
                    src={generatedLayout.thumbnailDataUrl}
                    alt={`Preview of ${generatedLayout.spec.title}`}
                    className="max-h-64 w-auto rounded-xs object-contain shadow-xs"
                  />
                  {generatedLayout.insertedImageCount === 0 && (
                    <button
                      type="button"
                      disabled={isUpdatingPreviewPhoto}
                      onClick={() => setPhotoModalMode('inject')}
                      className="absolute inset-0 flex items-center justify-center bg-black/25 transition-studio hover:bg-black/35 disabled:opacity-60"
                    >
                      <span className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#6D28D9] px-4 text-xs font-semibold text-white shadow-lg dark:bg-[#7C3AED]">
                        <Camera className="h-4 w-4" />
                        Upload Your Photo
                      </span>
                    </button>
                  )}
                </div>

                {/* Transparent Hero Visual Image Status Banner */}
                {generatedLayout.imageGeneration &&
                  generatedLayout.imageGeneration.status === 'generated' && (
                    <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50/80 p-3 text-xs text-emerald-950 dark:border-emerald-900/50 dark:bg-emerald-950/35 dark:text-emerald-100">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <div className="space-y-0.5">
                        <p className="font-semibold">Real AI visual generated &amp; inserted</p>
                        <p className="text-[11px] opacity-90">
                          Generated with <span className="font-mono">{generatedLayout.imageGeneration.model}</span> and placed into the layout frame. You can replace, crop, or resize it in the editor.
                        </p>
                      </div>
                    </div>
                  )}

                {generatedLayout.imageGeneration &&
                  generatedLayout.imageGeneration.status === 'user_provided' && (
                    <div className="flex items-start gap-2 rounded-lg border border-[#DDD6FE] bg-[#F5F3FF]/80 p-3 text-xs text-[#4C1D95] dark:border-[#8B5CF6]/40 dark:bg-[#7C3AED]/15 dark:text-[#DDD6FE]">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                      <div className="space-y-0.5">
                        <p className="font-semibold">Your photo is placed in the hero frame</p>
                        <p className="text-[11px] opacity-90">
                          Cropped cleanly without distortion. Open in Design Editor to adjust crop, position, or typography.
                        </p>
                      </div>
                    </div>
                  )}

                {generatedLayout.imageGeneration &&
                  generatedLayout.imageGeneration.status === 'unavailable' && (
                    <div className="space-y-2.5 rounded-lg border border-amber-300 bg-amber-50/90 p-3 text-xs text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/35 dark:text-amber-100">
                      <div className="flex items-start gap-2">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <div className="space-y-1">
                          <p className="font-semibold">
                            {generatedLayout.imageGeneration.errorCode === 'BILLING_REQUIRED'
                              ? 'AI Hero Image Blocked by Free-Tier API Key'
                              : 'AI Hero Image Unavailable'}
                          </p>
                          <p className="text-[11px] leading-relaxed">
                            {generatedLayout.imageGeneration.errorMessage}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isUpdatingPreviewPhoto}
                        onClick={() => setPhotoModalMode('inject')}
                        className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#6D28D9] px-3 text-xs font-semibold text-white transition-studio hover:bg-[#5B21B6] disabled:opacity-50 dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
                      >
                        {isUpdatingPreviewPhoto ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Placing photo into frame...
                          </>
                        ) : (
                          <>
                            <Camera className="h-3.5 w-3.5" />
                            Upload Your Photo (Gallery or Camera)
                          </>
                        )}
                      </button>
                    </div>
                  )}

                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => openProjectInEditor(generatedLayout.projectId)}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#6D28D9] px-4 text-sm font-medium text-white transition-studio hover:bg-[#5B21B6] dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
                  >
                    Open in Design Editor
                    <ArrowRight className="h-4 w-4" />
                  </button>

                  {generatedLayout.insertedImageCount > 0 && (
                    <button
                      type="button"
                      disabled={isUpdatingPreviewPhoto}
                      onClick={() => setPhotoModalMode('inject')}
                      className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#E4E4E8] bg-white px-4 text-xs font-medium text-[#18181B] transition-studio hover:bg-[#F4F4F6] disabled:opacity-50 dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5] dark:hover:bg-[#24242F]"
                    >
                      <Replace className="h-3.5 w-3.5" />
                      Replace Hero Photo
                    </button>
                  )}
                </div>

                <div className="space-y-3 border-t border-[#E4E4E8] pt-4 text-xs dark:border-[#272732]">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                      AI Design Understanding
                    </h3>
                    <span className="inline-flex items-center gap-1 font-mono-tabular text-[11px] text-[#71717A] dark:text-[#8A8A98]">
                      <Layers className="h-3.5 w-3.5" />
                      {generatedLayout.spec.elements.length} layers
                    </span>
                  </div>

                  <dl className="space-y-2">
                    <div>
                      <dt className="text-[11px] text-[#71717A] dark:text-[#8A8A98]">Purpose</dt>
                      <dd className="text-[#18181B] dark:text-[#F4F4F5]">
                        {generatedLayout.spec.understanding.purpose}
                      </dd>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <dt className="text-[11px] text-[#71717A] dark:text-[#8A8A98]">Audience</dt>
                        <dd className="text-[#18181B] dark:text-[#F4F4F5]">
                          {generatedLayout.spec.understanding.targetAudience}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-[#71717A] dark:text-[#8A8A98]">
                          Language &amp; Style
                        </dt>
                        <dd className="text-[#18181B] dark:text-[#F4F4F5]">
                          {generatedLayout.spec.understanding.language} ·{' '}
                          {generatedLayout.spec.understanding.style}
                        </dd>
                      </div>
                    </div>
                    <div>
                      <dt className="text-[11px] text-[#71717A] dark:text-[#8A8A98]">Hierarchy</dt>
                      <dd className="leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
                        {generatedLayout.spec.understanding.hierarchyNotes}
                      </dd>
                    </div>
                    {generatedLayout.spec.understanding.colorPalette.length > 0 && (
                      <div>
                        <dt className="text-[11px] text-[#71717A] dark:text-[#8A8A98]">Palette</dt>
                        <dd className="mt-1.5 flex flex-wrap items-center gap-2">
                          {generatedLayout.spec.understanding.colorPalette
                            .slice(0, 6)
                            .map((hex, idx) => (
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
                <Wand2 className="h-5 w-5 text-[#6D28D9] dark:text-[#A78BFA]" />
                <h2 className="mt-3 font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                  Mode A · Editable Canvas Layout
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
                  Enter a design prompt to generate a structured multi-layer canvas with editable headlines, subtext, shapes, colors, and CTA buttons.
                </p>
                <ol className="mt-4 space-y-2 border-t border-[#E4E4E8] pt-4 text-xs text-[#52525B] dark:border-[#272732] dark:text-[#B4B4C0]">
                  <li>1. Gemini analyzes purpose, dimensions, language, and visual hierarchy.</li>
                  <li>2. PIXORA builds independent Fabric.js text, shape, and photo frame layers.</li>
                  <li>3. Open in the Design Editor to refine copy, swap images, or export PNG/JPG.</li>
                </ol>
              </div>
            )}
          </aside>
        </div>
      ) : (
        /* MODE B — DEFERRED (Requires Paid Image Generation API) */
        <div className="rounded-xl border border-[#E4E4E8] bg-white p-6 sm:p-8 dark:border-[#272732] dark:bg-[#15151B]">
          <div className="max-w-2xl space-y-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F5F3FF] text-[#6D28D9] dark:bg-[#7C3AED]/15 dark:text-[#C4B5FD]">
              <ImagePlus className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#6D28D9] dark:text-[#A78BFA]">
                Deferred for Future Release
              </p>
              <h2 className="mt-1 font-display text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                AI Image Generation is paused to keep PIXORA STUDIO free of paid image/video APIs
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
                Standalone AI image generation requires a billed external image API. Today you can build complete, real-photo advertisements in PIXORA using your own shop or product photos, local Background Remover, 24 editable visual starter templates, and Mode A AI Layout generation.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setAiGeneratorMode('layout')}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#6D28D9] px-4 text-xs font-medium text-white transition-studio hover:bg-[#5B21B6] dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
              >
                <Wand2 className="h-3.5 w-3.5" />
                Use Mode A · Editable AI Layout
              </button>
              <button
                type="button"
                onClick={() => navigate('bg-remover')}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#E4E4E8] bg-white px-4 text-xs font-medium text-[#18181B] transition-studio hover:bg-[#F4F4F6] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
              >
                Open Background Remover
              </button>
              <button
                type="button"
                onClick={() => navigate('templates')}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#E4E4E8] bg-white px-4 text-xs font-medium text-[#18181B] transition-studio hover:bg-[#F4F4F6] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
              >
                Browse 24 Visual Templates
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Customer Photo Upload Modal (Gallery + Camera + Preview + Fill/Fit) */}
      <CustomerPhotoUploadModal
        open={photoModalMode !== null}
        title={
          photoModalMode === 'inject'
            ? 'Upload Your Photo Into Design'
            : 'Upload Your Photo'
        }
        subtitle={
          photoModalMode === 'inject'
            ? 'Preview how your shop or product photo fits the hero frame before inserting. All text and shapes stay editable.'
            : 'Attach your exact shop, product, or model photo. AI will build the layout around your photo without replacing it.'
        }
        frameAspectRatio={(() => {
          if (photoModalMode === 'inject' && generatedLayout) {
            const heroEl = generatedLayout.spec.elements.find(
              (el) => el.kind === 'image-placeholder' || el.kind === 'image'
            );
            if (heroEl && heroEl.widthPct > 0 && heroEl.heightPct > 0) {
              return (
                (heroEl.widthPct * generatedLayout.spec.width) /
                (heroEl.heightPct * generatedLayout.spec.height)
              );
            }
          }
          return 0.85;
        })()}
        initialPhoto={photoModalMode === 'attach' ? attachedPhoto : null}
        initialFitMode={
          photoModalMode === 'attach' && attachedPhoto ? attachedPhoto.fitMode : 'cover'
        }
        confirmLabel={
          photoModalMode === 'inject' ? 'Place Photo in Design' : 'Use This Photo'
        }
        onClose={() => setPhotoModalMode(null)}
        onRemove={
          photoModalMode === 'attach' && attachedPhoto
            ? () => setAttachedPhoto(null)
            : undefined
        }
        onConfirm={async (selection) => {
          if (photoModalMode === 'inject') {
            await handleInjectPhotoIntoGeneratedLayout(selection);
          } else {
            handleAttachHeroPhotoSelection(selection);
          }
        }}
      />
    </div>
  );
}
