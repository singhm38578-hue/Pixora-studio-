import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';
import {
  clearAllProjectDocuments,
  deleteProjectDocument,
  duplicateProjectDocument,
  getTotalEditorDbBytes,
  saveProjectDocument,
} from '../lib/editorDb';
import {
  deleteUserProjectMetadata,
  fetchUserProjects,
  syncUserProjectMetadata,
} from '../lib/firestoreWorkspace';
import { detectBrowserTimezone, detectDefaultCurrency } from '../lib/saas/plans';
import { getPathForSection, resolveSectionFromPathname } from '../lib/routes';
import {
  calculateStorageBreakdown,
  DEFAULT_BRAND_KIT,
  DEFAULT_SETTINGS,
  generateId,
  getUserScopedKey,
  safeReadStorage,
  safeWriteStorage,
  STORAGE_KEYS,
} from '../lib/storage';
import type { AIPromptHistoryItem } from '../types/ai';
import type { LegalDocTab } from '../types/saas';
import type {
  BrandKit,
  DesignFormatId,
  LibraryAsset,
  LibraryCategory,
  LibraryFilterTab,
  NavSection,
  Project,
  ProjectDocument,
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
  addImageAsset: (input: {
    name: string;
    category: LibraryCategory;
    dataUrl: string;
    width: number;
    height: number;
    sizeBytes: number;
    mimeType: string;
  }) => LibraryAsset | null;
  addColorBackdropAsset: (name: string, colorValue: string) => LibraryAsset | null;
  renameLibraryAsset: (id: string, nextName: string) => void;
  toggleAssetFavorite: (id: string) => void;
  deleteLibraryAsset: (id: string) => void;

  brandKit: BrandKit;
  saveBrandKit: (nextBrandKit: Omit<BrandKit, 'updatedAt'>) => boolean;
  resetBrandKit: () => void;

  settings: WorkspaceSettings;
  updateSettings: (patch: Partial<WorkspaceSettings>) => void;
  resolvedTheme: 'light' | 'dark';

  storageBreakdown: StorageBreakdown;
  clearAllLocalData: () => void;

  legalModalTab: LegalDocTab | null;
  openLegalModal: (tab: LegalDocTab) => void;
  closeLegalModal: () => void;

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
  const brandKitKey = useMemo(() => getUserScopedKey(STORAGE_KEYS.BRAND_KIT, activeUid), [activeUid]);
  const settingsKey = useMemo(() => getUserScopedKey(STORAGE_KEYS.SETTINGS, activeUid), [activeUid]);

  const [activeSection, setActiveSection] = useState<NavSection>(() =>
    typeof window !== 'undefined' ? resolveSectionFromPathname(window.location.pathname) : 'home'
  );
  const [createScreenMode, setCreateScreenMode] = useState<'ai' | 'blank'>('ai');
  const [activeEditorProjectId, setActiveEditorProjectId] = useState<string | null>(null);
  const [templateCategoryFilter, setTemplateCategoryFilter] = useState<TemplateCategory>('all');
  const [libraryTabFilter, setLibraryTabFilter] = useState<LibraryFilterTab>('all');
  const [legalModalTab, setLegalModalTab] = useState<LegalDocTab | null>(null);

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

  const [brandKit, setBrandKit] = useState<BrandKit>(() =>
    safeReadStorage<BrandKit>(brandKitKey, DEFAULT_BRAND_KIT)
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
    setLibraryAssets(safeReadStorage<LibraryAsset[]>(libraryKey, []));
    setBrandKit(safeReadStorage<BrandKit>(brandKitKey, DEFAULT_BRAND_KIT));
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
  }, [projectsKey, aiPromptsKey, favTemplatesKey, templateUsageKey, libraryKey, brandKitKey, settingsKey]);

  // Hydrate authenticated user's isolated cloud projects from Firestore on sign-in / refresh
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

    return () => {
      cancelled = true;
    };
  }, [activeUid, firebaseConfigured, projectsKey]);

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
    void getTotalEditorDbBytes()
      .then((dbBytes) => {
        setStorageBreakdown(calculateStorageBreakdown(dbBytes, activeUid));
      })
      .catch(() => {
        setStorageBreakdown(calculateStorageBreakdown(0, activeUid));
      });
  }, [activeUid]);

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
        createdAt: new Date().toISOString(),
      };
      const next = [asset, ...libraryAssets];
      const result = safeWriteStorage(libraryKey, next);
      if (!result.ok) {
        pushToast({
          title: 'Library storage full',
          description: result.error,
          tone: 'warning',
        });
        return null;
      }
      setLibraryAssets(next);
      refreshStorage();
      pushToast({ title: 'Added to Creative Library', description: asset.name, tone: 'success' });
      return asset;
    },
    [libraryAssets, libraryKey, pushToast, refreshStorage]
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
        createdAt: new Date().toISOString(),
      };
      const next = [asset, ...libraryAssets];
      const result = safeWriteStorage(libraryKey, next);
      if (!result.ok) {
        pushToast({ title: 'Could not save backdrop', description: result.error, tone: 'warning' });
        return null;
      }
      setLibraryAssets(next);
      refreshStorage();
      pushToast({ title: 'Backdrop saved', description: asset.name, tone: 'success' });
      return asset;
    },
    [libraryAssets, libraryKey, pushToast, refreshStorage]
  );

  const renameLibraryAsset = useCallback(
    (id: string, nextName: string) => {
      const trimmed = nextName.trim();
      if (!trimmed) return;
      const next = libraryAssets.map((asset) =>
        asset.id === id ? { ...asset, name: trimmed } : asset
      );
      safeWriteStorage(libraryKey, next);
      setLibraryAssets(next);
      refreshStorage();
      pushToast({ title: 'Asset renamed', description: trimmed, tone: 'neutral' });
    },
    [libraryAssets, libraryKey, pushToast, refreshStorage]
  );

  const toggleAssetFavorite = useCallback(
    (id: string) => {
      const next = libraryAssets.map((asset) =>
        asset.id === id ? { ...asset, favorite: !asset.favorite } : asset
      );
      safeWriteStorage(libraryKey, next);
      setLibraryAssets(next);
      refreshStorage();
    },
    [libraryAssets, libraryKey, refreshStorage]
  );

  const deleteLibraryAsset = useCallback(
    (id: string) => {
      const target = libraryAssets.find((a) => a.id === id);
      const next = libraryAssets.filter((asset) => asset.id !== id);
      safeWriteStorage(libraryKey, next);
      setLibraryAssets(next);
      refreshStorage();
      if (target) {
        pushToast({ title: 'Asset removed', description: target.name, tone: 'neutral' });
      }
    },
    [libraryAssets, libraryKey, pushToast, refreshStorage]
  );

  const saveBrandKit = useCallback(
    (nextBrandKit: Omit<BrandKit, 'updatedAt'>): boolean => {
      const payload: BrandKit = {
        ...nextBrandKit,
        updatedAt: new Date().toISOString(),
      };
      const result = safeWriteStorage(brandKitKey, payload);
      if (!result.ok) {
        pushToast({ title: 'Brand Kit not saved', description: result.error, tone: 'warning' });
        return false;
      }
      setBrandKit(payload);
      refreshStorage();
      pushToast({
        title: 'Brand Kit saved',
        description: payload.brandName ? payload.brandName : 'Colors and fonts updated locally.',
        tone: 'success',
      });
      return true;
    },
    [brandKitKey, pushToast, refreshStorage]
  );

  const resetBrandKit = useCallback(() => {
    safeWriteStorage(brandKitKey, DEFAULT_BRAND_KIT);
    setBrandKit(DEFAULT_BRAND_KIT);
    refreshStorage();
    pushToast({ title: 'Brand Kit reset', description: 'Restored clean default values.', tone: 'neutral' });
  }, [brandKitKey, pushToast, refreshStorage]);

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
      brandKitKey,
      settingsKey,
    ].forEach((key) => {
      try {
        window.localStorage.removeItem(key);
      } catch {
        // Ignore storage removal failure
      }
    });
    setProjects([]);
    setAiPromptHistory([]);
    setSelectedProject(null);
    setActiveEditorProjectId(null);
    setFavoriteTemplateIds([]);
    setTemplateUsageCounts({});
    setLibraryAssets([]);
    setBrandKit(DEFAULT_BRAND_KIT);
    setSettings(DEFAULT_SETTINGS);
    void clearAllProjectDocuments().finally(() => refreshStorage());
    pushToast({
      title: 'Local workspace cleared',
      description: 'All projects, canvas files, assets, brand settings, and preferences were reset.',
      tone: 'neutral',
    });
  }, [
    projectsKey,
    aiPromptsKey,
    favTemplatesKey,
    templateUsageKey,
    libraryKey,
    brandKitKey,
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
      addImageAsset,
      addColorBackdropAsset,
      renameLibraryAsset,
      toggleAssetFavorite,
      deleteLibraryAsset,
      brandKit,
      saveBrandKit,
      resetBrandKit,
      settings,
      updateSettings,
      resolvedTheme,
      storageBreakdown,
      clearAllLocalData,
      legalModalTab,
      openLegalModal,
      closeLegalModal,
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
      addImageAsset,
      addColorBackdropAsset,
      renameLibraryAsset,
      toggleAssetFavorite,
      deleteLibraryAsset,
      brandKit,
      saveBrandKit,
      resetBrandKit,
      settings,
      updateSettings,
      resolvedTheme,
      storageBreakdown,
      clearAllLocalData,
      legalModalTab,
      openLegalModal,
      closeLegalModal,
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
