import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';
import {
  clearAllProjectDocuments,
  clearLibraryAssetsFromDb,
  deleteProjectDocument,
  duplicateProjectDocument,
  getLibraryAssetsDbBytes,
  getLibraryAssetsFromDb,
  getTotalEditorDbBytes,
  saveLibraryAssetsToDb,
  saveProjectDocument,
} from '../lib/editorDb';
import {
  deleteUserBrandProfile,
  deleteUserLibraryFolder,
  deleteUserProjectMetadata,
  deleteUserSocialPost,
  fetchUserBrandProfiles,
  fetchUserLibraryFolders,
  fetchUserProjects,
  fetchUserSocialPosts,
  syncUserBrandProfile,
  syncUserLibraryFolder,
  syncUserProjectMetadata,
  syncUserSocialPost,
} from '../lib/firestoreWorkspace';
import { detectBrowserTimezone, detectDefaultCurrency } from '../lib/saas/plans';
import { getPathForSection, resolveSectionFromPathname } from '../lib/routes';
import {
  calculateStorageBreakdown,
  createDefaultBrandProfile,
  DEFAULT_BRAND_KIT,
  DEFAULT_SETTINGS,
  generateId,
  getUserScopedKey,
  safeReadStorage,
  safeWriteStorage,
  STORAGE_KEYS,
} from '../lib/storage';
import type { AIPromptHistoryItem } from '../types/ai';
import type { FeedbackCategory, LegalDocTab } from '../types/saas';

export interface FeedbackModalPreset {
  category?: FeedbackCategory;
  title?: string;
  message?: string;
  pageContext?: string;
}
import type {
  BrandKit,
  BrandProfile,
  DesignFormatId,
  LibraryAsset,
  LibraryCategory,
  LibraryFilterTab,
  LibraryFolder,
  NavSection,
  Project,
  ProjectDocument,
  SocialPost,
  StorageBreakdown,
  TemplateCategory,
  ToastMessage,
  WorkspaceSettings,
} from '../types/workspace';

interface CreateProjectInput {
  title: string;
  formatId: DesignFormatId;
  formatLabel: string;
  width: number;
  height: number;
  aspectRatio: string;
  backdropColor: string;
  templateId?: string;
}

interface WorkspaceContextValue {
  activeSection: NavSection;
  navigate: (section: NavSection) => void;
  templateCategoryFilter: TemplateCategory;
  setTemplateCategoryFilter: (cat: TemplateCategory) => void;
  openTemplatesWithCategory: (cat: TemplateCategory) => void;
  libraryTabFilter: LibraryFilterTab;
  setLibraryTabFilter: (tab: LibraryFilterTab) => void;
  openLibraryWithTab: (tab: LibraryFilterTab) => void;

  createScreenMode: 'ai' | 'blank';
  setCreateScreenMode: (mode: 'ai' | 'blank') => void;
  openCreateWithMode: (mode: 'ai' | 'blank') => void;
  aiGeneratorMode: 'layout' | 'image';
  setAiGeneratorMode: (mode: 'layout' | 'image') => void;
  openCreateWithAIMode: (mode: 'layout' | 'image') => void;

  activeEditorProjectId: string | null;
  activeEditorProject: Project | null;
  openProjectInEditor: (projectId: string) => void;
  closeEditor: () => void;

  projects: Project[];
  selectedProject: Project | null;
  setSelectedProject: (project: Project | null) => void;
  createProject: (input: CreateProjectInput) => Project | null;
  createProjectFromDocument: (
    input: CreateProjectInput & {
      projectId?: string;
      thumbnailDataUrl?: string;
      document: Omit<ProjectDocument, 'sizeBytes'>;
    }
  ) => Promise<Project | null>;
  resizeProjectMetadata: (
    id: string,
    patch: {
      formatId: DesignFormatId;
      formatLabel: string;
      width: number;
      height: number;
      aspectRatio: string;
      thumbnailDataUrl?: string;
      updatedAt: string;
    }
  ) => void;
  renameProject: (id: string, nextTitle: string) => void;
  markProjectSaved: (
    id: string,
    patch: {
      title: string;
      backdropColor: string;
      thumbnailDataUrl: string;
      updatedAt: string;
    }
  ) => Promise<void>;
  duplicateProject: (id: string) => Promise<Project | null>;
  toggleProjectFavorite: (id: string) => void;
  deleteProject: (id: string) => void;

  aiPromptHistory: AIPromptHistoryItem[];
  addAIPromptHistory: (item: Omit<AIPromptHistoryItem, 'id' | 'createdAt'>) => void;
  deleteAIPromptHistory: (id: string) => void;

  favoriteTemplateIds: string[];
  toggleTemplateFavorite: (templateId: string) => void;
  templateUsageCounts: Record<string, number>;
  recordTemplateUsage: (templateId: string) => void;

  libraryAssets: LibraryAsset[];
  libraryFolders: LibraryFolder[];
  addImageAsset: (input: {
    name: string;
    category: LibraryCategory;
    dataUrl: string;
    width: number;
    height: number;
    sizeBytes: number;
    mimeType: string;
    folderId?: string | null;
    storagePath?: string | null;
    cloudUrl?: string | null;
    syncStatus?: LibraryAsset['syncStatus'];
  }) => LibraryAsset | null;
  addColorBackdropAsset: (name: string, colorValue: string) => LibraryAsset | null;
  renameLibraryAsset: (id: string, nextName: string) => void;
  toggleAssetFavorite: (id: string) => void;
  deleteLibraryAsset: (id: string) => void;
  moveAssetToFolder: (assetId: string, folderId: string | null) => void;
  updateLibraryAssetCloudMeta: (
    assetId: string,
    meta: Pick<LibraryAsset, 'storagePath' | 'cloudUrl' | 'syncStatus'>
  ) => void;
  createLibraryFolder: (name: string) => LibraryFolder | null;
  renameLibraryFolder: (id: string, nextName: string) => void;
  deleteLibraryFolder: (id: string) => void;

  brandKit: BrandKit;
  brandProfiles: BrandProfile[];
  activeBrandId: string;
  selectBrandProfile: (profileId: string) => void;
  createBrandProfile: (initial?: Partial<BrandProfile>) => BrandProfile;
  duplicateBrandProfile: (profileId: string) => BrandProfile | null;
  deleteBrandProfile: (profileId: string) => void;
  saveBrandKit: (nextBrandKit: Omit<BrandKit, 'updatedAt'>) => boolean;
  resetBrandKit: () => void;

  socialPosts: SocialPost[];
  createSocialPost: (
    input: Omit<SocialPost, 'id' | 'createdAt' | 'updatedAt'>
  ) => SocialPost | null;
  updateSocialPost: (id: string, patch: Partial<Omit<SocialPost, 'id' | 'createdAt'>>) => void;
  deleteSocialPost: (id: string) => void;
  plannerDraftPrefill: { title?: string; caption?: string; hashtags?: string; linkedProjectId?: string } | null;
  openPlannerWithDraft: (draft: {
    title?: string;
    caption?: string;
    hashtags?: string;
    linkedProjectId?: string;
  }) => void;
  clearPlannerDraftPrefill: () => void;

