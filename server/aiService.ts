import { GoogleGenAI } from '@google/genai';
import { estimateGeminiCostUsd } from '../src/lib/saas/plans.ts';
import type {
  AIApiErrorPayload,
  AIContentLanguage,
  AIContentTone,
  AIContentWriterOutputs,
  AIContentWriterRequest,
  AIDesignElementSpec,
  AIDesignSpec,
  AIEditPlan,
  AIHealthStatus,
  AIImageAspectRatio,
  AIImageGenerationReport,
  AIQualityReport,
  AITokenUsage,
  EditDesignRequest,
  GenerateDesignRequest,
  GenerateImageRequest,
  QualityCheckRequest,
  SmartResizePlan,
  SmartResizeRequest,
  UploadDesignCheckRequest,
  UploadedDesignCheckReport,
} from '../src/types/ai.ts';

const DEFAULT_TEXT_MODEL = 'gemini-3.5-flash-lite';
const ALLOWED_TEXT_MODELS = new Set<string>(['gemini-3.5-flash-lite', 'gemini-4-hydrogen']);
const DEFAULT_IMAGE_MODEL = 'gemini-3.1-flash-lite-image';
const ALLOWED_IMAGE_MODELS = new Set<string>([
  'gemini-3.1-flash-lite-image',
  'gemini-nano-banana-3',
  'gemini-3-pro-image',
]);

const FORMAT_DIMENSIONS: Record<
  string,
  { formatId: AIDesignSpec['formatId']; label: string; width: number; height: number }
> = {
  'instagram-post': {
    formatId: 'instagram-post',
    label: 'Instagram Post',
    width: 1080,
    height: 1080,
  },
  'instagram-story': {
    formatId: 'instagram-story',
    label: 'Instagram Story',
    width: 1080,
    height: 1920,
  },
  'youtube-thumbnail': {
    formatId: 'youtube-thumbnail',
    label: 'YouTube Thumbnail',
    width: 1280,
    height: 720,
  },
  'facebook-post': {
    formatId: 'facebook-post',
    label: 'Facebook Post',
    width: 1200,
    height: 630,
  },
  poster: {
    formatId: 'poster',
    label: 'Poster',
    width: 1080,
    height: 1350,
  },
  flyer: {
    formatId: 'flyer',
    label: 'Flyer',
    width: 1275,
    height: 1650,
  },
  presentation: {
    formatId: 'presentation',
    label: 'Presentation',
    width: 1920,
    height: 1080,
  },
};

const IMAGE_ASPECT_DIMENSIONS: Record<
  AIImageAspectRatio,
  { width: number; height: number }
> = {
  '1:1': { width: 1080, height: 1080 },
  '4:5': { width: 1080, height: 1350 },
  '9:16': { width: 1080, height: 1920 },
  '16:9': { width: 1280, height: 720 },
  '4:3': { width: 1200, height: 900 },
  '3:4': { width: 1080, height: 1440 },
};

export class AIServiceError extends Error {
  status: number;
  payload: AIApiErrorPayload;

  constructor(status: number, payload: AIApiErrorPayload) {
    super(payload.error);
    this.name = 'AIServiceError';
    this.status = status;
    this.payload = payload;
  }
}

function sanitizeApiKey(raw: string | undefined): string {
  if (!raw) return '';
  let val = raw.trim();
  if (val.endsWith(',')) {
    val = val.slice(0, -1).trim();
  }
  if (
    (val.startsWith('"') && val.endsWith('"')) ||
    (val.startsWith("'") && val.endsWith("'"))
  ) {
    val = val.slice(1, -1).trim();
  }
  return val;
}

export function getConfiguredModelId(): string {
  const requested = (process.env.GEMINI_TEXT_MODEL || '').trim();
  if (requested && ALLOWED_TEXT_MODELS.has(requested)) {
    return requested;
  }
  return DEFAULT_TEXT_MODEL;
}

export function getConfiguredImageModelId(): string {
  const requested = (process.env.GEMINI_IMAGE_MODEL || '').trim();
  if (requested && ALLOWED_IMAGE_MODELS.has(requested)) {
    return requested;
  }
  return DEFAULT_IMAGE_MODEL;
}

export function isPaidAIMediaEnabled(): boolean {
  return (process.env.ENABLE_PAID_AI_MEDIA || '').trim().toLowerCase() === 'true';
}

export function getAIHealthStatus(): AIHealthStatus {
  const apiKey = sanitizeApiKey(process.env.GEMINI_API_KEY);
  const configured = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
  return {
    configured,
    model: getConfiguredModelId(),
    imageModel: getConfiguredImageModelId(),
    provider: 'Google Gemini',
  };
}

function getGeminiClient(): { ai: GoogleGenAI; model: string; imageModel: string } {
  const apiKey = sanitizeApiKey(process.env.GEMINI_API_KEY);
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new AIServiceError(503, {
      code: 'MISSING_API_KEY',
      error:
        'Gemini AI is not configured on the server yet. Add GEMINI_API_KEY in Settings > Secrets to enable AI design features.',
      retryable: false,
      model: getConfiguredModelId(),
    });
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  return {
    ai,
    model: getConfiguredModelId(),
    imageModel: getConfiguredImageModelId(),
  };
}

function classifyGeminiError(err: unknown, model: string): AIServiceError {
  if (err instanceof AIServiceError) return err;

  const rawMessage = err instanceof Error ? err.message : String(err ?? '');
  const statusMatch = rawMessage.match(/\b(400|401|402|403|404|429|500|502|503|504)\b/);
  const statusFromErr =
    typeof (err as { status?: number })?.status === 'number'
      ? (err as { status: number }).status
      : statusMatch
        ? Number.parseInt(statusMatch[1], 10)
        : 502;

  const upper = rawMessage.toUpperCase();

  // Detect explicit Free-Tier / Paid-Billing restriction (e.g. limit: 0 requests per day on Free Tier)
  if (
    upper.includes('LIMIT: 0') ||
    upper.includes('FREE TIER') ||
    upper.includes('UPGRADE YOUR TIER') ||
    upper.includes('BILLING') ||
    statusFromErr === 402
  ) {
    return new AIServiceError(402, {
      code: 'BILLING_REQUIRED',
      error: `Image model "${model}" returned HTTP 429 (limit: 0 on Free Tier). The configured GEMINI_API_KEY is on the Free Tier and does not permit Gemini image generation. Upgrade GEMINI_API_KEY in Settings > Secrets to a billing-enabled key to auto-generate AI photos, or upload your own product/model photo directly into the design frame.`,
      retryable: false,
      model,
    });
  }

  if (statusFromErr === 429 || upper.includes('RESOURCE_EXHAUSTED') || upper.includes('QUOTA') || upper.includes('RATE LIMIT')) {
    return new AIServiceError(429, {
      code: 'QUOTA_EXCEEDED',
      error:
        'AI request quota or rate limit was reached. Wait a moment and retry, or check your Gemini API quota in Settings > Secrets.',
      retryable: true,
      model,
    });
  }

  if (
    statusFromErr === 401 ||
    statusFromErr === 403 ||
    upper.includes('API_KEY_INVALID') ||
    upper.includes('PERMISSION_DENIED')
  ) {
    return new AIServiceError(403, {
      code: 'AUTH_ERROR',
      error:
        'The configured server Gemini API key was rejected or lacks permission. Please verify GEMINI_API_KEY in Settings > Secrets.',
      retryable: false,
      model,
    });
  }

  if (statusFromErr === 404 || upper.includes('NOT_FOUND')) {
    return new AIServiceError(503, {
      code: 'MODEL_UNAVAILABLE',
      error: `The configured AI model (${model}) is currently unavailable. Please check the model availability and try again.`,
      retryable: false,
      model,
    });
  }

  if (
    upper.includes('FETCH FAILED') ||
    upper.includes('ECONNREFUSED') ||
    upper.includes('ENOTFOUND') ||
    upper.includes('TIMED OUT') ||
    upper.includes('NETWORK')
  ) {
    return new AIServiceError(502, {
      code: 'NETWORK_ERROR',
      error: 'Could not reach the Gemini AI service due to a network issue. Please retry.',
      retryable: true,
      model,
    });
  }

  return new AIServiceError(statusFromErr >= 400 && statusFromErr < 600 ? statusFromErr : 502, {
    code: 'UPSTREAM_ERROR',
    error: 'The AI service returned an unexpected error. Please retry your request.',
    retryable: true,
    model,
  });
}

