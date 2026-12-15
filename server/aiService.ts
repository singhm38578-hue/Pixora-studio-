import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { estimateGeminiCostUsd } from '../src/lib/saas/plans.ts';
import type {
  AIApiErrorPayload,
  AIDesignSpec,
  AIEditPlan,
  AIHealthStatus,
  AIQualityReport,
  AITokenUsage,
  EditDesignRequest,
  GenerateDesignRequest,
  QualityCheckRequest,
  SmartResizePlan,
  SmartResizeRequest,
} from '../src/types/ai.ts';

const DEFAULT_TEXT_MODEL = 'gemini-4-hydrogen';
const ALLOWED_TEXT_MODELS = new Set<string>(['gemini-4-hydrogen', 'gemini-3.5-flash-lite']);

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
    width: 1080,
    height: 1528,
  },
  presentation: {
    formatId: 'presentation',
    label: 'Presentation',
    width: 1920,
    height: 1080,
  },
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

export function getConfiguredModelId(): string {
  const requested = (process.env.GEMINI_TEXT_MODEL || '').trim();
  if (requested && ALLOWED_TEXT_MODELS.has(requested)) {
    return requested;
  }
  return DEFAULT_TEXT_MODEL;
}

export function getAIHealthStatus(): AIHealthStatus {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  const configured = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
  return {
    configured,
    model: getConfiguredModelId(),
    provider: 'Google Gemini',
  };
}

function getGeminiClient(): { ai: GoogleGenAI; model: string } {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new AIServiceError(503, {
      code: 'MISSING_API_KEY',
      error:
        'Gemini AI is not configured on the server yet. Add GEMINI_API_KEY in your environment secrets to enable AI design features.',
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

  return { ai, model: getConfiguredModelId() };
}

function classifyGeminiError(err: unknown, model: string): AIServiceError {
  if (err instanceof AIServiceError) return err;

  const rawMessage = err instanceof Error ? err.message : String(err ?? '');
  const statusMatch = rawMessage.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
  const statusFromErr =
    typeof (err as { status?: number })?.status === 'number'
      ? (err as { status: number }).status
      : statusMatch
        ? Number.parseInt(statusMatch[1], 10)
        : 502;

  const upper = rawMessage.toUpperCase();

  if (statusFromErr === 429 || upper.includes('RESOURCE_EXHAUSTED') || upper.includes('QUOTA')) {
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

async function generateStructuredJson<T>(params: {
  systemInstruction: string;
  prompt: string;
  responseSchema: Record<string, unknown>;
  thinkingLevel?: ThinkingLevel;
}): Promise<{ data: T; model: string; tokenUsage: AITokenUsage }> {
  const { ai, model } = getGeminiClient();

  let lastErr: unknown = null;
  const maxAttempts = 2;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: params.prompt,
        config: {
          systemInstruction: params.systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: params.responseSchema,
          thinkingConfig: {
            thinkingLevel: params.thinkingLevel ?? ThinkingLevel.LOW,
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        throw new AIServiceError(502, {
          code: 'INVALID_AI_RESPONSE',
          error: 'AI returned an empty response. Please try again.',
          retryable: true,
          model,
        });
      }

      const usage = response.usageMetadata;
      const promptTokens = Number(usage?.promptTokenCount ?? 0);
      const candidatesTokens = Number(usage?.candidatesTokenCount ?? 0);
      const totalTokens = Number(usage?.totalTokenCount ?? promptTokens + candidatesTokens);
      const tokenUsage: AITokenUsage = {
        promptTokens,
        candidatesTokens,
        totalTokens,
        estimatedCostUsd: estimateGeminiCostUsd(promptTokens, candidatesTokens),
      };

      const parsed = JSON.parse(rawText) as T;
      return { data: parsed, model, tokenUsage };
    } catch (err) {
      lastErr = err;
      const classified = classifyGeminiError(err, model);
      const shouldRetry =
        attempt < maxAttempts &&
        classified.payload.retryable &&
        classified.payload.code !== 'QUOTA_EXCEEDED';

      if (!shouldRetry) {
        throw classified;
      }

      await new Promise((resolve) => setTimeout(resolve, 750 * attempt));
    }
  }

  throw classifyGeminiError(lastErr, model);
}

const BACKGROUND_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    type: { type: Type.STRING, description: 'Either "solid" or "gradient"' },
    color: { type: Type.STRING, description: 'Primary hex color like #FFFFFF or #18181B' },
    gradientStart: { type: Type.STRING, description: 'Gradient start hex color' },
    gradientEnd: { type: Type.STRING, description: 'Gradient end hex color' },
    gradientAngle: { type: Type.NUMBER, description: 'Angle in degrees 0-360' },
  },
  required: ['type', 'color'],
};

const ELEMENT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    id: { type: Type.STRING, description: 'Short unique layer id like el_headline' },
    name: { type: Type.STRING, description: 'Human-readable layer name' },
    kind: {
      type: Type.STRING,
      description:
        'One of: text, rect, rounded-rect, circle, line, triangle, pill, image-placeholder',
    },
    role: {
      type: Type.STRING,
      description:
        'One of: kicker, headline, subheadline, body, cta-bg, cta-text, badge, accent, divider, card, image-placeholder, logo-placeholder',
    },
    leftPct: { type: Type.NUMBER, description: 'Left X position as 0-100 percentage of canvas width' },
    topPct: { type: Type.NUMBER, description: 'Top Y position as 0-100 percentage of canvas height' },
    widthPct: { type: Type.NUMBER, description: 'Width as 2-100 percentage of canvas width' },
    heightPct: { type: Type.NUMBER, description: 'Height as 1-100 percentage of canvas height' },
    text: { type: Type.STRING, description: 'Exact readable text copy when kind is text' },
    fontFamily: {
      type: Type.STRING,
      description:
        'Allowed fonts: Plus Jakarta Sans, DM Sans, Playfair Display, Manrope, Outfit, Lora, Noto Sans Devanagari',
    },
    fontSize: { type: Type.NUMBER, description: 'Font size in canvas pixels (18 to 140)' },
    fontWeight: { type: Type.STRING, description: '400, 500, 600, 700, or 800' },
    fontStyle: { type: Type.STRING, description: 'normal or italic' },
    textAlign: { type: Type.STRING, description: 'left, center, or right' },
    charSpacing: { type: Type.NUMBER, description: 'Fabric charSpacing 0-200' },
    lineHeight: { type: Type.NUMBER, description: 'Line height 1.05-1.5' },
    textBackgroundColor: { type: Type.STRING, description: 'Optional hex highlight behind text or empty string' },
    fill: { type: Type.STRING, description: 'Hex fill color #RRGGBB' },
    stroke: { type: Type.STRING, description: 'Optional hex border color #RRGGBB' },
    strokeWidth: { type: Type.NUMBER, description: 'Border width in px (0-12)' },
    opacity: { type: Type.NUMBER, description: 'Opacity 0.1 to 1.0' },
    borderRadius: { type: Type.NUMBER, description: 'Corner radius in px for rect/rounded-rect/image-placeholder' },
    angle: { type: Type.NUMBER, description: 'Rotation angle in degrees, usually 0' },
    placeholderHint: {
      type: Type.STRING,
      description: 'Short label for image-placeholder describing what photo user can upload',
    },
  },
  required: ['id', 'name', 'kind', 'leftPct', 'topPct', 'widthPct', 'heightPct', 'fill'],
};

