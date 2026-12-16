export type NavSection =
  | 'home'
  | 'create'
  | 'templates'
  | 'projects'
  | 'writer'
  | 'bg-remover'
  | 'design-checker'
  | 'planner'
  | 'library'
  | 'brand'
  | 'teams'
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
  | 'marketing-ads'
  | 'festival-designs'
  | 'product-advertisements'
  | 'motivational-designs'
  | 'business-social-media'
  | 'business-promotions'
  | 'restaurant-promotions'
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

export interface LibraryFolder {
  id: string;
  name: string;
  createdAt: string;
}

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
  folderId?: string | null;
  storagePath?: string | null;
  cloudUrl?: string | null;
  syncStatus?: 'local' | 'cloud' | 'syncing' | 'error';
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
  id?: string;
  brandName: string;
  businessDescription?: string;
  tagline?: string;
  logoDataUrl: string | null;
  logoName: string | null;
  primaryColor: string;
  secondaryColor: string;
  accentColor?: string;
  headingFont: BrandFontOption;
  bodyFont: BrandFontOption;
  updatedAt: string | null;
}

export interface BrandProfile extends BrandKit {
  id: string;
  businessDescription: string;
  tagline: string;
  accentColor: string;
  createdAt: string;
}

export type SocialPlatform =
  | 'instagram-post'
  | 'instagram-story'
  | 'facebook'
  | 'youtube'
  | 'whatsapp-status'
  | 'linkedin';

export type SocialPostStatus = 'draft' | 'planned' | 'published' | 'cancelled';

export interface SocialPost {
  id: string;
  title: string;
  platform: SocialPlatform;
  caption: string;
  hashtags: string;
  scheduledDate: string; // YYYY-MM-DD
  scheduledTime: string; // HH:mm
  status: SocialPostStatus;
  linkedProjectId?: string | null;
  brandProfileId?: string | null;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type TeamRole = 'owner' | 'admin' | 'editor' | 'viewer';

export interface TeamMember {
  uid: string;
  email: string;
  displayName: string;
  role: TeamRole;
  joinedAt: string;
  addedByUid?: string;
}

export interface TeamInvite {
  id: string;
  teamId: string;
  email: string;
  role: Exclude<TeamRole, 'owner'>;
  status: 'pending' | 'accepted' | 'revoked';
  invitedByUid: string;
  invitedByEmail: string;
  createdAt: string;
  acceptedAt?: string;
}

export interface TeamSharedProject {
  id: string;
  projectId: string;
  name: string;
  formatLabel: string;
  width: number;
  height: number;
  thumbnail?: string;
  sharedByUid: string;
  sharedByEmail: string;
  sharedAt: string;
}

export interface TeamWorkspace {
  id: string;
  name: string;
  description: string;
  ownerUid: string;
  currentUserRole: TeamRole;
  members: TeamMember[];
  invites: TeamInvite[];
  sharedProjects: TeamSharedProject[];
  createdAt: string;
  updatedAt: string;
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