function extractInteractionUsage(interaction: unknown): AITokenUsage {
  const usage = (interaction as {
    usage?: {
      total_input_tokens?: number;
      total_output_tokens?: number;
      total_tokens?: number;
      total_thought_tokens?: number;
    };
  })?.usage;

  const promptTokens = Number(usage?.total_input_tokens ?? 0);
  const candidatesTokens = Number(usage?.total_output_tokens ?? 0);
  const totalTokens = Number(usage?.total_tokens ?? promptTokens + candidatesTokens);

  return {
    promptTokens,
    candidatesTokens,
    totalTokens,
    estimatedCostUsd: estimateGeminiCostUsd(promptTokens, candidatesTokens),
  };
}

function stripJsonCodeFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  return trimmed;
}

async function generateStructuredJson<T>(params: {
  systemInstruction: string;
  prompt: string;
  responseSchema: Record<string, unknown>;
  thinkingLevel?: 'minimal' | 'low' | 'medium' | 'high';
}): Promise<{ data: T; model: string; tokenUsage: AITokenUsage }> {
  const { ai, model } = getGeminiClient();

  let lastErr: unknown = null;
  const maxAttempts = 2;

  const requestedLevel = params.thinkingLevel ?? 'minimal';
  // gemini-4-hydrogen does not support 'minimal'; clamp to 'low' when overridden
  const effectiveThinkingLevel =
    model === 'gemini-4-hydrogen' && requestedLevel === 'minimal' ? 'low' : requestedLevel;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const interaction = await ai.interactions.create({
        model,
        input: params.prompt,
        system_instruction: params.systemInstruction,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: params.responseSchema,
        },
        generation_config: {
          thinking_level: effectiveThinkingLevel,
        },
        store: false,
      });

      const rawText = stripJsonCodeFences(String(interaction.output_text ?? ''));
      if (!rawText) {
        throw new AIServiceError(502, {
          code: 'INVALID_AI_RESPONSE',
          error: 'AI returned an empty response. Please try again.',
          retryable: true,
          model,
        });
      }

      const tokenUsage = extractInteractionUsage(interaction);
      const parsed = JSON.parse(rawText) as T;
      return { data: parsed, model, tokenUsage };
    } catch (err) {
      lastErr = err;
      const classified = classifyGeminiError(err, model);
      const shouldRetry =
        attempt < maxAttempts &&
        classified.payload.retryable &&
        classified.payload.code !== 'QUOTA_EXCEEDED' &&
        classified.payload.code !== 'BILLING_REQUIRED';

      if (!shouldRetry) {
        throw classified;
      }

      await new Promise((resolve) => setTimeout(resolve, 750 * attempt));
    }
  }

  throw classifyGeminiError(lastErr, model);
}

/**
 * Mode B — Real AI Image Generation using Gemini image model via Interactions API.
 * Never returns fake images or silently switches to unauthorized paid providers.
 */
export async function generateAIImage(req: GenerateImageRequest): Promise<{
  imageDataUrl: string;
  mimeType: string;
  aspectRatio: AIImageAspectRatio;
  width: number;
  height: number;
  model: string;
  prompt: string;
  tokenUsage: AITokenUsage;
}> {
  if (!isPaidAIMediaEnabled()) {
    throw new AIServiceError(503, {
      code: 'PAID_MEDIA_DISABLED',
      error:
        'Paid AI image and video generation are disabled during the zero-budget beta. Upload your own shop or product photo directly into the design instead.',
      retryable: false,
      model: getConfiguredImageModelId(),
    });
  }

  const promptText = (req.prompt || '').trim();
  if (!promptText || promptText.length < 3) {
    throw new AIServiceError(400, {
      code: 'INVALID_INPUT',
      error: 'Please enter a short visual description of the image you want to generate.',
      retryable: false,
    });
  }
  if (promptText.length > 1000) {
    throw new AIServiceError(400, {
      code: 'INVALID_INPUT',
      error: 'Image prompt must be under 1000 characters.',
      retryable: false,
    });
  }

  const aspectRatio: AIImageAspectRatio =
    req.aspectRatio && req.aspectRatio in IMAGE_ASPECT_DIMENSIONS
      ? req.aspectRatio
      : '1:1';
  const dims = IMAGE_ASPECT_DIMENSIONS[aspectRatio];

  const { ai, imageModel } = getGeminiClient();

  try {
    const interaction = await ai.interactions.create({
      model: imageModel,
      input: promptText,
      response_modalities: ['image'],
      generation_config: {
        image_config: {
          aspect_ratio: aspectRatio,
        },
      },
      store: false,
    });

    const typedInteraction = interaction as unknown as {
      outputs?: Array<{ type?: string; data?: string; mime_type?: string }>;
      output_image?: { data?: string; mime_type?: string };
    };
    const outputImage =
      typedInteraction.outputs?.find((o) => o.type === 'image' && o.data) ??
      typedInteraction.output_image;

    if (!outputImage?.data) {
      throw new AIServiceError(502, {
        code: 'INVALID_AI_RESPONSE',
        error:
          'The image generation model did not return image data for this prompt. Try refining your description.',
        retryable: true,
        model: imageModel,
      });
    }

    const mimeType = outputImage.mime_type || 'image/png';
    const imageDataUrl = `data:${mimeType};base64,${outputImage.data}`;
    const tokenUsage = extractInteractionUsage(interaction);

    return {
      imageDataUrl,
      mimeType,
      aspectRatio,
      width: dims.width,
      height: dims.height,
      model: imageModel,
      prompt: promptText,
      tokenUsage,
    };
  } catch (err) {
    throw classifyGeminiError(err, imageModel);
  }
}

const BACKGROUND_SCHEMA = {
  type: 'object',
  properties: {
    type: { type: 'string', description: 'Either "solid" or "gradient"' },
    color: { type: 'string', description: 'Primary hex color like #FFFFFF or #18181B' },
    gradientStart: { type: 'string', description: 'Gradient start hex color' },
    gradientEnd: { type: 'string', description: 'Gradient end hex color' },
    gradientAngle: { type: 'number', description: 'Angle in degrees 0-360' },
  },
  required: ['type', 'color'],
};

