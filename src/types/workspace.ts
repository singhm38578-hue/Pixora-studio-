export type NavSection =
  | 'home'
  | 'create'
  | 'templates'
  | 'projects'
  | 'library'
  | 'brand'
  | 'plans'
  | 'account'
  | 'settings'
  | 'admin'
  | 'features'
  | 'about'
  | 'contact'
  | 'privacy'
  | 'terms'
  | 'help';

export type DesignFormatId =
  | 'instagram-post'
  | 'instagram-story'
  | 'youtube-thumbnail'
  | 'facebook-post'
  | 'poster'
  | 'flyer'
  | 'presentation'
  | 'custom';

export interface DesignPreset {
  id: DesignFormatId;
  name: string;
  shortName: string;
  width: number;
  height: number;
  aspectRatio: string;
  category: 'Social Media' | 'Print' | 'Slides' | 'Custom';
  description: string;
  supportsOrientationSwap: boolean;
}

export type TemplateCategory =
  | 'all'
  | 'instagram-posts'
  | 'instagram-stories'
  | 'youtube-thumbnails'
  | 'posters'
  | 'business-promotions'
  | 'restaurant-promotions'
  | 'product-advertisements'
  | 'motivational-designs'
  | 'festival-designs'
  | 'educational-designs';

export type TemplateLayoutVariant =
  | 'photo-editorial'
  | 'photo-arch'
  | 'photo-thumb'
  | 'photo-poster'
  | 'photo-offer'
  | 'photo-product'
  | 'photo-festival'
  | 'photo-business'
  | 'typo-grid'
  | 'minimal-split'
  | 'slide-clean'
  | 'flyer-studio'
  | 'social-announce'
  | 'story-quote'
  | 'yt-bold'
  | 'hindi-quote';

export interface StarterTemplate {
  id: string;
  title: string;
  formatId: Exclude<DesignFormatId, 'custom'>;
  formatLabel: string;
  category: Exclude<TemplateCategory, 'all'>;
  categories: Array<Exclude<TemplateCategory, 'all'>>;
  width: number;
  height: number;
  aspectRatio: string;
  styleTag: string;
  summary: string;
  tags: string[];
  language: 'en' | 'hi';
  addedAt: string;
  featured?: boolean;
  backgroundColor: string;
  accentColor: string;
  inkColor: string;
  layoutVariant: TemplateLayoutVariant;
  imageSrc?: string;
  headlineSample: string;
  sublineSample: string;
  kickerSample: string;
  ctaSample?: string;
  badgeSample?: string;
  isSampleStarter: true;
}

export interface Project {
  id: string;
  title: string;
  formatId: DesignFormatId;
  formatLabel: string;
  width: number;
  height: number;
  aspectRatio: string;
  backdropColor: string;
  templateId?: string;
  thumbnailDataUrl?: string;
  hasCanvasData?: boolean;
  createdAt: string;
  updatedAt: string;
  favorite: boolean;
}

export type CanvasBackgroundType = 'solid' | 'gradient' | 'image';

export interface CanvasBackgroundConfig {
  type: CanvasBackgroundType;
  color: string;
  gradientStart: string;
  gradientEnd: string;
  gradientAngle: number;
  imageDataUrl?: string | null;
}

export interface ProjectDocument {
  projectId: string;
  canvasJson: Record<string, unknown>;
  background: CanvasBackgroundConfig;
  width: number;
  height: number;
  thumbnailDataUrl?: string;
  updatedAt: string;
  sizeBytes: number;
}

export type EditorToolTab =
  | 'ai'
  | 'text'
  | 'shapes'
  | 'images'
  | 'backgrounds'
  | 'templates'
  | 'layers';

export type ShapeKind =
  | 'rectangle'
  | 'rounded-rect'
  | 'circle'
  | 'line'
  | 'triangle'
  | 'star'
  | 'diamond'
  | 'hexagon'
  | 'pill';

export type ImageCropPreset = 'original' | '1:1' | '4:3' | '16:9' | 'circle';

export type ExportFormat = 'png' | 'jpeg';

export interface EditorLayerItem {
  id: string;
  name: string;
  type: string;
  visible: boolean;
  locked: boolean;
  index: number;
}

export type LibraryCategory =
  | 'uploaded'
  | 'logos'
  | 'backgrounds'
  | 'saved';

export type LibraryFilterTab = 'all' | LibraryCategory | 'favorites';

export interface LibraryAsset {
  id: string;
  name: string;
  category: LibraryCategory;
  kind: 'image' | 'color';
  dataUrl?: string;
  colorValue?: string;
  width?: number;
  height?: number;
  sizeBytes: number;
  mimeType?: string;
  favorite: boolean;
  createdAt: string;
}

export type BrandFontOption =
  | 'Plus Jakarta Sans'
  | 'DM Sans'
  | 'Playfair Display'
  | 'Manrope'
  | 'Outfit'
  | 'Lora';

export interface BrandKit {
  brandName: string;
  logoDataUrl: string | null;
  logoName: string | null;
  primaryColor: string;
  secondaryColor: string;
  headingFont: BrandFontOption;
  bodyFont: BrandFontOption;
  updatedAt: string | null;
}

export type AppearanceMode = 'light' | 'dark' | 'system';

export type WorkspaceLanguage = 'en-US' | 'en-GB' | 'hi-IN' | 'es-ES' | 'fr-FR';

export type CreatorFocus = 'creator' | 'business' | 'designer' | 'personal';

export interface WorkspaceSettings {
  displayName: string;
  creatorFocus: CreatorFocus;
  appearance: AppearanceMode;
  language: WorkspaceLanguage;
  currency?: 'INR' | 'USD' | 'EUR' | 'GBP';
  timezone?: string;
}

export interface StorageBreakdown {
  projectsBytes: number;
  editorDocsBytes: number;
  libraryBytes: number;
  brandBytes: number;
  settingsBytes: number;
  totalBytes: number;
  quotaEstimateBytes: number;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone?: 'neutral' | 'success' | 'warning';
}