const EDIT_PLAN_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    summary: { type: Type.STRING, description: 'Short plain-language summary of edits applied' },
    backgroundUpdate: {
      ...BACKGROUND_SCHEMA,
      nullable: true,
    },
    elementUpdates: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          targetId: { type: Type.STRING, description: 'Exact existing layer id from canvas.layers' },
          text: { type: Type.STRING },
          fontFamily: { type: Type.STRING },
          fontSize: { type: Type.NUMBER },
          fontWeight: { type: Type.STRING },
          fontStyle: { type: Type.STRING },
          textAlign: { type: Type.STRING },
          fill: { type: Type.STRING },
          stroke: { type: Type.STRING },
          strokeWidth: { type: Type.NUMBER },
          opacity: { type: Type.NUMBER },
          leftPct: { type: Type.NUMBER },
          topPct: { type: Type.NUMBER },
          widthPct: { type: Type.NUMBER },
          heightPct: { type: Type.NUMBER },
          angle: { type: Type.NUMBER },
          charSpacing: { type: Type.NUMBER },
          textBackgroundColor: { type: Type.STRING },
        },
        required: ['targetId'],
      },
    },
    addElements: {
      type: Type.ARRAY,
      items: ELEMENT_SCHEMA,
    },
    removeIds: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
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
    : `Auto-detect the best format from the prompt using one of: instagram-post (1080x1080), instagram-story (1080x1920), youtube-thumbnail (1280x720), facebook-post (1200x630), poster (1080x1350), flyer (1080x1528), presentation (1920x1080).`;

  const languageInstruction =
    req.language && req.language !== 'auto'
      ? `Target language: ${req.language}. Write all user-facing copy cleanly in that language.`
      : `Detect the language from the user prompt (English, Hindi, Hinglish, Marathi, or regional Indian language). If Hindi/Marathi/Devanagari is requested or implied, write natural, grammatically correct Devanagari Unicode text and set fontFamily to "Noto Sans Devanagari". Never output garbled or broken characters.`;

  const styleInstruction =
    req.style && req.style !== 'auto'
      ? `Visual direction: ${req.style}.`
      : 'Choose a crisp, modern, agency-grade visual hierarchy with strong contrast and generous breathing room.';

  const systemInstruction = `You are PIXORA STUDIO's Senior Art Director and Layout Architect.
Your job is to convert a user's creative idea into a structured, 100% editable vector-and-text design specification rendered directly onto a Fabric.js canvas.

STRICT DESIGN CRAFT RULES:
1. Build 6 to 11 well-ordered layers (back-to-front: decorative shapes/cards/image-placeholder first, then crisp text layers on top).
2. All coordinates use 0..100 percentages of canvas width/height (leftPct, topPct, widthPct, heightPct) where leftPct/topPct represent the TOP-LEFT corner of the element. Keep all text within 6..94% horizontally and 6..94% vertically so nothing clips off-canvas.
3. NEVER overlap text layers on top of each other. Calculate vertical spacing cleanly: e.g., kicker at topPct 10, headline at topPct 18 (height ~22%), subheadline at topPct 44, CTA button shape + centered CTA text at topPct 76.
4. Contrast MUST pass WCAG AA (>= 4.5:1 for body, >= 3:1 for large headlines). Use crisp dark ink (#111827 or #18181B) on light backdrops, or crisp white (#FFFFFF / #F4F4F5) on dark backdrops.
5. For CTA buttons, place a "rounded-rect" or "pill" layer (role: "cta-bg") immediately followed by a "text" layer (role: "cta-text") centered inside the exact same bounds with high-contrast text color.
6. When the design benefits from a product photo, food photo, or portrait (e.g., clothing sale, restaurant offer, mobile phone ad, YouTube thumbnail), include ONE clean "image-placeholder" layer (with a helpful placeholderHint like "Upload product photo") positioned cleanly without colliding with text!
7. Allowed fontFamily values ONLY: "Plus Jakarta Sans", "DM Sans", "Playfair Display", "Manrope", "Outfit", "Lora", "Noto Sans Devanagari".
8. For ANY Hindi, Marathi, or Devanagari text, ALWAYS set fontFamily to "Noto Sans Devanagari" and use slightly larger fontSize (+4 to +6px) and lineHeight 1.25 so matras never clip.
9. Use real, persuasive, domain-appropriate copy (headlines, offers, subtext, CTA) — never "Lorem ipsum".
10. Keep all hex colors strictly 6-digit #RRGGBB format.`;

  const userPrompt = `User Request: "${promptText}"
${formatInstruction}
${languageInstruction}
${styleInstruction}
${brandInstruction}

Return the complete structured JSON design specification.`;

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      title: { type: Type.STRING, description: 'Short clean project title (2-6 words)' },
      formatId: {
        type: Type.STRING,
        description:
          'One of: instagram-post, instagram-story, youtube-thumbnail, facebook-post, poster, flyer, presentation, custom',
      },
      formatLabel: { type: Type.STRING },
      width: { type: Type.INTEGER },
      height: { type: Type.INTEGER },
      understanding: {
        type: Type.OBJECT,
        properties: {
          purpose: { type: Type.STRING },
          targetAudience: { type: Type.STRING },
          platform: { type: Type.STRING },
          language: { type: Type.STRING },
          style: { type: Type.STRING },
          hierarchyNotes: { type: Type.STRING },
          colorPalette: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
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
        type: Type.ARRAY,
        items: ELEMENT_SCHEMA,
      },
    },
    required: ['title', 'formatId', 'formatLabel', 'width', 'height', 'understanding', 'background', 'elements'],
  };

  const { data, model, tokenUsage } = await generateStructuredJson<AIDesignSpec>({
    systemInstruction,
    prompt: userPrompt,
    responseSchema,
    thinkingLevel: ThinkingLevel.MEDIUM,
  });

  // Enforce exact preset dimensions when forced or matching known formatId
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
    thinkingLevel: ThinkingLevel.LOW,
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
    type: Type.OBJECT,
    properties: {
      overallScore: { type: Type.INTEGER, description: 'Overall design quality score 0-100' },
      summary: { type: Type.STRING, description: 'Concise 1-2 sentence audit summary' },
      categoryScores: {
        type: Type.OBJECT,
        properties: {
          readability: { type: Type.INTEGER },
          contrast: { type: Type.INTEGER },
          alignment: { type: Type.INTEGER },
          spacing: { type: Type.INTEGER },
          hierarchy: { type: Type.INTEGER },
          typography: { type: Type.INTEGER },
          overlap: { type: Type.INTEGER },
          balance: { type: Type.INTEGER },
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
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            category: {
              type: Type.STRING,
              description:
                'One of: readability, contrast, alignment, spacing, hierarchy, typography, overlap, balance',
            },
            severity: { type: Type.STRING, description: 'high, medium, or low' },
            title: { type: Type.STRING },
            explanation: { type: Type.STRING },
            suggestion: { type: Type.STRING },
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
    thinkingLevel: ThinkingLevel.LOW,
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
    type: Type.OBJECT,
    properties: {
      summary: { type: Type.STRING, description: 'Short explanation of how the layout was reflowed' },
      layoutStrategy: { type: Type.STRING, description: 'e.g. Vertical editorial stack or Two-column landscape split' },
      placements: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            targetId: { type: Type.STRING },
            leftPct: { type: Type.NUMBER },
            topPct: { type: Type.NUMBER },
            widthPct: { type: Type.NUMBER },
            heightPct: { type: Type.NUMBER },
            fontSize: { type: Type.NUMBER },
            textAlign: { type: Type.STRING },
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
    thinkingLevel: ThinkingLevel.LOW,
  });

  if (!Array.isArray(data.placements)) {
    data.placements = [];
  }

  return { plan: data, model, tokenUsage };
}