const ELEMENT_SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'string', description: 'Short unique layer id like el_headline or el_hero_photo' },
    name: { type: 'string', description: 'Human-readable layer name' },
    kind: {
      type: 'string',
      description:
        'One of: text, rect, rounded-rect, gradient-rect, circle, line, triangle, pill, image-placeholder',
    },
    role: {
      type: 'string',
      description:
        'One of: kicker, headline, subheadline, body, cta-bg, cta-text, badge, offer-badge, brand-mark, accent, divider, card, scrim, hero-image, image-placeholder, logo-placeholder',
    },
    leftPct: { type: 'number', description: 'Left X position as 0-100 percentage of canvas width' },
    topPct: { type: 'number', description: 'Top Y position as 0-100 percentage of canvas height' },
    widthPct: { type: 'number', description: 'Width as 2-100 percentage of canvas width' },
    heightPct: { type: 'number', description: 'Height as 1-100 percentage of canvas height' },
    text: { type: 'string', description: 'Exact readable text copy when kind is text' },
    fontFamily: {
      type: 'string',
      description:
        'Allowed fonts: Plus Jakarta Sans, DM Sans, Playfair Display, Manrope, Outfit, Lora, Noto Sans Devanagari',
    },
    fontSize: { type: 'number', description: 'Font size in canvas pixels (18 to 140)' },
    fontWeight: { type: 'string', description: '400, 500, 600, 700, or 800' },
    fontStyle: { type: 'string', description: 'normal or italic' },
    textAlign: { type: 'string', description: 'left, center, or right' },
    charSpacing: { type: 'number', description: 'Fabric charSpacing 0-240' },
    lineHeight: { type: 'number', description: 'Line height 1.05-1.5' },
    textBackgroundColor: { type: 'string', description: 'Optional hex highlight behind text or empty string' },
    fill: { type: 'string', description: 'Hex fill color #RRGGBB' },
    stroke: { type: 'string', description: 'Optional hex border color #RRGGBB' },
    strokeWidth: { type: 'number', description: 'Border width in px (0-12)' },
    opacity: { type: 'number', description: 'Opacity 0.08 to 1.0' },
    borderRadius: { type: 'number', description: 'Corner radius in px for rect/rounded-rect/image-placeholder' },
    angle: { type: 'number', description: 'Rotation angle in degrees, usually 0' },
    gradientStart: {
      type: 'string',
      description: 'Start hex color #RRGGBB when kind is gradient-rect',
    },
    gradientEnd: {
      type: 'string',
      description: 'End hex color #RRGGBB when kind is gradient-rect',
    },
    gradientAngle: {
      type: 'number',
      description: 'Gradient angle in degrees (0=left->right, 90=top->bottom, 180=right->left)',
    },
    gradientStartOpacity: {
      type: 'number',
      description: 'Opacity 0..1 at gradientStart (e.g. 0.92 for contrast scrim behind text)',
    },
    gradientEndOpacity: {
      type: 'number',
      description: 'Opacity 0..1 at gradientEnd (e.g. 0.0 for smooth fade into photo)',
    },
    imagePrompt: {
      type: 'string',
      description:
        'REQUIRED for image-placeholder layers: rich photorealistic studio art-direction prompt describing the model/product/scene, lighting, palette, composition, and ending with "no text, no watermark, no typography"',
    },
    imageAspectRatio: {
      type: 'string',
      description: 'Best matching ratio for image-placeholder: 1:1, 4:5, 3:4, 9:16, 16:9, or 4:3',
    },
    imageFit: {
      type: 'string',
      description: 'cover (default for editorial/hero photos) or contain',
    },
    placeholderHint: {
      type: 'string',
      description: 'Short label for image-placeholder describing what photo belongs in this frame',
    },
  },
  required: ['id', 'name', 'kind', 'leftPct', 'topPct', 'widthPct', 'heightPct', 'fill'],
};

const EDIT_PLAN_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string', description: 'Short plain-language summary of edits applied' },
    backgroundUpdate: {
      ...BACKGROUND_SCHEMA,
      nullable: true,
    },
    elementUpdates: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          targetId: { type: 'string', description: 'Exact existing layer id from canvas.layers' },
          text: { type: 'string' },
          fontFamily: { type: 'string' },
          fontSize: { type: 'number' },
          fontWeight: { type: 'string' },
          fontStyle: { type: 'string' },
          textAlign: { type: 'string' },
          fill: { type: 'string' },
          stroke: { type: 'string' },
          strokeWidth: { type: 'number' },
          opacity: { type: 'number' },
          leftPct: { type: 'number' },
          topPct: { type: 'number' },
          widthPct: { type: 'number' },
          heightPct: { type: 'number' },
          angle: { type: 'number' },
          charSpacing: { type: 'number' },
          textBackgroundColor: { type: 'string' },
        },
        required: ['targetId'],
      },
    },
    addElements: {
      type: 'array',
      items: ELEMENT_SCHEMA,
    },
    removeIds: {
      type: 'array',
      items: { type: 'string' },
    },
  },
  required: ['summary', 'elementUpdates'],
};

function resolveRequestedFormat(input: GenerateDesignRequest): {
  forced: boolean;
  formatId: AIDesignSpec['formatId'];
  label: string;
  width: number;
  height: number;
} {
  if (input.formatId && input.formatId !== 'auto') {
    if (input.formatId === 'custom' && input.width && input.height) {
      return {
        forced: true,
        formatId: 'custom',
        label: 'Custom Size',
        width: Math.max(100, Math.min(8000, Math.round(input.width))),
        height: Math.max(100, Math.min(8000, Math.round(input.height))),
      };
    }
    const preset = FORMAT_DIMENSIONS[input.formatId];
    if (preset) {
      return { forced: true, ...preset };
    }
  }

  return {
    forced: false,
    formatId: 'instagram-post',
    label: 'Instagram Post',
    width: 1080,
    height: 1080,
  };
}