  settings: WorkspaceSettings;
  updateSettings: (patch: Partial<WorkspaceSettings>) => void;
  resolvedTheme: 'light' | 'dark';

  storageBreakdown: StorageBreakdown;
  clearAllLocalData: () => void;

  legalModalTab: LegalDocTab | null;
  openLegalModal: (tab: LegalDocTab) => void;
  closeLegalModal: () => void;

  feedbackModalOpen: boolean;
  feedbackModalPreset: FeedbackModalPreset | null;
  openFeedbackModal: (preset?: FeedbackModalPreset) => void;
  closeFeedbackModal: () => void;

  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const { firebaseConfigured, firebaseUser, userProfile, recordActivityEvent } = useAuth();
  const activeUid = firebaseUser?.uid ?? null;

  const projectsKey = useMemo(() => getUserScopedKey(STORAGE_KEYS.PROJECTS, activeUid), [activeUid]);
  const aiPromptsKey = useMemo(() => getUserScopedKey(STORAGE_KEYS.AI_PROMPTS, activeUid), [activeUid]);
  const favTemplatesKey = useMemo(
    () => getUserScopedKey(STORAGE_KEYS.FAVORITE_TEMPLATES, activeUid),
    [activeUid]
  );
  const templateUsageKey = useMemo(
    () => getUserScopedKey(STORAGE_KEYS.TEMPLATE_USAGE, activeUid),
    [activeUid]
  );
  const libraryKey = useMemo(() => getUserScopedKey(STORAGE_KEYS.LIBRARY_ASSETS, activeUid), [activeUid]);
  const libraryFoldersKey = useMemo(
    () => getUserScopedKey(STORAGE_KEYS.LIBRARY_FOLDERS, activeUid),
    [activeUid]
  );
  const brandKitKey = useMemo(() => getUserScopedKey(STORAGE_KEYS.BRAND_KIT, activeUid), [activeUid]);
  const brandProfilesKey = useMemo(
    () => getUserScopedKey(STORAGE_KEYS.BRAND_PROFILES, activeUid),
    [activeUid]
  );
  const activeBrandIdKey = useMemo(
    () => getUserScopedKey(STORAGE_KEYS.ACTIVE_BRAND_ID, activeUid),
    [activeUid]
  );
  const socialPostsKey = useMemo(
    () => getUserScopedKey(STORAGE_KEYS.SOCIAL_POSTS, activeUid),
    [activeUid]
  );
  const settingsKey = useMemo(() => getUserScopedKey(STORAGE_KEYS.SETTINGS, activeUid), [activeUid]);

  const loadInitialBrandProfiles = useCallback(
    (profilesKey: string, legacyKey: string): BrandProfile[] => {
      const stored = safeReadStorage<BrandProfile[]>(profilesKey, []);
      if (Array.isArray(stored) && stored.length > 0) {
        return stored;
      }
      const legacy = safeReadStorage<BrandKit | null>(legacyKey, null);
      if (legacy && (legacy.brandName || legacy.updatedAt || legacy.logoDataUrl)) {
        return [
          createDefaultBrandProfile({
            id: legacy.id || 'brand_default',
            brandName: legacy.brandName,
            businessDescription: legacy.businessDescription || '',
            tagline: legacy.tagline || '',
            logoDataUrl: legacy.logoDataUrl,
            logoName: legacy.logoName,
            primaryColor: legacy.primaryColor,
            secondaryColor: legacy.secondaryColor,
            accentColor: legacy.accentColor || '#F59E0B',
            headingFont: legacy.headingFont,
            bodyFont: legacy.bodyFont,
            updatedAt: legacy.updatedAt,
          }),
        ];
      }
      return [createDefaultBrandProfile({ id: 'brand_default' })];
    },
    []
  );

