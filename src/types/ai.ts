import type { DesignFormatId } from './workspace';
import type { PlanId } from './saas';

export type AIErrorCode =
  | 'AUTH_REQUIRED'
  | 'BETA_ACCESS_REQUIRED'
  | 'PAID_MEDIA_DISABLED'
  | 'FIREBASE_NOT_CONFIGURED'
  | 'FREE_QUOTA_EXCEEDED'
  | 'PRO_PLAN_REQUIRED'
  | 'MISSING_API_KEY'
  | 'BILLING_REQUIRED'
  | 'QUOTA_EXCEEDED'
  | 'MODEL_UNAVAILABLE'
  | 'AUTH_ERROR'
  | 'INVALID_INPUT'
  | 'INVALID_AI_RESPONSE'
  | 'RATE_LIMITED'
  | 'NETWORK_ERROR'
  | 'UPSTREAM_ERROR';

export interface AITokenUsage {
  promptTokens: number;
  candidatesTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
}

export interface AIQuotaInfo {
  plan: PlanId;
  used: number;
  limit: number;
  remaining: number;
  resetDateIso: string;
}

export interface AIApiErrorPayload {
  error: string;
  code: AIErrorCode;
  retryable: boolean;
  model?: string;
  quota?: AIQuotaInfo;
}

export type AIStyleOption =
  | 'auto'
  | 'minimal-premium'
  | 'bold-promotional'
  | 'editorial'
  | 'modern-tech'
  | 'festive-indian';

export type AILanguageOption =
  | 'auto'
  | 'english'
  | 'hindi'
  | 'hinglish'
  | 'marathi'
  | 'regional';

export type AIDesignElementKind =
  | 'text'
  | 'rect'
  | 'rounded-rect'
  | 'gradient-rect'
  | 'circle'
  | 'line'
  | 'triangle'
  | 'pill'
  | 'image'
  | 'image-placeholder';

export type AIDesignElementRole =
  | 'kicker'
  | 'headline'
  | 'subheadline'
  | 'body'
  | 'cta-bg'
  | 'cta-text'
  | 'badge'
  | 'offer-badge'
  | 'brand-mark'
  | 'accent'
  | 'divider'
  | 'card'
  | 'scrim'
  | 'hero-image'
  | 'image-placeholder'
  | 'logo-placeholder';

export interface AIDesignBackgroundSpec {
  type: 'solid' | 'gradient';
  color: string;
  gradientStart?: string;
  gradientEnd?: string;
  gradientAngle?: number;
}

export interface AIDesignElementSpec {
  id: string;
  name: string;
  kind: AIDesignElementKind;
  role?: AIDesignElementRole;
  /** Position & size in 0..100 percentages of canvas width/height */
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
  /** Text properties (when kind === 'text') */
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: '400' | '500' | '600' | '700' | '800';
  fontStyle?: 'normal' | 'italic';
  textAlign?: 'left' | 'center' | 'right';
  charSpacing?: number;
  lineHeight?: number;
  textBackgroundColor?: string;
  /** Visual styling */
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
  borderRadius?: number;
  angle?: number;
  /** Gradient fill / contrast scrim styling (when kind === 'gradient-rect') */
  gradientStart?: string;
  gradientEnd?: string;
  gradientAngle?: number;
  gradientStartOpacity?: number;
  gradientEndOpacity?: number;
  /** Real image integration fields (for kind === 'image' or 'image-placeholder') */
  imagePrompt?: string;
  imageAspectRatio?: AIImageAspectRatio;
  imageDataUrl?: string;
  imageFit?: 'cover' | 'contain';
  /** Optional guidance shown on an editable image placeholder frame */
  placeholderHint?: string;
}

export interface AIDesignUnderstanding {
  purpose: string;
  targetAudience: string;
  platform: string;
  language: string;
  style: string;
  hierarchyNotes: string;
  colorPalette: string[];
}

export interface AIDesignSpec {
  title: string;
  formatId: DesignFormatId;
  formatLabel: string;
  width: number;
  height: number;
  understanding: AIDesignUnderstanding;
  background: AIDesignBackgroundSpec;
  elements: AIDesignElementSpec[];
}

export interface GenerateDesignRequest {
  prompt: string;
  formatId?: DesignFormatId | 'auto';
  width?: number;
  height?: number;
  language?: AILanguageOption;
  style?: AIStyleOption;
  /** Automatically call configured Gemini image API when layout requires product/model/scene photography */
  autoGenerateImages?: boolean;
  /** Set true when user attaches their own product/model photo for the hero visual frame */
  userProvidedImage?: boolean;
  brandKit?: {
    brandName?: string;
    primaryColor?: string;
    secondaryColor?: string;
    headingFont?: string;
    bodyFont?: string;
  } | null;
}

export interface AIImageGenerationReport {
  requested: boolean;
  attempted: boolean;
  status: 'generated' | 'not_needed' | 'user_provided' | 'unavailable';
  model?: string;
  count: number;
  targetElementIds?: string[];
  imagePrompts?: string[];
  errorCode?: AIErrorCode;
  errorMessage?: string;
}

export interface GenerateDesignResponse {
  spec: AIDesignSpec;
  model: string;
  imageGeneration?: AIImageGenerationReport;
}

export type AIImageAspectRatio = '1:1' | '4:5' | '9:16' | '16:9' | '4:3' | '3:4';

export interface GenerateImageRequest {
  prompt: string;
  aspectRatio?: AIImageAspectRatio;
}

export interface GenerateImageResponse {
  imageDataUrl: string;
  mimeType: string;
  aspectRatio: AIImageAspectRatio;
  width: number;
  height: number;
  model: string;
  prompt: string;
}