export async function generateAIDesignSpec(
  req: GenerateDesignRequest
): Promise<{ spec: AIDesignSpec; model: string; tokenUsage: AITokenUsage }> {
  const promptText = (req.prompt || '').trim();
  if (!promptText || promptText.length < 3) {
    throw new AIServiceError(400, {
      code: 'INVALID_INPUT',
      error: 'Please enter a short description of the design you want to create.',
      retryable: false,
    });
  }
  if (promptText.length > 1200) {
    throw new AIServiceError(400, {
      code: 'INVALID_INPUT',
      error: 'Prompt is too long. Please keep it under 1200 characters.',
      retryable: false,
    });
  }

  const fmt = resolveRequestedFormat(req);
  const brandInstruction = req.brandKit
    ? `User Brand Kit (respect when tasteful): Brand Name="${req.brandKit.brandName || ''}", Primary=${req.brandKit.primaryColor || ''}, Secondary=${req.brandKit.secondaryColor || ''}, HeadingFont="${req.brandKit.headingFont || ''}", BodyFont="${req.brandKit.bodyFont || ''}".`
    : 'No custom brand kit forced; choose a refined, cohesive color palette suited to the topic.';

  const formatInstruction = fmt.forced
    ? `MUST use exact formatId="${fmt.formatId}", formatLabel="${fmt.label}", width=${fmt.width}, height=${fmt.height}.`
    : `Auto-detect the best format from the prompt using one of: instagram-post (1080x1080), instagram-story (1080x1920), youtube-thumbnail (1280x720), facebook-post (1200x630), poster (1080x1350), flyer (1275x1650), presentation (1920x1080).`;

  const languageInstruction =
    req.language && req.language !== 'auto'
      ? `Target language: ${req.language}. Write all user-facing copy cleanly in that language.`
      : `Detect the language from the user prompt (English, Hindi, Hinglish, Marathi, or regional Indian language). If Hindi/Marathi/Devanagari is requested or implied, write natural, grammatically correct Devanagari Unicode text and set fontFamily to "Noto Sans Devanagari". Never output garbled or broken characters.`;

  const styleInstruction =
    req.style && req.style !== 'auto'
      ? `Visual direction: ${req.style}.`
      : 'Choose a crisp, modern, agency-grade visual hierarchy with strong contrast and generous breathing room.';

  const visualSlotDirective = req.userProvidedImage
    ? 'The user has ALREADY attached their own product/model photo! You MUST include ONE prominent hero "image-placeholder" layer (role: "hero-image") framed cleanly in the layout so their photo fills it automatically with zero text collisions.'
    : 'Analyze whether this design needs a real fashion model, product, food dish, portrait, gadget, or photography scene. Whenever a visual subject is mentioned OR improves an advertisement/poster/thumbnail, include ONE prominent, editorial-grade "image-placeholder" layer (role: "hero-image") AND populate a rich photorealistic "imagePrompt" + matching "imageAspectRatio" so PIXORA can automatically generate and insert the real image into that exact frame!';

  const systemInstruction = `You are PIXORA STUDIO's Executive Creative Director and Commercial Advertising Layout Architect.
Your job is to convert a user's creative idea into an agency-grade, visually complete, 100% editable advertisement rendered onto a Fabric.js canvas.

COMMERCIAL ADVERTISEMENT CRAFT RULES:
1. Build 9 to 15 clean, purposeful layers ordered strictly BACK-TO-FRONT:
   - Subtle backdrop framing borders / decorative geometric accents or brand rule lines first
   - Hero visual frame ("image-placeholder", role: "hero-image") positioned cleanly (either an editorial split column e.g. right 46-50% of canvas OR upper/full-bleed hero zone)
   - If text overlaps any portion of a full-bleed photo, ALWAYS insert a "gradient-rect" contrast scrim layer (role: "scrim", e.g., gradientStartOpacity: 0.94 -> gradientEndOpacity: 0.0) directly ABOVE the photo and BELOW the text so text is 100% legible!
   - Brand lockup / wordmark (role: "brand-mark"), hairline gold/accent divider, campaign kicker / timing ("THIS WEEKEND"), hero offer / headline ("FLAT 40% OFF"), supporting tagline/subheadline, offer badge if relevant, and a crisp CTA button pair ("cta-bg" rounded-rect/pill + "cta-text" centered cleanly inside it).
2. COPY FIDELITY: Include EVERY brand name, discount/offer, date/urgency phrase, and CTA button text explicitly mentioned in the user's prompt. Never drop or misspell requested text.
3. ZERO OVERLAPS & CLEAN MARGINS:
   - Coordinates are 0..100 percentages of canvas width/height where (leftPct, topPct) is the TOP-LEFT corner.
   - Keep all text strictly inside 6..94% horizontally and 6..94% vertically.
   - Calculate vertical spacing mathematically so NO two text layers ever collide! Leave at least 3-5% breathing gap between stacked text blocks.
   - For split-screen fashion/product ads (ideal for square 1080x1080 or portrait 1080x1350): place the complete typography stack cleanly on the left column (leftPct: 6..47%, widthPct: 40..42%) and the framed hero photograph cleanly on the right column (leftPct: 51, topPct: 7, widthPct: 43, heightPct: 86, borderRadius: 20, subtle gold/accent border strokeWidth: 2), OR place an editorial portrait on the top/right with a smooth directional gradient-rect scrim.
4. LUXURY TYPOGRAPHY & COLOR HARMONY:
   - Allowed fontFamily values ONLY: "Plus Jakarta Sans", "DM Sans", "Playfair Display", "Manrope", "Outfit", "Lora", "Noto Sans Devanagari".
   - Pair editorial serif ("Playfair Display" or "Lora") for luxury/fashion/festive brand names & headlines with crisp geometric sans ("Plus Jakarta Sans" or "DM Sans", uppercase wide charSpacing 120-200) for kickers, urgency tags, and CTAs.
   - Use rich, authentic color palettes matching the prompt (e.g., for maroon & gold festive fashion: deep royal maroon gradient #3A0714 -> #5C0F22, champagne gold #E6C165 / #D4AF37, warm ivory #FFF8EE, crisp dark maroon text #2A0610 on gold CTA buttons).
   - Contrast MUST pass WCAG AA (>= 4.5:1 for body/CTA text, >= 3:1 for large display headlines).
5. CTA BUTTON PRECISION:
   - Place a "pill" or "rounded-rect" layer (role: "cta-bg", heightPct: 7..9%) immediately followed by a "text" layer (role: "cta-text", textAlign: "center", fontWeight: "700") positioned vertically centered inside the button (topPct = ctaBg.topPct + ~2%, same leftPct & widthPct).
6. REAL IMAGE ART DIRECTION ("imagePrompt"):
   - Whenever emitting an "image-placeholder" layer, ALWAYS write a vivid, commercial-studio "imagePrompt" (30-60 words) specifying: exact subject/model/product, clothing/materials, color palette harmonizing with the ad background, studio key/rim lighting, framing (e.g. three-quarter portrait with breathing room), and ending with "editorial commercial photography, ultra crisp, no text, no logos, no watermark".
   - Set "imageAspectRatio" to closely match the slot's pixel ratio ("3:4" or "4:5" for tall portrait frames, "1:1" for square, "16:9" for wide banners, "9:16" for full vertical stories).
7. HINDI / DEVANAGARI RULE: For ANY Hindi, Marathi, or Devanagari text, ALWAYS set fontFamily to "Noto Sans Devanagari", add +4px to fontSize, and set lineHeight to 1.28.
8. Strict 6-digit #RRGGBB hex colors only. Never output "Lorem ipsum".`;

  const userPrompt = `User Request: "${promptText}"
${formatInstruction}
${languageInstruction}
${styleInstruction}
${brandInstruction}
Visual Image Direction: ${visualSlotDirective}

Return the complete structured JSON advertisement specification.`;

  const responseSchema = {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'Short clean project title (2-6 words)' },
      formatId: {
        type: 'string',
        description:
          'One of: instagram-post, instagram-story, youtube-thumbnail, facebook-post, poster, flyer, presentation, custom',
      },
      formatLabel: { type: 'string' },
      width: { type: 'integer' },
      height: { type: 'integer' },
      understanding: {
        type: 'object',
        properties: {
          purpose: { type: 'string' },
          targetAudience: { type: 'string' },
          platform: { type: 'string' },
          language: { type: 'string' },
          style: { type: 'string' },
          hierarchyNotes: { type: 'string' },
          colorPalette: {
            type: 'array',
            items: { type: 'string' },
          },
        },
        required: [
          'purpose',
          'targetAudience',
          'platform',
          'language',
          'style',
          'hierarchyNotes',
          'colorPalette',
        ],
      },
      background: BACKGROUND_SCHEMA,
      elements: {
        type: 'array',
        items: ELEMENT_SCHEMA,
      },
    },
    required: ['title', 'formatId', 'formatLabel', 'width', 'height', 'understanding', 'background', 'elements'],
  };

  const { data, model, tokenUsage } = await generateStructuredJson<AIDesignSpec>({
    systemInstruction,
    prompt: userPrompt,
    responseSchema,
    thinkingLevel: 'minimal',
  });

  if (fmt.forced) {
    data.formatId = fmt.formatId;
    data.formatLabel = fmt.label;
    data.width = fmt.width;
    data.height = fmt.height;
  } else {
    const matched = FORMAT_DIMENSIONS[data.formatId];
    if (matched) {
      data.formatId = matched.formatId;
      data.formatLabel = matched.label;
      data.width = matched.width;
      data.height = matched.height;
    } else {
      data.formatId = 'instagram-post';
      data.formatLabel = 'Instagram Post';
      data.width = 1080;
      data.height = 1080;
    }
  }

  if (!Array.isArray(data.elements) || data.elements.length === 0) {
    throw new AIServiceError(502, {
      code: 'INVALID_AI_RESPONSE',
      error: 'AI did not return any editable design layers. Please retry with a clearer prompt.',
      retryable: true,
      model,
    });
  }

  return { spec: data, model, tokenUsage };
}