  const [activeSection, setActiveSection] = useState<NavSection>(() =>
    typeof window !== 'undefined' ? resolveSectionFromPathname(window.location.pathname) : 'home'
  );
  const [createScreenMode, setCreateScreenMode] = useState<'ai' | 'blank'>('ai');
  const [aiGeneratorMode, setAiGeneratorMode] = useState<'layout' | 'image'>('layout');
  const [activeEditorProjectId, setActiveEditorProjectId] = useState<string | null>(null);
  const [templateCategoryFilter, setTemplateCategoryFilter] = useState<TemplateCategory>('all');
  const [libraryTabFilter, setLibraryTabFilter] = useState<LibraryFilterTab>('all');
  const [legalModalTab, setLegalModalTab] = useState<LegalDocTab | null>(null);
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false);
  const [feedbackModalPreset, setFeedbackModalPreset] = useState<FeedbackModalPreset | null>(null);
  const [plannerDraftPrefill, setPlannerDraftPrefill] = useState<{
    title?: string;
    caption?: string;
    hashtags?: string;
    linkedProjectId?: string;
  } | null>(null);

  const [projects, setProjects] = useState<Project[]>(() =>
    safeReadStorage<Project[]>(projectsKey, [])
  );
  const [aiPromptHistory, setAiPromptHistory] = useState<AIPromptHistoryItem[]>(() =>
    safeReadStorage<AIPromptHistoryItem[]>(aiPromptsKey, [])
  );
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);

  const [favoriteTemplateIds, setFavoriteTemplateIds] = useState<string[]>(() =>
    safeReadStorage<string[]>(favTemplatesKey, [])
  );
  const [templateUsageCounts, setTemplateUsageCounts] = useState<Record<string, number>>(() =>
    safeReadStorage<Record<string, number>>(templateUsageKey, {})
  );

  const [libraryAssets, setLibraryAssets] = useState<LibraryAsset[]>(() =>
    safeReadStorage<LibraryAsset[]>(libraryKey, [])
  );
  const [libraryFolders, setLibraryFolders] = useState<LibraryFolder[]>(() =>
    safeReadStorage<LibraryFolder[]>(libraryFoldersKey, [])
  );

  const [brandProfiles, setBrandProfiles] = useState<BrandProfile[]>(() =>
    loadInitialBrandProfiles(brandProfilesKey, brandKitKey)
  );
  const [activeBrandId, setActiveBrandId] = useState<string>(() => {
    const savedId = safeReadStorage<string>(activeBrandIdKey, '');
    return savedId || 'brand_default';
  });

  const brandKit = useMemo<BrandKit>(() => {
    const found = brandProfiles.find((p) => p.id === activeBrandId) ?? brandProfiles[0];
    if (!found) return DEFAULT_BRAND_KIT;
    return found;
  }, [brandProfiles, activeBrandId]);

  const [socialPosts, setSocialPosts] = useState<SocialPost[]>(() =>
    safeReadStorage<SocialPost[]>(socialPostsKey, [])
  );

  const [settings, setSettings] = useState<WorkspaceSettings>(() => {
    const detectedTz = detectBrowserTimezone();
    const detectedCur = detectDefaultCurrency(detectedTz);
    const saved = safeReadStorage<WorkspaceSettings>(settingsKey, {
      ...DEFAULT_SETTINGS,
      timezone: detectedTz,
      currency: detectedCur,
    });
    return {
      ...DEFAULT_SETTINGS,
      timezone: detectedTz,
      currency: detectedCur,
      ...saved,
    };
  });

  // Reload isolated per-user workspace whenever authenticated user switches
  useEffect(() => {
    const detectedTz = detectBrowserTimezone();
    const detectedCur = detectDefaultCurrency(detectedTz);
    setProjects(safeReadStorage<Project[]>(projectsKey, []));
    setAiPromptHistory(safeReadStorage<AIPromptHistoryItem[]>(aiPromptsKey, []));
    setFavoriteTemplateIds(safeReadStorage<string[]>(favTemplatesKey, []));
    setTemplateUsageCounts(safeReadStorage<Record<string, number>>(templateUsageKey, {}));
    let cancelled = false;
    setLibraryAssets(safeReadStorage<LibraryAsset[]>(libraryKey, []));
    void getLibraryAssetsFromDb(libraryKey).then((assetsFromDb) => {
      if (!cancelled) {
        setLibraryAssets(assetsFromDb);
        refreshStorage();
      }
    });
    setLibraryFolders(safeReadStorage<LibraryFolder[]>(libraryFoldersKey, []));
    const loadedProfiles = loadInitialBrandProfiles(brandProfilesKey, brandKitKey);
    setBrandProfiles(loadedProfiles);
    const savedBrandId = safeReadStorage<string>(activeBrandIdKey, '');
    setActiveBrandId(
      loadedProfiles.some((p) => p.id === savedBrandId)
        ? savedBrandId
        : loadedProfiles[0]?.id || 'brand_default'
    );
    setSocialPosts(safeReadStorage<SocialPost[]>(socialPostsKey, []));
    const loadedSettings = safeReadStorage<WorkspaceSettings>(settingsKey, {
      ...DEFAULT_SETTINGS,
      timezone: detectedTz,
      currency: detectedCur,
    });
    setSettings({
      ...DEFAULT_SETTINGS,
      timezone: detectedTz,
      currency: detectedCur,
      ...loadedSettings,
    });
    setSelectedProject(null);
    setActiveEditorProjectId(null);
    return () => {
      cancelled = true;
    };
  }, [
    projectsKey,
    aiPromptsKey,
    favTemplatesKey,
    templateUsageKey,
    libraryKey,
    libraryFoldersKey,
    brandKitKey,
    brandProfilesKey,
    activeBrandIdKey,
    socialPostsKey,
    settingsKey,
    loadInitialBrandProfiles,
  ]);

  // Hydrate authenticated user's isolated cloud data from Firestore on sign-in / refresh
  useEffect(() => {
    if (!activeUid || !firebaseConfigured) return;
    let cancelled = false;

    void fetchUserProjects(activeUid).then((cloudProjects) => {
      if (cancelled || cloudProjects.length === 0) return;
      setProjects((localProjects) => {
        const mergedById = new Map<string, Project>();
        for (const proj of localProjects) {
          mergedById.set(proj.id, proj);
        }
        for (const cloud of cloudProjects) {
          const local = mergedById.get(cloud.id);
          if (!local) {
            mergedById.set(cloud.id, cloud);
          } else if (cloud.updatedAt > local.updatedAt) {
            mergedById.set(cloud.id, {
              ...cloud,
              thumbnailDataUrl: local.thumbnailDataUrl,
            });
          }
        }
        const merged = Array.from(mergedById.values()).sort((a, b) =>
          b.updatedAt.localeCompare(a.updatedAt)
        );
        safeWriteStorage(projectsKey, merged);
        return merged;
      });
    });

    void fetchUserBrandProfiles(activeUid).then((cloudProfiles) => {
      if (cancelled || cloudProfiles.length === 0) return;
      setBrandProfiles((localProfiles) => {
        const map = new Map<string, BrandProfile>();
        for (const p of localProfiles) {
          if (p.brandName || p.updatedAt) map.set(p.id, p);
        }
        for (const cp of cloudProfiles) {
          const local = map.get(cp.id);
          if (!local || (cp.updatedAt || '') > (local.updatedAt || '')) {
            map.set(cp.id, cp);
          }
        }
        const merged = Array.from(map.values());
        if (merged.length > 0) {
          safeWriteStorage(brandProfilesKey, merged);
          return merged;
        }
        return localProfiles;
      });
    });

    void fetchUserSocialPosts(activeUid).then((cloudPosts) => {
      if (cancelled || cloudPosts.length === 0) return;
      setSocialPosts((localPosts) => {
        const map = new Map<string, SocialPost>();
        for (const post of localPosts) map.set(post.id, post);
        for (const cp of cloudPosts) {
          const local = map.get(cp.id);
          if (!local || cp.updatedAt > local.updatedAt) {
            map.set(cp.id, cp);
          }
        }
        const merged = Array.from(map.values()).sort((a, b) =>
          a.scheduledDate.localeCompare(b.scheduledDate)
        );
        safeWriteStorage(socialPostsKey, merged);
        return merged;
      });
    });

    void fetchUserLibraryFolders(activeUid).then((cloudFolders) => {
      if (cancelled || cloudFolders.length === 0) return;
      setLibraryFolders((localFolders) => {
        const map = new Map<string, LibraryFolder>();
        for (const f of localFolders) map.set(f.id, f);
        for (const cf of cloudFolders) map.set(cf.id, cf);
        const merged = Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
        safeWriteStorage(libraryFoldersKey, merged);
        return merged;
      });
    });

    return () => {
      cancelled = true;
    };
  }, [
    activeUid,
    firebaseConfigured,
    projectsKey,
    brandProfilesKey,
    socialPostsKey,
    libraryFoldersKey,
  ]);

  // Keep profile preferences reflected in workspace settings when cloud profile updates
  useEffect(() => {
    if (!userProfile) return;
    setSettings((prev) => {
      const merged: WorkspaceSettings = {
        ...prev,
        displayName: userProfile.displayName || prev.displayName,
        language: userProfile.language || prev.language,
        currency: userProfile.currency || prev.currency,
        timezone: userProfile.timezone || prev.timezone,
      };
      safeWriteStorage(settingsKey, merged);
      return merged;
    });
  }, [userProfile, settingsKey]);

  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false
  );

  const [storageBreakdown, setStorageBreakdown] = useState<StorageBreakdown>(() =>
    calculateStorageBreakdown(0, activeUid)
  );

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const refreshStorage = useCallback(() => {
    void Promise.all([getTotalEditorDbBytes(), getLibraryAssetsDbBytes(libraryKey)])
      .then(([dbBytes, libBytes]) => {
        setStorageBreakdown(calculateStorageBreakdown(dbBytes, activeUid, libBytes));
      })
      .catch(() => {
        setStorageBreakdown(calculateStorageBreakdown(0, activeUid, 0));
      });
  }, [activeUid, libraryKey]);

  useEffect(() => {
    refreshStorage();
  }, [refreshStorage]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = generateId('toast');
    setToasts((prev) => [...prev.slice(-2), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3600);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (event: MediaQueryListEvent) => {
      setSystemPrefersDark(event.matches);
    };
    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, []);

  const resolvedTheme: 'light' | 'dark' = useMemo(() => {
    if (settings.appearance === 'system') {
      return systemPrefersDark ? 'dark' : 'light';
    }
    return settings.appearance;
  }, [settings.appearance, systemPrefersDark]);

  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [resolvedTheme]);

  useEffect(() => {
    document.documentElement.lang = settings.language.split('-')[0] || 'en';
  }, [settings.language]);

  useEffect(() => {
    const handlePopState = () => {
      setActiveEditorProjectId(null);
      setActiveSection(resolveSectionFromPathname(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = useCallback((section: NavSection) => {
    setActiveEditorProjectId(null);
    setActiveSection(section);
    try {
      const targetPath = getPathForSection(section);
      if (window.location.pathname !== targetPath) {
        window.history.pushState({ section }, '', targetPath);
      }
    } catch {
      // Ignore History API restrictions in sandboxed environments
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openProjectInEditor = useCallback((projectId: string) => {
    setSelectedProject(null);
    setActiveEditorProjectId(projectId);
  }, []);

  const closeEditor = useCallback(() => {
    setActiveEditorProjectId(null);
    refreshStorage();
  }, [refreshStorage]);

  const activeEditorProject = useMemo(
    () => projects.find((project) => project.id === activeEditorProjectId) ?? null,
    [projects, activeEditorProjectId]
  );

  const openTemplatesWithCategory = useCallback(
    (cat: TemplateCategory) => {
      setTemplateCategoryFilter(cat);
      navigate('templates');
    },
    [navigate]
  );

  const openLibraryWithTab = useCallback(
    (tab: LibraryFilterTab) => {
      setLibraryTabFilter(tab);
      navigate('library');
    },
    [navigate]
  );

  const openCreateWithMode = useCallback(
    (mode: 'ai' | 'blank') => {
      setCreateScreenMode(mode);
      navigate('create');
    },
    [navigate]
  );

  const openCreateWithAIMode = useCallback(
    (mode: 'layout' | 'image') => {
      setCreateScreenMode('ai');
      setAiGeneratorMode(mode);
      navigate('create');
    },
    [navigate]
  );

  const createProject = useCallback(
    (input: CreateProjectInput): Project | null => {
      const now = new Date().toISOString();
      const cleanTitle = input.title.trim() || `Untitled ${input.formatLabel}`;
      const newProject: Project = {
        id: generateId('proj'),
        title: cleanTitle,
        formatId: input.formatId,
        formatLabel: input.formatLabel,
        width: input.width,
        height: input.height,
        aspectRatio: input.aspectRatio,
        backdropColor: input.backdropColor,
        templateId: input.templateId,
        createdAt: now,
        updatedAt: now,
        favorite: false,
      };
      const next = [newProject, ...projects];
      const result = safeWriteStorage(projectsKey, next);
      if (!result.ok) {
        pushToast({ title: 'Could not create project', description: result.error, tone: 'warning' });
        return null;
      }
      setProjects(next);
      refreshStorage();
      if (activeUid) {
        void syncUserProjectMetadata(activeUid, newProject);
        void recordActivityEvent({
          eventType: 'project_create',
          feature: input.formatLabel,
          status: 'success',
        });
      }
      return newProject;
    },
    [projects, projectsKey, activeUid, pushToast, refreshStorage, recordActivityEvent]
  );

  const createProjectFromDocument = useCallback(
    async (
      input: CreateProjectInput & {
        projectId?: string;
        thumbnailDataUrl?: string;
        document: Omit<ProjectDocument, 'sizeBytes'>;
      }
    ): Promise<Project | null> => {
      const now = new Date().toISOString();
      const projectId = input.projectId || input.document.projectId || generateId('proj');
      const saveRes = await saveProjectDocument({
        ...input.document,
        projectId,
      });
      if (!saveRes.ok) {
        pushToast({
          title: 'Could not save design data',
          description: saveRes.error,
          tone: 'warning',
        });
        return null;
      }

      const cleanTitle = input.title.trim() || `Untitled ${input.formatLabel}`;
      const newProject: Project = {
        id: projectId,
        title: cleanTitle,
        formatId: input.formatId,
        formatLabel: input.formatLabel,
        width: input.width,
        height: input.height,
        aspectRatio: input.aspectRatio,
        backdropColor: input.backdropColor,
        templateId: input.templateId,
        thumbnailDataUrl: input.thumbnailDataUrl,
        hasCanvasData: true,
        createdAt: now,
        updatedAt: now,
        favorite: false,
      };

      setProjects((prev) => {
        const next = [newProject, ...prev];
        const writeRes = safeWriteStorage(projectsKey, next);
        if (!writeRes.ok) {
          const compact = [{ ...newProject, thumbnailDataUrl: undefined }, ...prev];
          safeWriteStorage(projectsKey, compact);
          return compact;
        }
        return next;
      });
      refreshStorage();
      if (activeUid) {
        void syncUserProjectMetadata(activeUid, newProject);
        void recordActivityEvent({
          eventType: 'project_create',
          feature: input.formatLabel,
          status: 'success',
        });
      }
      return newProject;
    },
    [projectsKey, activeUid, pushToast, refreshStorage, recordActivityEvent]
  );

  const resizeProjectMetadata = useCallback(
    (
      id: string,
      patch: {
        formatId: DesignFormatId;
        formatLabel: string;
        width: number;
        height: number;
        aspectRatio: string;
        thumbnailDataUrl?: string;
        updatedAt: string;
      }
    ) => {
      let updatedProject: Project | null = null;
      setProjects((prev) => {
        const next = prev.map((project) => {
          if (project.id !== id) return project;
          updatedProject = {
            ...project,
            formatId: patch.formatId,
            formatLabel: patch.formatLabel,
            width: patch.width,
            height: patch.height,
            aspectRatio: patch.aspectRatio,
            thumbnailDataUrl: patch.thumbnailDataUrl ?? project.thumbnailDataUrl,
            hasCanvasData: true,
            updatedAt: patch.updatedAt,
          };
          return updatedProject;
        });
        const writeRes = safeWriteStorage(projectsKey, next);
        if (!writeRes.ok) {
          const compact = next.map((p) =>
            p.id === id ? { ...p, thumbnailDataUrl: undefined } : p
          );
          safeWriteStorage(projectsKey, compact);
          return compact;
        }
        return next;
      });
      if (activeUid && updatedProject) {
        void syncUserProjectMetadata(activeUid, updatedProject);
      }
      refreshStorage();
    },
    [projectsKey, activeUid, refreshStorage]
  );

  const addAIPromptHistory = useCallback(
    (item: Omit<AIPromptHistoryItem, 'id' | 'createdAt'>) => {
      const entry: AIPromptHistoryItem = {
        ...item,
        id: generateId('prompt'),
        createdAt: new Date().toISOString(),
      };
      setAiPromptHistory((prev) => {
        const deduped = prev.filter(
          (existing) => existing.prompt.toLowerCase() !== item.prompt.trim().toLowerCase()
        );
        const next = [entry, ...deduped].slice(0, 12);
        safeWriteStorage(aiPromptsKey, next);
        return next;
      });
    },
    [aiPromptsKey]
  );

  const deleteAIPromptHistory = useCallback(
    (id: string) => {
      setAiPromptHistory((prev) => {
        const next = prev.filter((item) => item.id !== id);
        safeWriteStorage(aiPromptsKey, next);
        return next;
      });
    },
    [aiPromptsKey]
  );

  const renameProject = useCallback(
    (id: string, nextTitle: string) => {
      const trimmed = nextTitle.trim();
      if (!trimmed) return;
      const now = new Date().toISOString();
      let updatedProject: Project | null = null;
      setProjects((prev) => {
        const next = prev.map((project) => {
          if (project.id !== id) return project;
          updatedProject = { ...project, title: trimmed, updatedAt: now };
          return updatedProject;
        });
        const result = safeWriteStorage(projectsKey, next);
        if (!result.ok) {
          pushToast({ title: 'Rename failed', description: result.error, tone: 'warning' });
          return prev;
        }
        return next;
      });
      setSelectedProject((prev) =>
        prev && prev.id === id ? { ...prev, title: trimmed, updatedAt: now } : prev
      );
      if (activeUid && updatedProject) {
        void syncUserProjectMetadata(activeUid, updatedProject);
      }
      refreshStorage();
      pushToast({ title: 'Project renamed', description: trimmed, tone: 'neutral' });
    },
    [projectsKey, activeUid, pushToast, refreshStorage]
  );

  const markProjectSaved = useCallback(
    async (
      id: string,
      patch: {
        title: string;
        backdropColor: string;
        thumbnailDataUrl: string;
        updatedAt: string;
      }
    ) => {
      let updatedProject: Project | null = null;
      setProjects((prev) => {
        const next = prev.map((project) => {
          if (project.id !== id) return project;
          updatedProject = {
            ...project,
            title: patch.title,
            backdropColor: patch.backdropColor,
            thumbnailDataUrl: patch.thumbnailDataUrl,
            hasCanvasData: true,
            updatedAt: patch.updatedAt,
          };
          return updatedProject;
        });
        const writeRes = safeWriteStorage(projectsKey, next);
        if (!writeRes.ok) {
          const compactNext = next.map((project) =>
            project.id === id ? { ...project, thumbnailDataUrl: undefined } : project
          );
          safeWriteStorage(projectsKey, compactNext);
          return compactNext;
        }
        return next;
      });
      if (activeUid && updatedProject) {
        void syncUserProjectMetadata(activeUid, updatedProject);
      }
      refreshStorage();
    },
    [projectsKey, activeUid, refreshStorage]
  );

  const duplicateProject = useCallback(
    async (id: string): Promise<Project | null> => {
      const target = projects.find((project) => project.id === id);
      if (!target) return null;
      const now = new Date().toISOString();
      const copyId = generateId('proj');
      const copy: Project = {
        ...target,
        id: copyId,
        title: `${target.title} (Copy)`,
        createdAt: now,
        updatedAt: now,
        favorite: false,
      };
      const next = [copy, ...projects];
      const result = safeWriteStorage(projectsKey, next);
      if (!result.ok) {
        pushToast({
          title: 'Could not duplicate project',
          description: result.error,
          tone: 'warning',
        });
        return null;
      }
      await duplicateProjectDocument(target.id, copyId);
      setProjects(next);
      if (activeUid) {
        void syncUserProjectMetadata(activeUid, copy);
      }
      refreshStorage();
      pushToast({ title: 'Project duplicated', description: copy.title, tone: 'neutral' });
      return copy;
    },
    [projects, projectsKey, activeUid, pushToast, refreshStorage]
  );

  const toggleProjectFavorite = useCallback(
    (id: string) => {
      let updatedProject: Project | null = null;
      setProjects((prev) => {
        const next = prev.map((project) => {
          if (project.id !== id) return project;
          updatedProject = { ...project, favorite: !project.favorite };
          return updatedProject;
        });
        safeWriteStorage(projectsKey, next);
        return next;
      });
      setSelectedProject((prev) =>
        prev && prev.id === id ? { ...prev, favorite: !prev.favorite } : prev
      );
      if (activeUid && updatedProject) {
        void syncUserProjectMetadata(activeUid, updatedProject);
      }
      refreshStorage();
    },
    [projectsKey, activeUid, refreshStorage]
  );

  const deleteProject = useCallback(
    (id: string) => {
      const target = projects.find((p) => p.id === id);
      const next = projects.filter((project) => project.id !== id);
      safeWriteStorage(projectsKey, next);
      setProjects(next);
      setSelectedProject((prev) => (prev && prev.id === id ? null : prev));
      setActiveEditorProjectId((prev) => (prev === id ? null : prev));
      void deleteProjectDocument(id).finally(() => refreshStorage());
      if (activeUid) {
        void deleteUserProjectMetadata(activeUid, id);
      }
      if (target) {
        pushToast({ title: 'Project deleted', description: target.title, tone: 'neutral' });
      }
    },
    [projects, projectsKey, activeUid, pushToast, refreshStorage]
  );

  const toggleTemplateFavorite = useCallback(
    (templateId: string) => {
      const exists = favoriteTemplateIds.includes(templateId);
      const next = exists
        ? favoriteTemplateIds.filter((id) => id !== templateId)
        : [templateId, ...favoriteTemplateIds];
      safeWriteStorage(favTemplatesKey, next);
      setFavoriteTemplateIds(next);
      refreshStorage();
    },
    [favoriteTemplateIds, favTemplatesKey, refreshStorage]
  );

  const recordTemplateUsage = useCallback(
    (templateId: string) => {
      setTemplateUsageCounts((prev) => {
        const next = { ...prev, [templateId]: (prev[templateId] ?? 0) + 1 };
        safeWriteStorage(templateUsageKey, next);
        return next;
      });
    },
    [templateUsageKey]
  );

  const addImageAsset = useCallback(
    (input: {
      name: string;
      category: LibraryCategory;
      dataUrl: string;
      width: number;
      height: number;
      sizeBytes: number;
      mimeType: string;
      folderId?: string | null;
      storagePath?: string | null;
      cloudUrl?: string | null;
      syncStatus?: LibraryAsset['syncStatus'];
    }): LibraryAsset | null => {
      const asset: LibraryAsset = {
        id: generateId('asset'),
        name: input.name.trim() || 'Untitled Asset',
        category: input.category,
        kind: 'image',
        dataUrl: input.dataUrl,
        width: input.width,
        height: input.height,
        sizeBytes: input.sizeBytes,
        mimeType: input.mimeType,
        favorite: false,
        folderId: input.folderId ?? null,
        storagePath: input.storagePath ?? null,
        cloudUrl: input.cloudUrl ?? null,
        syncStatus: input.syncStatus ?? 'local',
        createdAt: new Date().toISOString(),
      };
      setLibraryAssets((prev) => {
        const next = [asset, ...prev];
        void saveLibraryAssetsToDb(libraryKey, next).then((res) => {
          if (!res.ok) {
            pushToast({
              title: 'Library storage full',
              description: res.error,
              tone: 'warning',
            });
          }
          refreshStorage();
        });
        return next;
      });
      pushToast({
        title: 'Saved locally in IndexedDB',
        description: `${asset.name} is stored in this browser.`,
        tone: 'success',
      });
      return asset;
    },
    [libraryKey, pushToast, refreshStorage]
  );

  const addColorBackdropAsset = useCallback(
    (name: string, colorValue: string): LibraryAsset | null => {
      const asset: LibraryAsset = {
        id: generateId('asset'),
        name: name.trim() || `Backdrop ${colorValue.toUpperCase()}`,
        category: 'backgrounds',
        kind: 'color',
        colorValue,
        sizeBytes: new Blob([colorValue]).size + 128,
        favorite: false,
        folderId: null,
        syncStatus: 'local',
        createdAt: new Date().toISOString(),
      };
      setLibraryAssets((prev) => {
        const next = [asset, ...prev];
        void saveLibraryAssetsToDb(libraryKey, next).then((res) => {
          if (!res.ok) {
            pushToast({
              title: 'Could not save backdrop',
              description: res.error,
              tone: 'warning',
            });
          }
          refreshStorage();
        });
        return next;
      });
      pushToast({ title: 'Backdrop saved locally', description: asset.name, tone: 'success' });
      return asset;
    },
    [libraryKey, pushToast, refreshStorage]
  );

  const renameLibraryAsset = useCallback(
    (id: string, nextName: string) => {
      const trimmed = nextName.trim();
      if (!trimmed) return;
      setLibraryAssets((prev) => {
        const next = prev.map((asset) =>
          asset.id === id ? { ...asset, name: trimmed } : asset
        );
        void saveLibraryAssetsToDb(libraryKey, next).then(() => refreshStorage());
        return next;
      });
      pushToast({ title: 'Asset renamed', description: trimmed, tone: 'neutral' });
    },
    [libraryKey, pushToast, refreshStorage]
  );

  const toggleAssetFavorite = useCallback(
    (id: string) => {
      setLibraryAssets((prev) => {
        const next = prev.map((asset) =>
          asset.id === id ? { ...asset, favorite: !asset.favorite } : asset
        );
        void saveLibraryAssetsToDb(libraryKey, next).then(() => refreshStorage());
        return next;
      });
    },
    [libraryKey, refreshStorage]
  );

  const deleteLibraryAsset = useCallback(
    (id: string) => {
      let deletedName: string | null = null;
      setLibraryAssets((prev) => {
        const target = prev.find((a) => a.id === id);
        if (target) deletedName = target.name;
        const next = prev.filter((asset) => asset.id !== id);
        void saveLibraryAssetsToDb(libraryKey, next).then(() => refreshStorage());
        return next;
      });
      if (deletedName) {
        pushToast({ title: 'Asset removed', description: deletedName, tone: 'neutral' });
      }
    },
    [libraryKey, pushToast, refreshStorage]
  );

  const moveAssetToFolder = useCallback(
    (assetId: string, folderId: string | null) => {
      setLibraryAssets((prev) => {
        const next = prev.map((asset) =>
          asset.id === assetId ? { ...asset, folderId } : asset
        );
        void saveLibraryAssetsToDb(libraryKey, next).then(() => refreshStorage());
        return next;
      });
    },
    [libraryKey, refreshStorage]
  );

  const updateLibraryAssetCloudMeta = useCallback(
    (
      assetId: string,
      meta: Pick<LibraryAsset, 'storagePath' | 'cloudUrl' | 'syncStatus'>
    ) => {
      setLibraryAssets((prev) => {
        const next = prev.map((asset) =>
          asset.id === assetId ? { ...asset, ...meta } : asset
        );
        void saveLibraryAssetsToDb(libraryKey, next);
        return next;
      });
    },
    [libraryKey]
  );

  const createLibraryFolder = useCallback(
    (name: string): LibraryFolder | null => {
      const trimmed = name.trim().slice(0, 60);
      if (!trimmed) return null;
      const folder: LibraryFolder = {
        id: generateId('folder'),
        name: trimmed,
        createdAt: new Date().toISOString(),
      };
      const next = [...libraryFolders, folder].sort((a, b) => a.name.localeCompare(b.name));
      safeWriteStorage(libraryFoldersKey, next);
      setLibraryFolders(next);
      if (activeUid) {
        void syncUserLibraryFolder(activeUid, folder);
      }
      pushToast({ title: 'Folder created', description: folder.name, tone: 'success' });
      return folder;
    },
    [libraryFolders, libraryFoldersKey, activeUid, pushToast]
  );

  const renameLibraryFolder = useCallback(
    (id: string, nextName: string) => {
      const trimmed = nextName.trim().slice(0, 60);
      if (!trimmed) return;
      let updated: LibraryFolder | null = null;
      const next = libraryFolders
        .map((folder) => {
          if (folder.id !== id) return folder;
          updated = { ...folder, name: trimmed };
          return updated;
        })
        .sort((a, b) => a.name.localeCompare(b.name));
      safeWriteStorage(libraryFoldersKey, next);
      setLibraryFolders(next);
      if (activeUid && updated) {
        void syncUserLibraryFolder(activeUid, updated);
      }
    },
    [libraryFolders, libraryFoldersKey, activeUid]
  );

  const deleteLibraryFolder = useCallback(
    (id: string) => {
      const nextFolders = libraryFolders.filter((f) => f.id !== id);
      safeWriteStorage(libraryFoldersKey, nextFolders);
      setLibraryFolders(nextFolders);
      setLibraryAssets((prev) => {
        const nextAssets = prev.map((a) => (a.folderId === id ? { ...a, folderId: null } : a));
        void saveLibraryAssetsToDb(libraryKey, nextAssets).then(() => refreshStorage());
        return nextAssets;
      });
      if (activeUid) {
        void deleteUserLibraryFolder(activeUid, id);
      }
      pushToast({ title: 'Folder deleted', description: 'Assets inside were moved to Unfiled.', tone: 'neutral' });
    },
    [libraryFolders, libraryFoldersKey, libraryKey, activeUid, pushToast, refreshStorage]
  );

  const selectBrandProfile = useCallback(
    (profileId: string) => {
      setActiveBrandId(profileId);
      safeWriteStorage(activeBrandIdKey, profileId);
      const found = brandProfiles.find((p) => p.id === profileId);
      if (found) {
        safeWriteStorage(brandKitKey, found);
      }
    },
    [activeBrandIdKey, brandKitKey, brandProfiles]
  );

  const createBrandProfile = useCallback(
    (initial?: Partial<BrandProfile>): BrandProfile => {
      const created = createDefaultBrandProfile({
        ...initial,
        brandName: initial?.brandName ?? `Brand Profile ${brandProfiles.length + 1}`,
        updatedAt: new Date().toISOString(),
      });
      const next = [created, ...brandProfiles];
      safeWriteStorage(brandProfilesKey, next);
      safeWriteStorage(activeBrandIdKey, created.id);
      safeWriteStorage(brandKitKey, created);
      setBrandProfiles(next);
      setActiveBrandId(created.id);
      if (activeUid) {
        void syncUserBrandProfile(activeUid, created);
      }
      refreshStorage();
      pushToast({ title: 'Brand profile created', description: created.brandName, tone: 'success' });
      return created;
    },
    [brandProfiles, brandProfilesKey, activeBrandIdKey, brandKitKey, activeUid, refreshStorage, pushToast]
  );

  const duplicateBrandProfile = useCallback(
    (profileId: string): BrandProfile | null => {
      const source = brandProfiles.find((p) => p.id === profileId);
      if (!source) return null;
      return createBrandProfile({
        ...source,
        id: undefined,
        brandName: `${source.brandName || 'Brand'} (Copy)`,
      });
    },
    [brandProfiles, createBrandProfile]
  );

  const deleteBrandProfile = useCallback(
    (profileId: string) => {
      if (brandProfiles.length <= 1) {
        const fresh = createDefaultBrandProfile({ id: 'brand_default' });
        safeWriteStorage(brandProfilesKey, [fresh]);
        safeWriteStorage(activeBrandIdKey, fresh.id);
        safeWriteStorage(brandKitKey, fresh);
        setBrandProfiles([fresh]);
        setActiveBrandId(fresh.id);
        if (activeUid) void deleteUserBrandProfile(activeUid, profileId);
        pushToast({ title: 'Brand profile reset', tone: 'neutral' });
        return;
      }
      const next = brandProfiles.filter((p) => p.id !== profileId);
      const nextActive = next[0].id;
      safeWriteStorage(brandProfilesKey, next);
      safeWriteStorage(activeBrandIdKey, nextActive);
      safeWriteStorage(brandKitKey, next[0]);
      setBrandProfiles(next);
      setActiveBrandId(nextActive);
      if (activeUid) {
        void deleteUserBrandProfile(activeUid, profileId);
      }
      refreshStorage();
      pushToast({ title: 'Brand profile deleted', tone: 'neutral' });
    },
    [brandProfiles, brandProfilesKey, activeBrandIdKey, brandKitKey, activeUid, refreshStorage, pushToast]
  );

  const saveBrandKit = useCallback(
    (nextBrandKit: Omit<BrandKit, 'updatedAt'>): boolean => {
      const now = new Date().toISOString();
      const targetId = nextBrandKit.id || activeBrandId || brandProfiles[0]?.id || 'brand_default';
      const existing = brandProfiles.find((p) => p.id === targetId);
      const updatedProfile: BrandProfile = {
        id: targetId,
        brandName: nextBrandKit.brandName,
        businessDescription: nextBrandKit.businessDescription ?? existing?.businessDescription ?? '',
        tagline: nextBrandKit.tagline ?? existing?.tagline ?? '',
        logoDataUrl: nextBrandKit.logoDataUrl,
        logoName: nextBrandKit.logoName,
        primaryColor: nextBrandKit.primaryColor,
        secondaryColor: nextBrandKit.secondaryColor,
        accentColor: nextBrandKit.accentColor ?? existing?.accentColor ?? '#F59E0B',
        headingFont: nextBrandKit.headingFont,
        bodyFont: nextBrandKit.bodyFont,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      const nextProfiles = existing
        ? brandProfiles.map((p) => (p.id === targetId ? updatedProfile : p))
        : [updatedProfile, ...brandProfiles];
      const result = safeWriteStorage(brandProfilesKey, nextProfiles);
      if (!result.ok) {
        pushToast({ title: 'Brand profile not saved', description: result.error, tone: 'warning' });
        return false;
      }
      safeWriteStorage(brandKitKey, updatedProfile);
      safeWriteStorage(activeBrandIdKey, targetId);
      setBrandProfiles(nextProfiles);
      setActiveBrandId(targetId);
      if (activeUid) {
        void syncUserBrandProfile(activeUid, updatedProfile);
      }
      refreshStorage();
      pushToast({
        title: 'Brand profile saved',
        description: updatedProfile.brandName || 'Colors, description, and fonts updated.',
        tone: 'success',
      });
      return true;
    },
    [activeBrandId, brandProfiles, brandProfilesKey, brandKitKey, activeBrandIdKey, activeUid, pushToast, refreshStorage]
  );

  const resetBrandKit = useCallback(() => {
    const fresh = createDefaultBrandProfile({ id: activeBrandId || 'brand_default' });
    const next = brandProfiles.map((p) => (p.id === fresh.id ? fresh : p));
    safeWriteStorage(brandProfilesKey, next);
    safeWriteStorage(brandKitKey, fresh);
    setBrandProfiles(next);
    refreshStorage();
    pushToast({ title: 'Brand profile reset', description: 'Restored clean default values.', tone: 'neutral' });
  }, [activeBrandId, brandProfiles, brandProfilesKey, brandKitKey, pushToast, refreshStorage]);

  const createSocialPost = useCallback(
    (input: Omit<SocialPost, 'id' | 'createdAt' | 'updatedAt'>): SocialPost | null => {
      const now = new Date().toISOString();
      const post: SocialPost = {
        ...input,
        id: generateId('post'),
        title: input.title.trim() || 'Untitled Planned Post',
        createdAt: now,
        updatedAt: now,
      };
      const next = [...socialPosts, post].sort((a, b) =>
        a.scheduledDate.localeCompare(b.scheduledDate)
      );
      const res = safeWriteStorage(socialPostsKey, next);
      if (!res.ok) {
        pushToast({ title: 'Could not save planned post', description: res.error, tone: 'warning' });
        return null;
      }
      setSocialPosts(next);
      if (activeUid) {
        void syncUserSocialPost(activeUid, post);
      }
      refreshStorage();
      pushToast({ title: 'Post added to Social Planner', description: post.title, tone: 'success' });
      return post;
    },
    [socialPosts, socialPostsKey, activeUid, pushToast, refreshStorage]
  );

  const updateSocialPost = useCallback(
    (id: string, patch: Partial<Omit<SocialPost, 'id' | 'createdAt'>>) => {
      const now = new Date().toISOString();
      let updated: SocialPost | null = null;
      setSocialPosts((prev) => {
        const next = prev
          .map((p) => {
            if (p.id !== id) return p;
            updated = { ...p, ...patch, updatedAt: now };
            return updated;
          })
          .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
        safeWriteStorage(socialPostsKey, next);
        return next;
      });
      if (activeUid && updated) {
        void syncUserSocialPost(activeUid, updated);
      }
      refreshStorage();
    },
    [socialPostsKey, activeUid, refreshStorage]
  );

  const deleteSocialPost = useCallback(
    (id: string) => {
      const next = socialPosts.filter((p) => p.id !== id);
      safeWriteStorage(socialPostsKey, next);
      setSocialPosts(next);
      if (activeUid) {
        void deleteUserSocialPost(activeUid, id);
      }
      refreshStorage();
      pushToast({ title: 'Planned post removed', tone: 'neutral' });
    },
    [socialPosts, socialPostsKey, activeUid, refreshStorage, pushToast]
  );

  const openPlannerWithDraft = useCallback(
    (draft: {
      title?: string;
      caption?: string;
      hashtags?: string;
      linkedProjectId?: string;
    }) => {
      setPlannerDraftPrefill(draft);
      navigate('planner');
    },
    [navigate]
  );

  const clearPlannerDraftPrefill = useCallback(() => {
    setPlannerDraftPrefill(null);
  }, []);

  const updateSettings = useCallback(
    (patch: Partial<WorkspaceSettings>) => {
      const next = { ...settings, ...patch };
      safeWriteStorage(settingsKey, next);
      setSettings(next);
      refreshStorage();
    },
    [settings, settingsKey, refreshStorage]
  );

  const clearAllLocalData = useCallback(() => {
    [
      projectsKey,
      aiPromptsKey,
      favTemplatesKey,
      templateUsageKey,
      libraryKey,
      libraryFoldersKey,
      brandKitKey,
      brandProfilesKey,
      activeBrandIdKey,
      socialPostsKey,
      settingsKey,
    ].forEach((key) => {
      try {
        window.localStorage.removeItem(key);
      } catch {
        // Ignore storage removal failure
      }
    });
    const freshProfile = createDefaultBrandProfile({ id: 'brand_default' });
    setProjects([]);
    setAiPromptHistory([]);
    setSelectedProject(null);
    setActiveEditorProjectId(null);
    setFavoriteTemplateIds([]);
    setTemplateUsageCounts({});
    setLibraryAssets([]);
    setLibraryFolders([]);
    setBrandProfiles([freshProfile]);
    setActiveBrandId(freshProfile.id);
    setSocialPosts([]);
    setSettings(DEFAULT_SETTINGS);
    void Promise.all([
      clearAllProjectDocuments(),
      clearLibraryAssetsFromDb(libraryKey),
    ]).finally(() => refreshStorage());
    pushToast({
      title: 'Local workspace cleared',
      description: 'All projects, canvas files, assets, brand profiles, planned posts, and preferences were reset.',
      tone: 'neutral',
    });
  }, [
    projectsKey,
    aiPromptsKey,
    favTemplatesKey,
    templateUsageKey,
    libraryKey,
    libraryFoldersKey,
    brandKitKey,
    brandProfilesKey,
    activeBrandIdKey,
    socialPostsKey,
    settingsKey,
    pushToast,
    refreshStorage,
  ]);

  const openLegalModal = useCallback((tab: LegalDocTab) => {
    setLegalModalTab(tab);
  }, []);

  const closeLegalModal = useCallback(() => {
    setLegalModalTab(null);
  }, []);

  const openFeedbackModal = useCallback((preset?: FeedbackModalPreset) => {
    setFeedbackModalPreset(preset ?? null);
    setFeedbackModalOpen(true);
  }, []);

  const closeFeedbackModal = useCallback(() => {
    setFeedbackModalOpen(false);
    setFeedbackModalPreset(null);
  }, []);

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      activeSection,
      navigate,
      templateCategoryFilter,
      setTemplateCategoryFilter,
      openTemplatesWithCategory,
      libraryTabFilter,
      setLibraryTabFilter,
      openLibraryWithTab,
      createScreenMode,
      setCreateScreenMode,
      openCreateWithMode,
      aiGeneratorMode,
      setAiGeneratorMode,
      openCreateWithAIMode,
      activeEditorProjectId,
      activeEditorProject,
      openProjectInEditor,
      closeEditor,
      projects,
      selectedProject,
      setSelectedProject,
      createProject,
      createProjectFromDocument,
      resizeProjectMetadata,
      renameProject,
      markProjectSaved,
      duplicateProject,
      toggleProjectFavorite,
      deleteProject,
      aiPromptHistory,
      addAIPromptHistory,
      deleteAIPromptHistory,
      favoriteTemplateIds,
      toggleTemplateFavorite,
      templateUsageCounts,
      recordTemplateUsage,
      libraryAssets,
      libraryFolders,
      addImageAsset,
      addColorBackdropAsset,
      renameLibraryAsset,
      toggleAssetFavorite,
      deleteLibraryAsset,
      moveAssetToFolder,
      updateLibraryAssetCloudMeta,
      createLibraryFolder,
      renameLibraryFolder,
      deleteLibraryFolder,
      brandKit,
      brandProfiles,
      activeBrandId,
      selectBrandProfile,
      createBrandProfile,
      duplicateBrandProfile,
      deleteBrandProfile,
      saveBrandKit,
      resetBrandKit,
      socialPosts,
      createSocialPost,
      updateSocialPost,
      deleteSocialPost,
      plannerDraftPrefill,
      openPlannerWithDraft,
      clearPlannerDraftPrefill,
      settings,
      updateSettings,
      resolvedTheme,
      storageBreakdown,
      clearAllLocalData,
      legalModalTab,
      openLegalModal,
      closeLegalModal,
      feedbackModalOpen,
      feedbackModalPreset,
      openFeedbackModal,
      closeFeedbackModal,
      toasts,
      pushToast,
      dismissToast,
    }),
    [
      activeSection,
      navigate,
      templateCategoryFilter,
      openTemplatesWithCategory,
      libraryTabFilter,
      openLibraryWithTab,
      createScreenMode,
      openCreateWithMode,
      aiGeneratorMode,
      openCreateWithAIMode,
      activeEditorProjectId,
      activeEditorProject,
      openProjectInEditor,
      closeEditor,
      projects,
      selectedProject,
      createProject,
      createProjectFromDocument,
      resizeProjectMetadata,
      renameProject,
      markProjectSaved,
      duplicateProject,
      toggleProjectFavorite,
      deleteProject,
      aiPromptHistory,
      addAIPromptHistory,
      deleteAIPromptHistory,
      favoriteTemplateIds,
      toggleTemplateFavorite,
      templateUsageCounts,
      recordTemplateUsage,
      libraryAssets,
      libraryFolders,
      addImageAsset,
      addColorBackdropAsset,
      renameLibraryAsset,
      toggleAssetFavorite,
      deleteLibraryAsset,
      moveAssetToFolder,
      updateLibraryAssetCloudMeta,
      createLibraryFolder,
      renameLibraryFolder,
      deleteLibraryFolder,
      brandKit,
      brandProfiles,
      activeBrandId,
      selectBrandProfile,
      createBrandProfile,
      duplicateBrandProfile,
      deleteBrandProfile,
      saveBrandKit,
      resetBrandKit,
      socialPosts,
      createSocialPost,
      updateSocialPost,
      deleteSocialPost,
      plannerDraftPrefill,
      openPlannerWithDraft,
      clearPlannerDraftPrefill,
      settings,
      updateSettings,
      resolvedTheme,
      storageBreakdown,
      clearAllLocalData,
      legalModalTab,
      openLegalModal,
      closeLegalModal,
      feedbackModalOpen,
      feedbackModalPreset,
      openFeedbackModal,
      closeFeedbackModal,
      toasts,
      pushToast,
      dismissToast,
    ]
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used inside a WorkspaceProvider.');
  }
  return ctx;
}