/** Lightweight serialized snapshot of the current Fabric.js canvas (no base64 image payloads) */
export interface CanvasLayerSnapshot {
  id: string;
  name: string;
  type: 'text' | 'shape' | 'image' | 'line' | 'image-placeholder';
  role?: string;
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
  angle: number;
  opacity: number;
  locked: boolean;
  visible: boolean;
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: string;
  fontStyle?: string;
  textAlign?: 'left' | 'center' | 'right';
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  textBackgroundColor?: string;
  charSpacing?: number;
  aspectRatio?: number;
}

export interface CanvasSnapshotPayload {
  width: number;
  height: number;
  formatLabel: string;
  background: {
    type: 'solid' | 'gradient' | 'image';
    color: string;
    gradientStart?: string;
    gradientEnd?: string;
    gradientAngle?: number;
  };
  layers: CanvasLayerSnapshot[];
}

export interface AIElementPatch {
  targetId: string;
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: '400' | '500' | '600' | '700' | '800';
  fontStyle?: 'normal' | 'italic';
  textAlign?: 'left' | 'center' | 'right';
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
  leftPct?: number;
  topPct?: number;
  widthPct?: number;
  heightPct?: number;
  angle?: number;
  charSpacing?: number;
  textBackgroundColor?: string;
}

export interface AIEditPlan {
  summary: string;
  backgroundUpdate?: AIDesignBackgroundSpec | null;
  elementUpdates: AIElementPatch[];
  addElements?: AIDesignElementSpec[];
  removeIds?: string[];
}

export interface EditDesignRequest {
  command: string;
  canvas: CanvasSnapshotPayload;
  languageHint?: string;
}

export interface EditDesignResponse {
  plan: AIEditPlan;
  model: string;
}

export type QualityCategory =
  | 'readability'
  | 'contrast'
  | 'alignment'
  | 'spacing'
  | 'hierarchy'
  | 'typography'
  | 'overlap'
  | 'balance';

export interface QualityIssue {
  id: string;
  category: QualityCategory;
  severity: 'high' | 'medium' | 'low';
  title: string;
  explanation: string;
  suggestion: string;
  fix?: AIEditPlan | null;
}

export interface LocalQualityMetrics {
  layerCount: number;
  textLayerCount: number;
  lowContrastLayerIds: Array<{ id: string; name: string; ratio: number }>;
  overlappingPairs: Array<{ aId: string; aName: string; bId: string; bName: string }>;
  outOfBoundsLayerIds: Array<{ id: string; name: string }>;
  smallTextLayerIds: Array<{ id: string; name: string; fontSize: number }>;
  distinctFonts: string[];
}

export interface AIQualityReport {
  overallScore: number;
  checkedAt: string;
  summary: string;
  categoryScores: Record<QualityCategory, number>;
  issues: QualityIssue[];
}

export interface QualityCheckRequest {
  canvas: CanvasSnapshotPayload;
  localMetrics: LocalQualityMetrics;
}

export interface QualityCheckResponse {
  report: AIQualityReport;
  model: string;
}

export interface SmartResizeRequest {
  canvas: CanvasSnapshotPayload;
  targetFormatId: DesignFormatId;
  targetFormatLabel: string;
  targetWidth: number;
  targetHeight: number;
}

export interface SmartResizeLayerPlacement {
  targetId: string;
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
  fontSize?: number;
  textAlign?: 'left' | 'center' | 'right';
}

export interface SmartResizePlan {
  summary: string;
  layoutStrategy: string;
  placements: SmartResizeLayerPlacement[];
}

export interface SmartResizeResponse {
  plan: SmartResizePlan;
  model: string;
}

export interface AIPromptHistoryItem {
  id: string;
  prompt: string;
  formatLabel: string;
  language: AILanguageOption;
  style: AIStyleOption;
  createdAt: string;
}

export interface AIHealthStatus {
  configured: boolean;
  model: string;
  imageModel: string;
  provider: 'Google Gemini';
}

export type AIContentTone =
  | 'professional'
  | 'friendly'
  | 'festive'
  | 'urgent-sales'
  | 'luxury'
  | 'educational';

export type AIContentLanguage = 'en' | 'hi' | 'both';

export type AIContentOutputType =
  | 'headlines'
  | 'captions'
  | 'descriptions'
  | 'hashtags'
  | 'promotionalCopy';

export interface AIContentWriterRequest {
  topic: string;
  language: AIContentLanguage;
  tone: AIContentTone;
  contentTypes: AIContentOutputType[];
  platform?: string;
  audience?: string;
  brandContext?: {
    brandName?: string;
    businessDescription?: string;
    tagline?: string;
  } | null;
}

export interface AIContentWriterOutputs {
  headlines: string[];
  captions: string[];
  descriptions: string[];
  hashtags: string[];
  promotionalCopy: string[];
}

export interface AIContentWriterResponse {
  outputs: AIContentWriterOutputs;
  model: string;
  language: AIContentLanguage;
  tone: AIContentTone;
}

export type DesignAuditDimension =
  | 'readability'
  | 'spacing'
  | 'alignment'
  | 'contrast'
  | 'hierarchy'
  | 'composition';

export interface UploadedDesignSuggestion {
  id: string;
  dimension: DesignAuditDimension;
  severity: 'high' | 'medium' | 'low';
  title: string;
  observation: string;
  recommendation: string;
}

export interface UploadedDesignCheckReport {
  overallScore: number;
  checkedAt: string;
  summary: string;
  strengths: string[];
  dimensionScores: Record<DesignAuditDimension, number>;
  suggestions: UploadedDesignSuggestion[];
}

export interface UploadDesignCheckRequest {
  imageDataUrl: string;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  width: number;
  height: number;
  designType?: string;
  notes?: string;
}

export interface UploadDesignCheckResponse {
  report: UploadedDesignCheckReport;
  model: string;
}