function pickClosestAspectRatio(slotPixelW: number, slotPixelH: number): AIImageAspectRatio {
  const ratio = slotPixelW / Math.max(1, slotPixelH);
  const candidates: Array<{ key: AIImageAspectRatio; value: number }> = [
    { key: '1:1', value: 1 },
    { key: '4:5', value: 4 / 5 },
    { key: '3:4', value: 3 / 4 },
    { key: '9:16', value: 9 / 16 },
    { key: '4:3', value: 4 / 3 },
    { key: '16:9', value: 16 / 9 },
  ];
  let best = candidates[0];
  let bestDiff = Math.abs(ratio - best.value);
  for (const c of candidates.slice(1)) {
    const diff = Math.abs(ratio - c.value);
    if (diff < bestDiff) {
      best = c;
      bestDiff = diff;
    }
  }
  return best.key;
}

function resolveSlotAspectRatio(
  slot: AIDesignElementSpec,
  canvasWidth: number,
  canvasHeight: number
): AIImageAspectRatio {
  if (slot.imageAspectRatio && slot.imageAspectRatio in IMAGE_ASPECT_DIMENSIONS) {
    return slot.imageAspectRatio;
  }
  const slotW = ((slot.widthPct || 45) / 100) * canvasWidth;
  const slotH = ((slot.heightPct || 60) / 100) * canvasHeight;
  return pickClosestAspectRatio(slotW, slotH);
}

/**
 * Full AI Visual Design Engine pipeline:
 * 1. Generates an editable, agency-grade advertisement layout with art-directed image prompt(s).
 * 2. When the layout calls for a visual subject (model/product/scene) and the user has not
 *    attached their own photo, automatically invokes Gemini Image Generation (`generateAIImage`)
 *    and embeds the real generated image directly into the slot (`kind: 'image'`).
 * 3. If the image API is restricted (e.g. Free Tier 0 req/day billing limit), never fakes an image:
 *    keeps the editable photo frame intact and returns the exact honest upstream reason.
 */
export async function generateVisualDesignWithImages(
  req: GenerateDesignRequest
): Promise<{
  spec: AIDesignSpec;
  model: string;
  imageGeneration: AIImageGenerationReport;
  tokenUsage: AITokenUsage;
}> {
  const layoutResult = await generateAIDesignSpec(req);
  const { spec, model } = layoutResult;
  const combinedUsage: AITokenUsage = { ...layoutResult.tokenUsage };

  const imageSlots = spec.elements.filter((el) => el.kind === 'image-placeholder');

  // If user attached their own photo and the model omitted a slot, ensure a clean hero frame exists
  if (req.userProvidedImage && imageSlots.length === 0) {
    const injectedSlot: AIDesignElementSpec = {
      id: 'el_user_hero_photo',
      name: 'Hero Photo',
      kind: 'image-placeholder',
      role: 'hero-image',
      leftPct: 52,
      topPct: 10,
      widthPct: 42,
      heightPct: 80,
      fill: '#27272A',
      stroke: '#D4AF37',
      strokeWidth: 2,
      borderRadius: 20,
      imageFit: 'cover',
      placeholderHint: 'Your uploaded product or model photo',
    };
    spec.elements.unshift(injectedSlot);
    imageSlots.push(injectedSlot);
  }

  if (imageSlots.length === 0) {
    return {
      spec,
      model,
      imageGeneration: {
        requested: false,
        attempted: false,
        status: 'not_needed',
        count: 0,
      },
      tokenUsage: combinedUsage,
    };
  }

  const targetElementIds = imageSlots.map((slot) => slot.id);
  const imagePrompts = imageSlots
    .map((slot) => (slot.imagePrompt || slot.placeholderHint || '').trim())
    .filter(Boolean);

  if (req.userProvidedImage) {
    return {
      spec,
      model,
      imageGeneration: {
        requested: true,
        attempted: false,
        status: 'user_provided',
        count: 0,
        targetElementIds,
        imagePrompts,
      },
      tokenUsage: combinedUsage,
    };
  }

  if (!isPaidAIMediaEnabled() || req.autoGenerateImages === false) {
    return {
      spec,
      model,
      imageGeneration: {
        requested: true,
        attempted: false,
        status: 'unavailable',
        count: 0,
        targetElementIds,
        imagePrompts,
        errorCode: !isPaidAIMediaEnabled() ? 'BILLING_REQUIRED' : undefined,
        errorMessage: !isPaidAIMediaEnabled()
          ? 'AI image generation is disabled during the zero-budget beta to keep operating costs at ₹0. Upload your own shop or product photo into this frame.'
          : 'Automatic AI image generation was turned off for this request.',
      },
      tokenUsage: combinedUsage,
    };
  }

  // Generate the primary hero visual slot via the configured Gemini image model
  const primarySlot = imageSlots[0];
  const visualPrompt =
    (primarySlot.imagePrompt || '').trim() ||
    `${primarySlot.placeholderHint || spec.title}, commercial editorial studio photography matching ${spec.understanding.colorPalette.join(', ')} palette, clean lighting, no text, no watermark`;
  const aspectRatio = resolveSlotAspectRatio(primarySlot, spec.width, spec.height);

  try {
    const generatedImg = await generateAIImage({
      prompt: visualPrompt,
      aspectRatio,
    });

    primarySlot.kind = 'image';
    primarySlot.role = 'hero-image';
    primarySlot.imageDataUrl = generatedImg.imageDataUrl;
    primarySlot.imageFit = primarySlot.imageFit || 'cover';
    primarySlot.imageAspectRatio = aspectRatio;

    combinedUsage.promptTokens += generatedImg.tokenUsage.promptTokens;
    combinedUsage.candidatesTokens += generatedImg.tokenUsage.candidatesTokens;
    combinedUsage.totalTokens += generatedImg.tokenUsage.totalTokens;
    combinedUsage.estimatedCostUsd = Number(
      (combinedUsage.estimatedCostUsd + generatedImg.tokenUsage.estimatedCostUsd).toFixed(6)
    );

    return {
      spec,
      model,
      imageGeneration: {
        requested: true,
        attempted: true,
        status: 'generated',
        model: generatedImg.model,
        count: 1,
        targetElementIds: [primarySlot.id],
        imagePrompts: [visualPrompt],
      },
      tokenUsage: combinedUsage,
    };
  } catch (err) {
    const classified =
      err instanceof AIServiceError ? err : classifyGeminiError(err, getConfiguredImageModelId());

    return {
      spec,
      model,
      imageGeneration: {
        requested: true,
        attempted: true,
        status: 'unavailable',
        model: classified.payload.model || getConfiguredImageModelId(),
        count: 0,
        targetElementIds: [primarySlot.id],
        imagePrompts: [visualPrompt],
        errorCode: classified.payload.code,
        errorMessage: classified.payload.error,
      },
      tokenUsage: combinedUsage,
    };
  }
}

export async function generateAIEditPlan(
  req: EditDesignRequest
): Promise<{ plan: AIEditPlan; model: string; tokenUsage: AITokenUsage }> {
  const command = (req.command || '').trim();
  if (!command || command.length < 2) {
    throw new AIServiceError(400, {
      code: 'INVALID_INPUT',
      error: 'Please enter an edit command for your design.',
      retryable: false,
    });
  }
  if (command.length > 800) {
    throw new AIServiceError(400, {
      code: 'INVALID_INPUT',
      error: 'Edit command must be under 800 characters.',
      retryable: false,
    });
  }
  if (!req.canvas || !Array.isArray(req.canvas.layers)) {
    throw new AIServiceError(400, {
      code: 'INVALID_INPUT',
      error: 'Canvas state is missing.',
      retryable: false,
    });
  }

  const systemInstruction = `You are PIXORA STUDIO's "Talk to Your Design" AI Editor.
You receive the user's natural-language command and the exact current layers of their Fabric.js canvas.
Return a precise JSON edit plan that modifies ONLY the layers needed to fulfill the user's request while preserving everything else untouched.

RULES:
1. Reference existing layers strictly by their exact "id" in "elementUpdates[].targetId" or "removeIds[]". Never invent targetIds.
2. Skip modifying locked layers (locked: true) unless there is no alternative.
3. For background color/gradient requests (e.g. "Change background to dark blue"), set "backgroundUpdate" AND ALSO update text fill colors in "elementUpdates" if contrast would become unreadable!
4. For translation commands (e.g. "Translate all text into Hindi"), translate EVERY text layer's "text" naturally into accurate Devanagari Hindi, set "fontFamily": "Noto Sans Devanagari", and keep layout positions intact.
5. For positioning commands (e.g. "Move the logo to the top-right"), update leftPct and topPct cleanly within safe margins (e.g. leftPct: 78, topPct: 6).
6. For "Make it look more premium" or "Make layout cleaner", refine typography hierarchy, spacing, alignment, subtle palette harmony, and contrast across existing layers without deleting the user's content.
7. Only populate "removeIds" if the user explicitly asks to remove/delete something.
8. Only populate "addElements" if the user asks to add a new element (e.g. badge, CTA, subtitle, divider).
9. Use strictly 6-digit #RRGGBB hex colors. Keep coordinates inside 4..96%.`;

  const compactCanvas = {
    width: req.canvas.width,
    height: req.canvas.height,
    formatLabel: req.canvas.formatLabel,
    background: req.canvas.background,
    layers: req.canvas.layers.slice(0, 60),
  };

  const userPrompt = `User Command: "${command}"
Workspace Language Hint: ${req.languageHint || 'en-US'}

Current Canvas JSON:
${JSON.stringify(compactCanvas, null, 2)}

Return the exact AIEditPlan JSON to apply directly to this canvas.`;

  const { data, model, tokenUsage } = await generateStructuredJson<AIEditPlan>({
    systemInstruction,
    prompt: userPrompt,
    responseSchema: EDIT_PLAN_SCHEMA,
    thinkingLevel: 'minimal',
  });

  if (!Array.isArray(data.elementUpdates)) {
    data.elementUpdates = [];
  }

  return { plan: data, model, tokenUsage };
}

export async function runAIQualityCheck(
  req: QualityCheckRequest
): Promise<{ report: AIQualityReport; model: string; tokenUsage: AITokenUsage }> {
  if (!req.canvas || !Array.isArray(req.canvas.layers)) {
    throw new AIServiceError(400, {
      code: 'INVALID_INPUT',
      error: 'Canvas state is required for quality analysis.',
      retryable: false,
    });
  }

  const systemInstruction = `You are PIXORA STUDIO's AI Design Quality Checker.
Audit the user's actual canvas layout using BOTH the exact layer coordinates/styles AND the pre-computed local geometry/contrast measurements.

Evaluate all 8 categories honestly (scores 0 to 100):
- readability
- contrast
- alignment
- spacing
- hierarchy
- typography
- overlap
- balance

RULES:
1. Be honest and constructive. Never give a fake 100/100 if there are contrast failures, overlapping text, tiny fonts, edge clipping, or weak hierarchy.
2. Return 2 to 6 concrete, practical issues sorted from highest severity to lowest. If the canvas is empty, report that honestly with score 0 and suggest adding a headline or generating a layout.
3. Whenever an issue can be fixed directly on the canvas (contrast, font size, alignment, overlap spacing, font consistency, background contrast), populate "fix" with a valid AIEditPlan referencing exact existing layer "id" values so the user can click "Apply Fix" directly!
4. Keep "fix.elementUpdates" focused strictly on solving that specific issue without breaking other elements.
5. Use strictly 6-digit #RRGGBB hex colors in any fix.`;

  const compactPayload = {
    canvas: {
      width: req.canvas.width,
      height: req.canvas.height,
      formatLabel: req.canvas.formatLabel,
      background: req.canvas.background,
      layers: req.canvas.layers.slice(0, 60),
    },
    localMeasurements: req.localMetrics,
  };

  const responseSchema = {
    type: 'object',
    properties: {
      overallScore: { type: 'integer', description: 'Overall design quality score 0-100' },
      summary: { type: 'string', description: 'Concise 1-2 sentence audit summary' },
      categoryScores: {
        type: 'object',
        properties: {
          readability: { type: 'integer' },
          contrast: { type: 'integer' },
          alignment: { type: 'integer' },
          spacing: { type: 'integer' },
          hierarchy: { type: 'integer' },
          typography: { type: 'integer' },
          overlap: { type: 'integer' },
          balance: { type: 'integer' },
        },
        required: [
          'readability',
          'contrast',
          'alignment',
          'spacing',
          'hierarchy',
          'typography',
          'overlap',
          'balance',
        ],
      },
      issues: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            category: {
              type: 'string',
              description:
                'One of: readability, contrast, alignment, spacing, hierarchy, typography, overlap, balance',
            },
            severity: { type: 'string', description: 'high, medium, or low' },
            title: { type: 'string' },
            explanation: { type: 'string' },
            suggestion: { type: 'string' },
            fix: {
              ...EDIT_PLAN_SCHEMA,
              nullable: true,
            },
          },
          required: ['id', 'category', 'severity', 'title', 'explanation', 'suggestion'],
        },
      },
    },
    required: ['overallScore', 'summary', 'categoryScores', 'issues'],
  };

  const userPrompt = `Audit this PIXORA STUDIO canvas design and return actionable findings with direct canvas fixes where applicable:

${JSON.stringify(compactPayload, null, 2)}`;

  const { data, model, tokenUsage } = await generateStructuredJson<Omit<AIQualityReport, 'checkedAt'>>({
    systemInstruction,
    prompt: userPrompt,
    responseSchema,
    thinkingLevel: 'minimal',
  });

  const clampScore = (n: number) => Math.max(0, Math.min(100, Math.round(Number(n) || 0)));

  const report: AIQualityReport = {
    overallScore: clampScore(data.overallScore),
    checkedAt: new Date().toISOString(),
    summary: data.summary || 'Quality check completed.',
    categoryScores: {
      readability: clampScore(data.categoryScores?.readability),
      contrast: clampScore(data.categoryScores?.contrast),
      alignment: clampScore(data.categoryScores?.alignment),
      spacing: clampScore(data.categoryScores?.spacing),
      hierarchy: clampScore(data.categoryScores?.hierarchy),
      typography: clampScore(data.categoryScores?.typography),
      overlap: clampScore(data.categoryScores?.overlap),
      balance: clampScore(data.categoryScores?.balance),
    },
    issues: Array.isArray(data.issues) ? data.issues : [],
  };

  return { report, model, tokenUsage };
}

export async function generateSmartResizePlan(
  req: SmartResizeRequest
): Promise<{ plan: SmartResizePlan; model: string; tokenUsage: AITokenUsage }> {
  if (!req.canvas || !Array.isArray(req.canvas.layers)) {
    throw new AIServiceError(400, {
      code: 'INVALID_INPUT',
      error: 'Canvas state is required for Smart Resize.',
      retryable: false,
    });
  }
  const targetW = Math.max(100, Math.min(8000, Math.round(req.targetWidth || 1080)));
  const targetH = Math.max(100, Math.min(8000, Math.round(req.targetHeight || 1080)));

  const systemInstruction = `You are PIXORA STUDIO's Smart Resize Layout Engine.
Your job is to intelligently reflow an existing multi-layer design from its current aspect ratio into a NEW target pixel dimension WITHOUT stretching elements or causing text overlaps.

RULES:
1. Return a placement entry for EVERY existing layer id in canvas.layers.
2. All coordinates are 0..100 percentages of the TARGET canvas (targetWidth x targetHeight).
3. Adapt the layout archetype to the target orientation:
   - Moving from Square/Landscape to Tall Portrait (e.g. 1080x1920 Story or 1080x1350 Poster): stack elements vertically with generous safe zones (topPct 10..86% so Story UI doesn't clip top/bottom), center or clean-left align text, and place hero visual/image cleanly above or below text.
   - Moving from Portrait/Square to Wide Landscape (e.g. 1280x720 YouTube Thumbnail, 1200x630 Facebook Post, 1920x1080 Presentation): use a balanced 2-column split (text hierarchy on one side, visual/photo/badge on the other) or wide centered editorial composition.
4. Keep CTA background shapes paired tightly behind their CTA text layers at matching leftPct/topPct/widthPct/heightPct.
5. Scale "fontSize" sensibly for the target pixel dimensions (e.g. headlines ~5-8% of target width, never unreadable).
6. Never place text overlapping other text or clipped past 4..96% bounds.`;

  const compactInput = {
    sourceCanvas: {
      width: req.canvas.width,
      height: req.canvas.height,
      formatLabel: req.canvas.formatLabel,
      layers: req.canvas.layers.slice(0, 60),
    },
    targetFormat: {
      formatId: req.targetFormatId,
      formatLabel: req.targetFormatLabel,
      width: targetW,
      height: targetH,
      orientation: targetW > targetH ? 'landscape' : targetH > targetW ? 'portrait' : 'square',
    },
  };

  const responseSchema = {
    type: 'object',
    properties: {
      summary: { type: 'string', description: 'Short explanation of how the layout was reflowed' },
      layoutStrategy: { type: 'string', description: 'e.g. Vertical editorial stack or Two-column landscape split' },
      placements: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            targetId: { type: 'string' },
            leftPct: { type: 'number' },
            topPct: { type: 'number' },
            widthPct: { type: 'number' },
            heightPct: { type: 'number' },
            fontSize: { type: 'number' },
            textAlign: { type: 'string' },
          },
          required: ['targetId', 'leftPct', 'topPct', 'widthPct', 'heightPct'],
        },
      },
    },
    required: ['summary', 'layoutStrategy', 'placements'],
  };

  const userPrompt = `Reflow this design intelligently for the new target canvas dimensions:

${JSON.stringify(compactInput, null, 2)}`;

  const { data, model, tokenUsage } = await generateStructuredJson<SmartResizePlan>({
    systemInstruction,
    prompt: userPrompt,
    responseSchema,
    thinkingLevel: 'low',
  });

  if (!Array.isArray(data.placements)) {
    data.placements = [];
  }

  return { plan: data, model, tokenUsage };
}

const VALID_CONTENT_TONES = new Set<AIContentTone>([
  'professional',
  'friendly',
  'festive',
  'urgent-sales',
  'luxury',
  'educational',
]);

const VALID_CONTENT_LANGUAGES = new Set<AIContentLanguage>(['en', 'hi', 'both']);

/**
 * AI Content Writer — Generates headlines, social captions, product descriptions,
 * hashtags, and promotional copy in English, Hindi (हिन्दी), or Bilingual format.
 * Uses only the configured free-tier-compatible Gemini text model.
 */
export async function generateMarketingCopy(
  req: AIContentWriterRequest
): Promise<{
  outputs: AIContentWriterOutputs;
  model: string;
  language: AIContentLanguage;
  tone: AIContentTone;
  tokenUsage: AITokenUsage;
}> {
  const topic = (req.topic || '').trim();
  if (!topic || topic.length < 3) {
    throw new AIServiceError(400, {
      code: 'INVALID_INPUT',
      error: 'Please enter a topic, offer, or product description (at least 3 characters).',
      retryable: false,
    });
  }
  if (topic.length > 1000) {
    throw new AIServiceError(400, {
      code: 'INVALID_INPUT',
      error: 'Topic must be 1,000 characters or fewer.',
      retryable: false,
    });
  }

  const language: AIContentLanguage = VALID_CONTENT_LANGUAGES.has(req.language)
    ? req.language
    : 'en';
  const tone: AIContentTone = VALID_CONTENT_TONES.has(req.tone) ? req.tone : 'professional';
  const requestedTypes =
    Array.isArray(req.contentTypes) && req.contentTypes.length > 0
      ? req.contentTypes
      : ['headlines', 'captions', 'descriptions', 'hashtags', 'promotionalCopy'];

  const languageDirective =
    language === 'hi'
      ? 'Write ALL copy in natural, modern, idiomatic Hindi using clean Devanagari script (हिन्दी). Hashtags can mix Hindi and English tags commonly used in India.'
      : language === 'both'
        ? 'For every category, provide balanced English AND Hindi (Devanagari) variations clearly labeled or paired so the creator can use either language immediately.'
        : 'Write ALL copy in crisp, natural, high-converting English.';

  const brandBlock = req.brandContext?.brandName
    ? `Brand Profile Context:
- Brand Name: ${req.brandContext.brandName.slice(0, 100)}
- Tagline: ${(req.brandContext.tagline || 'None').slice(0, 140)}
- Business Description: ${(req.brandContext.businessDescription || 'Not provided').slice(0, 500)}`
    : 'No specific brand profile attached.';

  const systemInstruction = `You are PIXORA STUDIO's Senior Copywriter & Social Media Content Strategist for small businesses, shops, and creators.
Generate practical, ready-to-publish marketing copy with ZERO filler, ZERO markdown code fences, and ZERO "Lorem ipsum".

RULES:
1. ${languageDirective}
2. Tone: ${tone}. Match the emotional energy accurately without clichés.
3. Only populate arrays for requested sections; return an empty array [] for sections not requested:
   - headlines: 5 punchy poster/ad/thumbnail headlines (max 10 words each)
   - captions: 3 engaging social media captions ready to paste (with clean line breaks and CTA)
   - descriptions: 3 clear product/service/offer descriptions (2-3 sentences each)
   - hashtags: 12-16 relevant, non-spammy hashtags (each starting with #)
   - promotionalCopy: 3 short WhatsApp/banner/flyer promotional messages with clear call-to-action
4. Respect all prices, discounts, dates, shop names, and details mentioned in the user's brief. Never invent fake discounts or fake phone numbers.`;

  const userPrompt = `Brief / Topic: "${topic}"
Platform focus: ${(req.platform || 'Instagram, WhatsApp & Print Posters').slice(0, 80)}
Target audience: ${(req.audience || 'General customers & social audience').slice(0, 120)}
Requested sections: ${requestedTypes.join(', ')}
${brandBlock}

Return the structured JSON object with headlines, captions, descriptions, hashtags, and promotionalCopy arrays.`;

  const responseSchema = {
    type: 'object',
    properties: {
      headlines: { type: 'array', items: { type: 'string' } },
      captions: { type: 'array', items: { type: 'string' } },
      descriptions: { type: 'array', items: { type: 'string' } },
      hashtags: { type: 'array', items: { type: 'string' } },
      promotionalCopy: { type: 'array', items: { type: 'string' } },
    },
    required: ['headlines', 'captions', 'descriptions', 'hashtags', 'promotionalCopy'],
  };

  const { data, model, tokenUsage } = await generateStructuredJson<AIContentWriterOutputs>({
    systemInstruction,
    prompt: userPrompt,
    responseSchema,
    thinkingLevel: 'minimal',
  });

  const cleanList = (arr: unknown, maxItems: number): string[] =>
    Array.isArray(arr)
      ? arr
          .map((item) => String(item ?? '').trim())
          .filter(Boolean)
          .slice(0, maxItems)
      : [];

  return {
    outputs: {
      headlines: requestedTypes.includes('headlines') ? cleanList(data.headlines, 8) : [],
      captions: requestedTypes.includes('captions') ? cleanList(data.captions, 6) : [],
      descriptions: requestedTypes.includes('descriptions') ? cleanList(data.descriptions, 6) : [],
      hashtags: requestedTypes.includes('hashtags')
        ? cleanList(data.hashtags, 24).map((tag) => (tag.startsWith('#') ? tag : `#${tag.replace(/\s+/g, '')}`))
        : [],
      promotionalCopy: requestedTypes.includes('promotionalCopy')
        ? cleanList(data.promotionalCopy, 6)
        : [],
    },
    model,
    language,
    tone,
    tokenUsage,
  };
}

const ALLOWED_CHECK_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);

/**
 * AI Design Checker (Uploaded Design Image Mode) —
 * Uses Gemini multimodal understanding on the free-tier-compatible text model
 * to critique readability, spacing, alignment, contrast, hierarchy, and composition.
 * Never auto-modifies any design.
 */
export async function runUploadedDesignQualityCheck(
  req: UploadDesignCheckRequest
): Promise<{ report: UploadedDesignCheckReport; model: string; tokenUsage: AITokenUsage }> {
  const rawDataUrl = String(req.imageDataUrl || '').trim();
  const dataUrlMatch = rawDataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!dataUrlMatch) {
    throw new AIServiceError(400, {
      code: 'INVALID_INPUT',
      error: 'Please upload a valid PNG, JPG, or WebP design image to analyze.',
      retryable: false,
    });
  }

  const mimeType = dataUrlMatch[1];
  const base64Data = dataUrlMatch[2];
  if (!ALLOWED_CHECK_MIMES.has(mimeType)) {
    throw new AIServiceError(400, {
      code: 'INVALID_INPUT',
      error: 'Unsupported image format. Please use PNG, JPG, or WebP.',
      retryable: false,
    });
  }

  // Cap payload at ~3.5 MB decoded (~4.7M base64 chars)
  if (base64Data.length > 4_800_000) {
    throw new AIServiceError(400, {
      code: 'INVALID_INPUT',
      error: 'Design image is too large for AI analysis. Resize under 3 MB and try again.',
      retryable: false,
    });
  }

  const { ai, model } = getGeminiClient();
  const effectiveThinkingLevel = model === 'gemini-4-hydrogen' ? 'low' : 'minimal';

  const systemInstruction = `You are PIXORA STUDIO's Senior Graphic Design Critic & Visual Accessibility Reviewer.
Inspect the uploaded graphic design carefully and evaluate six core design dimensions:
1. readability (text legibility, font sizes, line spacing, scannability on mobile & desktop)
2. spacing (margins, breathing room, padding around edges and between groups)
3. alignment (grid consistency, text alignment, visual balance of elements)
4. contrast (text vs background contrast, CTA visibility, photo-to-text separation)
5. hierarchy (clear focal point, headline -> subhead -> CTA eye flow)
6. composition (framing, visual clutter, proportion, overall polish)

RULES:
- Be honest, specific, and practical. Reference actual visual details you see in the image.
- Never claim you edited the image — provide actionable suggestions the user can apply manually.
- Score each dimension 0-100 realistically (not artificially inflated).
- Return 2-4 strengths and 3-7 concrete, prioritized suggestions.`;

  const promptText = `Analyze this uploaded design (${Math.round(req.width || 0)}x${Math.round(req.height || 0)}px).
Design type: ${(req.designType || 'Marketing / Social Graphic').slice(0, 80)}
Creator notes: ${(req.notes || 'None').slice(0, 300)}

Return the structured JSON design audit report.`;

  const responseSchema = {
    type: 'object',
    properties: {
      overallScore: { type: 'integer' },
      summary: { type: 'string' },
      strengths: { type: 'array', items: { type: 'string' } },
      dimensionScores: {
        type: 'object',
        properties: {
          readability: { type: 'integer' },
          spacing: { type: 'integer' },
          alignment: { type: 'integer' },
          contrast: { type: 'integer' },
          hierarchy: { type: 'integer' },
          composition: { type: 'integer' },
        },
        required: ['readability', 'spacing', 'alignment', 'contrast', 'hierarchy', 'composition'],
      },
      suggestions: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            dimension: {
              type: 'string',
              enum: ['readability', 'spacing', 'alignment', 'contrast', 'hierarchy', 'composition'],
            },
            severity: { type: 'string', enum: ['high', 'medium', 'low'] },
            title: { type: 'string' },
            observation: { type: 'string' },
            recommendation: { type: 'string' },
          },
          required: ['id', 'dimension', 'severity', 'title', 'observation', 'recommendation'],
        },
      },
    },
    required: ['overallScore', 'summary', 'strengths', 'dimensionScores', 'suggestions'],
  };

  try {
    const interaction = await ai.interactions.create({
      model,
      input: [
        {
          type: 'image',
          mime_type: mimeType,
          data: base64Data,
        },
        {
          type: 'text',
          text: promptText,
        },
      ],
      system_instruction: systemInstruction,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: responseSchema,
      },
      generation_config: {
        thinking_level: effectiveThinkingLevel,
      },
      store: false,
    });

    const rawText = stripJsonCodeFences(String(interaction.output_text ?? ''));
    if (!rawText) {
      throw new AIServiceError(502, {
        code: 'INVALID_AI_RESPONSE',
        error: 'AI returned an empty design audit. Please retry.',
        retryable: true,
        model,
      });
    }

    const parsed = JSON.parse(rawText) as UploadedDesignCheckReport;
    const tokenUsage = extractInteractionUsage(interaction);
    const clamp = (n: unknown) => Math.max(0, Math.min(100, Math.round(Number(n) || 0)));

    const report: UploadedDesignCheckReport = {
      overallScore: clamp(parsed.overallScore),
      checkedAt: new Date().toISOString(),
      summary: String(parsed.summary || 'Design check completed.').trim(),
      strengths: Array.isArray(parsed.strengths)
        ? parsed.strengths.map((s) => String(s).trim()).filter(Boolean).slice(0, 6)
        : [],
      dimensionScores: {
        readability: clamp(parsed.dimensionScores?.readability),
        spacing: clamp(parsed.dimensionScores?.spacing),
        alignment: clamp(parsed.dimensionScores?.alignment),
        contrast: clamp(parsed.dimensionScores?.contrast),
        hierarchy: clamp(parsed.dimensionScores?.hierarchy),
        composition: clamp(parsed.dimensionScores?.composition),
      },
      suggestions: Array.isArray(parsed.suggestions)
        ? parsed.suggestions.slice(0, 10).map((item, idx) => ({
            id: String(item.id || `sug_${idx + 1}`),
            dimension: item.dimension || 'composition',
            severity: item.severity === 'high' || item.severity === 'low' ? item.severity : 'medium',
            title: String(item.title || 'Visual refinement').trim(),
            observation: String(item.observation || '').trim(),
            recommendation: String(item.recommendation || '').trim(),
          }))
        : [],
    };

    return { report, model, tokenUsage };
  } catch (err) {
    throw classifyGeminiError(err, model);
  }
}
