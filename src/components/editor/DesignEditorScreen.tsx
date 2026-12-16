import { useCallback, useEffect, useRef, useState } from 'react';
import { ActiveSelection, Canvas, FabricImage, FabricObject, Rect, Textbox } from 'fabric';
import {
  ArrowLeft,
  Download,
  Images,
  Layers,
  LayoutTemplate,
  Palette,
  Redo2,
  RotateCcw,
  Save,
  Shapes,
  SlidersHorizontal,
  Sparkles,
  Type,
  Undo2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { calculateAspectRatio } from '../../data/presets';
import { getStarterTemplateById } from '../../data/starterTemplates';
import {
  requestEditDesign,
  requestQualityCheck,
  requestSmartResize,
} from '../../lib/aiClient';
import {
  applyAIEditPlanToCanvas,
  buildResizedProjectDocument,
  computeLocalQualityMetrics,
  extractCanvasSnapshot,
} from '../../lib/editor/aiCanvasEngine';
import {
  clearProjectDraft,
  getProjectDocument,
  getProjectDraft,
  saveProjectDocument,
  saveProjectDraft,
  type ProjectRecoveryDraft,
} from '../../lib/editorDb';
import { generateId, processImageFile } from '../../lib/storage';
import {
  applyCanvasBackground,
  applyImageCropPreset,
  applyLockState,
  configureFabricDefaults,
  createImageElementFromUrl,
  createShapeElement,
  createTextElement,
  dataUrlToFile,
  ensureObjectMetadata,
  extractLayers,
  findObjectByPixoraId,
  fitImageIntoFrame,
  generateThumbnailDataUrl,
  getSelectedObjectsList,
  lockImageAspectControls,
  renderDesignForExport,
  replaceImageSource,
  serializeCanvasState,
  setImageFitMode,
  triggerImageDownload,
  validateImageUploadFile,
  type PixoraFabricObject,
} from '../../lib/editor/fabricHelpers';
import { applyStarterTemplateToCanvas } from '../../lib/editor/templateBuilder';
import type { AIEditPlan, AIQualityReport } from '../../types/ai';
import type {
  CanvasBackgroundConfig,
  DesignFormatId,
  EditorLayerItem,
  EditorToolTab,
  ExportFormat,
  ImageCropPreset,
  Project,
  ShapeKind,
  StarterTemplate,
} from '../../types/workspace';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import {
  CustomerPhotoUploadModal,
  type CustomerPhotoSelection,
} from '../ui/CustomerPhotoUploadModal';
import { EditorAIToolsPanel } from './EditorAIToolsPanel';
import { EditorLeftPanel } from './EditorLeftPanel';
import {
  EditorPropertiesPanel,
  type SelectedElementSnapshot,
} from './EditorPropertiesPanel';
import { ExportModal } from './ExportModal';

interface PlaceholderOverlayBox {
  id: string;
  name: string;
  hint: string;
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
  aspectRatio: number;
}

interface EditorPhotoModalState {
  mode: 'fill-placeholder' | 'replace-image' | 'add-new';
  targetId?: string;
  frameAspectRatio: number;
  initialFitMode: 'cover' | 'contain';
}

interface HistoryEntry {
  canvasJson: Record<string, unknown>;
  background: CanvasBackgroundConfig;
}

const MAX_HISTORY_ENTRIES = 35;
const HISTORY_DEBOUNCE_MS = 320;
const AUTOSAVE_DRAFT_DELAY_MS = 2400;

const EMPTY_SELECTION: SelectedElementSnapshot = {
  count: 0,
  type: 'none',
  left: 0,
  top: 0,
  width: 0,
  height: 0,
  angle: 0,
  opacity: 1,
  locked: false,
};

const LEFT_RAIL_TABS: Array<{
  id: EditorToolTab;
  label: string;
  shortLabel: string;
  icon: typeof Type;
}> = [
  { id: 'ai', label: 'AI Studio', shortLabel: 'AI', icon: Sparkles },
  { id: 'text', label: 'Text', shortLabel: 'Text', icon: Type },
  { id: 'shapes', label: 'Shapes', shortLabel: 'Shapes', icon: Shapes },
  { id: 'images', label: 'Images', shortLabel: 'Images', icon: Images },
  { id: 'backgrounds', label: 'Background', shortLabel: 'Bg', icon: Palette },
  { id: 'templates', label: 'Templates', shortLabel: 'Starters', icon: LayoutTemplate },
  { id: 'layers', label: 'Layers', shortLabel: 'Layers', icon: Layers },
];

interface DesignEditorScreenProps {
  project: Project;
  onExit: () => void;
}

export function DesignEditorScreen({ project, onExit }: DesignEditorScreenProps) {
  const {
    brandKit,
    libraryAssets,
    addImageAsset,
    renameProject,
    markProjectSaved,
    createProjectFromDocument,
    resizeProjectMetadata,
    openProjectInEditor,
    pushToast,
    settings,
  } = useWorkspace();
  const { recordActivityEvent } = useAuth();

  const canvasElRef = useRef<HTMLCanvasElement | null>(null);
  const fabricRef = useRef<Canvas | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  // Keep initial project backdrop/template in refs so saving backdrop changes never recreates the canvas
  const initialBackdropRef = useRef<string>(project.backdropColor || '#FFFFFF');
  const initialTemplateIdRef = useRef<string | undefined>(project.templateId);

  const historyRef = useRef<HistoryEntry[]>([]);
  const historyIndexRef = useRef<number>(-1);
  const isRestoringRef = useRef<boolean>(false);
  const historyDebounceTimerRef = useRef<number | null>(null);
  const autosaveTimerRef = useRef<number | null>(null);

  const backgroundRef = useRef<CanvasBackgroundConfig>({
    type: 'solid',
    color: project.backdropColor || '#FFFFFF',
    gradientStart: '#FFFFFF',
    gradientEnd: '#ECEBF5',
    gradientAngle: 135,
    imageDataUrl: null,
  });

  const [designTitle, setDesignTitle] = useState(project.title);
  const [activeLeftTab, setActiveLeftTab] = useState<EditorToolTab>('text');
  const [mobileSheet, setMobileSheet] = useState<EditorToolTab | 'properties' | null>(null);
  const [zoom, setZoom] = useState(0.5);
  const [fitZoom, setFitZoom] = useState(0.5);

  const [background, setBackground] = useState<CanvasBackgroundConfig>(backgroundRef.current);
  const [layers, setLayers] = useState<EditorLayerItem[]>([]);
  const [selectedLayerIds, setSelectedLayerIds] = useState<string[]>([]);
  const [selection, setSelection] = useState<SelectedElementSnapshot>(EMPTY_SELECTION);

  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [canvasRevision, setCanvasRevision] = useState(0);
  const [isDirty, setIsDirty] = useState(false);
  const [draftStatus, setDraftStatus] = useState<'saved' | 'dirty' | 'autosaved'>('saved');
  const [recoveryDraft, setRecoveryDraft] = useState<ProjectRecoveryDraft | null>(null);
  const [isLoadingCanvas, setIsLoadingCanvas] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [exportOpen, setExportOpen] = useState(false);
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const [pendingTemplate, setPendingTemplate] = useState<StarterTemplate | null>(null);
  const [placeholderOverlays, setPlaceholderOverlays] = useState<PlaceholderOverlayBox[]>([]);
  const [photoModal, setPhotoModal] = useState<EditorPhotoModalState | null>(null);

  useEffect(() => {
    setDesignTitle(project.title);
  }, [project.title]);

  const flushActiveTextEditing = useCallback(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const active = canvas.getActiveObject();
    if (active instanceof Textbox && active.isEditing) {
      active.exitEditing();
      canvas.requestRenderAll();
    }
  }, []);

  const syncSelectionState = useCallback(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;

    const active = canvas.getActiveObject();
    if (!active) {
      setSelection(EMPTY_SELECTION);
      setSelectedLayerIds([]);
      return;
    }

    if (active instanceof ActiveSelection) {
      const items = active.getObjects();
      setSelectedLayerIds(
        items.map((item) => ensureObjectMetadata(item).pixoraId!).filter(Boolean)
      );
      setSelection({
        count: items.length,
        type: 'multi',
        left: active.left ?? 0,
        top: active.top ?? 0,
        width: active.getScaledWidth(),
        height: active.getScaledHeight(),
        angle: active.angle ?? 0,
        opacity: active.opacity ?? 1,
        locked: false,
      });
      return;
    }

    const meta = ensureObjectMetadata(active);
    setSelectedLayerIds([meta.pixoraId!]);

    const rawType = (active.type || '').toLowerCase();
    const isText = active instanceof Textbox || rawType === 'textbox' || rawType === 'i-text';
    const isImage = active instanceof FabricImage || rawType === 'image';
    const isLine = rawType === 'line';
    const isRect = active instanceof Rect || rawType === 'rect';

    const fillVal = typeof active.fill === 'string' ? active.fill : '#18181B';
    const strokeVal = typeof active.stroke === 'string' ? active.stroke : '#18181B';

    setSelection({
      count: 1,
      id: meta.pixoraId,
      name: meta.pixoraName,
      type: isText ? 'text' : isImage ? 'image' : isLine ? 'line' : 'shape',
      left: active.left ?? 0,
      top: active.top ?? 0,
      width: active.getScaledWidth(),
      height: active.getScaledHeight(),
      angle: active.angle ?? 0,
      opacity: active.opacity ?? 1,
      locked: Boolean(meta.pixoraLocked),
      text: isText ? (active as Textbox).text : undefined,
      fontFamily: isText ? String((active as Textbox).fontFamily || '') : undefined,
      fontSize: isText ? Number((active as Textbox).fontSize || 32) : undefined,
      fontWeight: isText ? String((active as Textbox).fontWeight || '400') : undefined,
      fontStyle: isText ? String((active as Textbox).fontStyle || 'normal') : undefined,
      textAlign: isText
        ? ((active as Textbox).textAlign as 'left' | 'center' | 'right') || 'left'
        : undefined,
      fill: fillVal,
      charSpacing: isText ? Number((active as Textbox).charSpacing || 0) : undefined,
      textBackgroundColor: isText
        ? String((active as Textbox).backgroundColor || '')
        : undefined,
      stroke: strokeVal,
      strokeWidth: Number(active.strokeWidth ?? 0),
      rx: isRect ? Number((active as Rect).rx ?? 0) : undefined,
      isRect,
      isImagePlaceholder: meta.pixoraRole === 'image-placeholder',
      placeholderHint: meta.pixoraPlaceholderHint,
      cropPreset: isImage ? meta.pixoraCropPreset ?? 'original' : undefined,
      imageFit: isImage ? meta.pixoraImageFit ?? 'cover' : undefined,
    });
  }, []);

  const syncLayers = useCallback(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    setLayers(extractLayers(canvas));

    const safeW = Math.max(1, project.width);
    const safeH = Math.max(1, project.height);
    const nextOverlays: PlaceholderOverlayBox[] = [];
    for (const rawObj of canvas.getObjects()) {
      const meta = ensureObjectMetadata(rawObj);
      if (meta.pixoraRole === 'image-placeholder' && rawObj.visible !== false) {
        const bounds = rawObj.getBoundingRect();
        if (bounds.width >= 32 && bounds.height >= 32) {
          nextOverlays.push({
            id: meta.pixoraId!,
            name: meta.pixoraName || 'Photo Frame',
            hint: meta.pixoraPlaceholderHint || 'Upload your photo',
            leftPct: Math.max(0, Math.min(95, (bounds.left / safeW) * 100)),
            topPct: Math.max(0, Math.min(95, (bounds.top / safeH) * 100)),
            widthPct: Math.max(8, Math.min(100, (bounds.width / safeW) * 100)),
            heightPct: Math.max(8, Math.min(100, (bounds.height / safeH) * 100)),
            aspectRatio: bounds.width / Math.max(1, bounds.height),
          });
        }
      }
    }
    setPlaceholderOverlays(nextOverlays);
  }, [project.width, project.height]);

  const updateHistoryFlags = useCallback(() => {
    setCanUndo(historyIndexRef.current > 0);
    setCanRedo(historyIndexRef.current < historyRef.current.length - 1);
  }, []);

  const scheduleAutosaveDraft = useCallback(() => {
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
    }
    autosaveTimerRef.current = window.setTimeout(() => {
      autosaveTimerRef.current = null;
      const canvas = fabricRef.current;
      if (!canvas || isRestoringRef.current) return;

      const canvasJson = serializeCanvasState(canvas);
      const bgSnapshot = { ...backgroundRef.current };
      void saveProjectDraft({
        projectId: project.id,
        canvasJson,
        background: bgSnapshot,
        width: project.width,
        height: project.height,
        updatedAt: new Date().toISOString(),
      }).then((res) => {
        if (res.ok) {
          setDraftStatus('autosaved');
        }
      });
    }, AUTOSAVE_DRAFT_DELAY_MS);
  }, [project.id, project.width, project.height]);

  const commitHistorySnapshot = useCallback(
    (markDirty = true, nextBg?: CanvasBackgroundConfig) => {
      const canvas = fabricRef.current;
      if (!canvas || isRestoringRef.current) return;

      if (historyDebounceTimerRef.current !== null) {
        window.clearTimeout(historyDebounceTimerRef.current);
        historyDebounceTimerRef.current = null;
      }

      const bgToStore = nextBg ?? backgroundRef.current;
      const snapshot: HistoryEntry = {
        canvasJson: serializeCanvasState(canvas),
        background: { ...bgToStore },
      };

      const truncated = historyRef.current.slice(0, historyIndexRef.current + 1);
      truncated.push(snapshot);
      if (truncated.length > MAX_HISTORY_ENTRIES) {
        truncated.shift();
      }
      historyRef.current = truncated;
      historyIndexRef.current = truncated.length - 1;
      updateHistoryFlags();
      syncLayers();
      syncSelectionState();
      setCanvasRevision((rev) => rev + 1);
      if (markDirty) {
        setIsDirty(true);
        setDraftStatus('dirty');
        scheduleAutosaveDraft();
      }
    },
    [scheduleAutosaveDraft, syncLayers, syncSelectionState, updateHistoryFlags]
  );

  // Coalesces high-frequency slider drags and text typing into a single undo snapshot
  const scheduleHistoryCommit = useCallback(() => {
    syncLayers();
    syncSelectionState();
    setIsDirty(true);
    setDraftStatus('dirty');
    scheduleAutosaveDraft();

    if (historyDebounceTimerRef.current !== null) {
      window.clearTimeout(historyDebounceTimerRef.current);
    }
    historyDebounceTimerRef.current = window.setTimeout(() => {
      historyDebounceTimerRef.current = null;
      commitHistorySnapshot(true);
    }, HISTORY_DEBOUNCE_MS);
  }, [commitHistorySnapshot, scheduleAutosaveDraft, syncLayers, syncSelectionState]);

  const computeFitZoom = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return 0.5;
    const padX = window.innerWidth < 1024 ? 28 : 72;
    const padY = window.innerWidth < 1024 ? 28 : 72;
    const availW = Math.max(220, stage.clientWidth - padX);
    const availH = Math.max(220, stage.clientHeight - padY);
    const nextFit = Math.min(availW / project.width, availH / project.height, 1);
    return Math.max(0.15, Number(nextFit.toFixed(3)));
  }, [project.width, project.height]);

  const applyZoomToCanvas = useCallback(
    (nextZoom: number) => {
      const clamped = Math.max(0.15, Math.min(2, Number(nextZoom.toFixed(3))));
      setZoom(clamped);
      const canvas = fabricRef.current;
      if (!canvas) return;
      canvas.setDimensions({
        width: Math.max(1, Math.round(project.width * clamped)),
        height: Math.max(1, Math.round(project.height * clamped)),
      });
      canvas.setZoom(clamped);
      canvas.requestRenderAll();
    },
    [project.width, project.height]
  );

  // Initialize Fabric.js Canvas strictly per project identity & dimensions (never on save/rename!)
  useEffect(() => {
    configureFabricDefaults();
    const canvasEl = canvasElRef.current;
    if (!canvasEl) return;

    let disposed = false;
    const initialZoom = computeFitZoom();
    setFitZoom(initialZoom);
    setZoom(initialZoom);

    const canvas = new Canvas(canvasEl, {
      width: Math.max(1, Math.round(project.width * initialZoom)),
      height: Math.max(1, Math.round(project.height * initialZoom)),
      backgroundColor: initialBackdropRef.current,
      preserveObjectStacking: true,
      selection: true,
      stopContextMenu: true,
    });
    canvas.setZoom(initialZoom);
    fabricRef.current = canvas;

    const handleSelection = () => syncSelectionState();
    const handleModified = () => {
      if (isRestoringRef.current) return;
      commitHistorySnapshot(true);
    };
    const handleTextChanged = () => {
      if (isRestoringRef.current) return;
      const active = canvas.getActiveObject();
      if (active instanceof Textbox) {
        const meta = ensureObjectMetadata(active);
        const firstLine = (active.text || '').trim().split('\n')[0];
        if (firstLine) {
          meta.pixoraName = firstLine.slice(0, 26);
        }
      }
      syncLayers();
      syncSelectionState();
      setIsDirty(true);
      setDraftStatus('dirty');
      scheduleAutosaveDraft();
    };
    const handleTextExited = () => {
      if (isRestoringRef.current) return;
      commitHistorySnapshot(true);
    };

    canvas.on('selection:created', handleSelection);
    canvas.on('selection:updated', handleSelection);
    canvas.on('selection:cleared', handleSelection);
    canvas.on('object:modified', handleModified);
    canvas.on('text:changed', handleTextChanged);
    canvas.on('text:editing:exited', handleTextExited);

    const hydrate = async () => {
      setIsLoadingCanvas(true);
      setLoadError(null);
      setRecoveryDraft(null);
      isRestoringRef.current = true;

      try {
        const [savedDoc, pendingDraft] = await Promise.all([
          getProjectDocument(project.id),
          getProjectDraft(project.id),
        ]);
        if (disposed) return;

        if (savedDoc && savedDoc.canvasJson) {
          await canvas.loadFromJSON(savedDoc.canvasJson);
          if (disposed) return;
          canvas.getObjects().forEach((obj) => {
            const meta = ensureObjectMetadata(obj);
            if (obj instanceof FabricImage) {
              lockImageAspectControls(obj);
            }
            if (meta.pixoraLocked) {
              applyLockState(obj, true);
            }
          });
          backgroundRef.current = savedDoc.background;
          setBackground(savedDoc.background);
          await applyCanvasBackground(canvas, savedDoc.background, project.width, project.height);
        } else {
          const starter = getStarterTemplateById(initialTemplateIdRef.current);
          if (starter) {
            const starterBg = await applyStarterTemplateToCanvas(
              canvas,
              starter,
              project.width,
              project.height
            );
            if (disposed) return;
            backgroundRef.current = starterBg;
            setBackground(starterBg);
          } else {
            const cleanBg: CanvasBackgroundConfig = {
              type: 'solid',
              color: initialBackdropRef.current,
              gradientStart: '#FFFFFF',
              gradientEnd: '#ECEBF5',
              gradientAngle: 135,
              imageDataUrl: null,
            };
            backgroundRef.current = cleanBg;
            setBackground(cleanBg);
            await applyCanvasBackground(canvas, cleanBg, project.width, project.height);
          }
        }

        // Offer honest recovery if a newer autosaved draft exists on this device
        if (pendingDraft) {
          const savedTime = savedDoc ? new Date(savedDoc.updatedAt).getTime() : 0;
          const draftTime = new Date(pendingDraft.updatedAt).getTime();
          if (draftTime > savedTime) {
            setRecoveryDraft(pendingDraft);
          } else {
            void clearProjectDraft(project.id);
          }
        }

        const freshFit = computeFitZoom();
        setFitZoom(freshFit);
        setZoom(freshFit);
        canvas.setDimensions({
          width: Math.max(1, Math.round(project.width * freshFit)),
          height: Math.max(1, Math.round(project.height * freshFit)),
        });
        canvas.setZoom(freshFit);
        canvas.requestRenderAll();

        historyRef.current = [
          {
            canvasJson: serializeCanvasState(canvas),
            background: { ...backgroundRef.current },
          },
        ];
        historyIndexRef.current = 0;
        updateHistoryFlags();
        syncLayers();
        syncSelectionState();
        setIsDirty(false);
        setDraftStatus('saved');
      } catch (err) {
        if (!disposed) {
          setLoadError(
            err instanceof Error ? err.message : 'Unable to load this design canvas.'
          );
        }
      } finally {
        isRestoringRef.current = false;
        if (!disposed) {
          setIsLoadingCanvas(false);
        }
      }
    };

    void hydrate();

    return () => {
      disposed = true;
      if (historyDebounceTimerRef.current !== null) {
        window.clearTimeout(historyDebounceTimerRef.current);
      }
      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current);
      }
      canvas.off('selection:created', handleSelection);
      canvas.off('selection:updated', handleSelection);
      canvas.off('selection:cleared', handleSelection);
      canvas.off('object:modified', handleModified);
      canvas.off('text:changed', handleTextChanged);
      canvas.off('text:editing:exited', handleTextExited);
      fabricRef.current = null;
      void canvas.dispose();
    };
  }, [
    project.id,
    project.width,
    project.height,
    computeFitZoom,
    commitHistorySnapshot,
    scheduleAutosaveDraft,
    syncLayers,
    syncSelectionState,
    updateHistoryFlags,
  ]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      setFitZoom(computeFitZoom());
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, [computeFitZoom]);

  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  const handleRestoreRecoveryDraft = async () => {
    const canvas = fabricRef.current;
    if (!canvas || !recoveryDraft) return;
    isRestoringRef.current = true;
    try {
      canvas.discardActiveObject();
      await canvas.loadFromJSON(recoveryDraft.canvasJson);
      canvas.getObjects().forEach((obj) => {
        const meta = ensureObjectMetadata(obj);
        if (obj instanceof FabricImage) {
          lockImageAspectControls(obj);
        }
        if (meta.pixoraLocked) {
          applyLockState(obj, true);
        }
      });
      backgroundRef.current = { ...recoveryDraft.background };
      setBackground({ ...recoveryDraft.background });
      await applyCanvasBackground(canvas, recoveryDraft.background, project.width, project.height);
      canvas.requestRenderAll();
      setRecoveryDraft(null);
    } finally {
      isRestoringRef.current = false;
    }
    commitHistorySnapshot(true, backgroundRef.current);
    pushToast({
      title: 'Recovery draft restored',
      description: 'Click Save to commit these restored changes permanently.',
      tone: 'success',
    });
  };

  const handleDiscardRecoveryDraft = () => {
    setRecoveryDraft(null);
    void clearProjectDraft(project.id);
    pushToast({
      title: 'Draft discarded',
      description: 'Continuing with your last saved version.',
      tone: 'neutral',
    });
  };

  const restoreHistoryIndex = useCallback(
    async (targetIndex: number) => {
      const canvas = fabricRef.current;
      const entry = historyRef.current[targetIndex];
      if (!canvas || !entry) return;

      isRestoringRef.current = true;
      try {
        canvas.discardActiveObject();
        await canvas.loadFromJSON(entry.canvasJson);
        canvas.getObjects().forEach((obj) => {
          const meta = ensureObjectMetadata(obj);
          if (obj instanceof FabricImage) {
            lockImageAspectControls(obj);
          }
          if (meta.pixoraLocked) {
            applyLockState(obj, true);
          }
        });
        backgroundRef.current = { ...entry.background };
        setBackground({ ...entry.background });
        await applyCanvasBackground(canvas, entry.background, project.width, project.height);
        canvas.requestRenderAll();
        historyIndexRef.current = targetIndex;
        updateHistoryFlags();
        syncLayers();
        syncSelectionState();
        setIsDirty(true);
        setDraftStatus('dirty');
        scheduleAutosaveDraft();
      } finally {
        isRestoringRef.current = false;
      }
    },
    [project.width, project.height, scheduleAutosaveDraft, syncLayers, syncSelectionState, updateHistoryFlags]
  );

  const handleUndo = useCallback(() => {
    if (historyIndexRef.current > 0) {
      void restoreHistoryIndex(historyIndexRef.current - 1);
    }
  }, [restoreHistoryIndex]);

  const handleRedo = useCallback(() => {
    if (historyIndexRef.current < historyRef.current.length - 1) {
      void restoreHistoryIndex(historyIndexRef.current + 1);
    }
  }, [restoreHistoryIndex]);

  const handleSaveDesign = useCallback(async (): Promise<boolean> => {
    const canvas = fabricRef.current;
    if (!canvas || isSaving) return false;

    flushActiveTextEditing();
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }

    setIsSaving(true);
    try {
      const cleanName = designTitle.trim() || project.title;
      if (cleanName !== project.title) {
        renameProject(project.id, cleanName);
      }

      const canvasJson = serializeCanvasState(canvas);
      const bgSnapshot = { ...backgroundRef.current };
      const thumbnailDataUrl = await generateThumbnailDataUrl(
        canvasJson,
        bgSnapshot,
        project.width,
        project.height
      );

      const now = new Date().toISOString();
      const result = await saveProjectDocument({
        projectId: project.id,
        canvasJson,
        background: bgSnapshot,
        width: project.width,
        height: project.height,
        thumbnailDataUrl,
        updatedAt: now,
      });

      if (!result.ok) {
        pushToast({
          title: 'Save failed',
          description: result.error,
          tone: 'warning',
        });
        return false;
      }

      await markProjectSaved(project.id, {
        title: cleanName,
        backdropColor: bgSnapshot.color,
        thumbnailDataUrl,
        updatedAt: now,
      });

      setRecoveryDraft(null);
      setIsDirty(false);
      setDraftStatus('saved');
      pushToast({
        title: 'Design saved',
        description: `${cleanName} saved locally to IndexedDB.`,
        tone: 'success',
      });
      return true;
    } catch (err) {
      pushToast({
        title: 'Unable to save design',
        description: err instanceof Error ? err.message : 'Unexpected storage error.',
        tone: 'warning',
      });
      return false;
    } finally {
      setIsSaving(false);
    }
  }, [
    designTitle,
    flushActiveTextEditing,
    isSaving,
    markProjectSaved,
    project.id,
    project.title,
    project.width,
    project.height,
    pushToast,
    renameProject,
  ]);

  const handleAddText = (
    variant: 'heading' | 'subheading' | 'body',
    customFont?: string,
    color?: string
  ) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const isDarkBg =
      backgroundRef.current.type === 'solid' &&
      ['#18181b', '#14141a', '#0f172a', '#1e293b', '#27272a'].includes(
        backgroundRef.current.color.toLowerCase()
      );
    const defaultFont =
      customFont ??
      (settings.language === 'hi-IN'
        ? 'Noto Sans Devanagari, Plus Jakarta Sans, system-ui, sans-serif'
        : undefined);

    const textbox = createTextElement(variant, project.width, project.height, {
      fontFamily: defaultFont,
      color: color ?? (isDarkBg ? '#F4F4F5' : '#18181B'),
    });
    canvas.add(textbox);
    canvas.setActiveObject(textbox);
    canvas.requestRenderAll();
    commitHistorySnapshot(true);
    setMobileSheet(null);
  };

  const handleAddShape = (kind: ShapeKind) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const accent = brandKit.updatedAt ? brandKit.primaryColor : '#6D28D9';
    const shape = createShapeElement(kind, project.width, project.height, accent);
    canvas.add(shape);
    canvas.setActiveObject(shape);
    canvas.requestRenderAll();
    commitHistorySnapshot(true);
    setMobileSheet(null);
  };

  const handleInsertImageUrl = async (url: string, name: string) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    try {
      const img = await createImageElementFromUrl(url, project.width, project.height, name);
      canvas.add(img);
      canvas.setActiveObject(img);
      canvas.requestRenderAll();
      commitHistorySnapshot(true);
      setMobileSheet(null);
    } catch {
      pushToast({
        title: 'Could not insert image',
        description: 'The image data could not be decoded.',
        tone: 'warning',
      });
    }
  };

  const handleUploadImageFile = async (file: File) => {
    const validation = validateImageUploadFile(file);
    if (!validation.ok) {
      pushToast({ title: 'Invalid image', description: validation.error, tone: 'warning' });
      return;
    }

    try {
      const processed = await processImageFile(file, 1400);
      const baseName = file.name.replace(/\.[^/.]+$/, '');
      await handleInsertImageUrl(processed.dataUrl, baseName);
      addImageAsset({
        name: baseName,
        category: 'uploaded',
        dataUrl: processed.dataUrl,
        width: processed.width,
        height: processed.height,
        sizeBytes: processed.sizeBytes,
        mimeType: processed.mimeType,
      });
    } catch (err) {
      pushToast({
        title: 'Image upload failed',
        description: err instanceof Error ? err.message : 'Unable to process this image.',
        tone: 'warning',
      });
    }
  };

  const handleUpdateBackground = async (nextBg: CanvasBackgroundConfig) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    backgroundRef.current = nextBg;
    setBackground(nextBg);
    await applyCanvasBackground(canvas, nextBg, project.width, project.height);
    scheduleHistoryCommit();
  };

  const handleUploadBackgroundFile = async (file: File) => {
    const validation = validateImageUploadFile(file);
    if (!validation.ok) {
      pushToast({ title: 'Invalid image', description: validation.error, tone: 'warning' });
      return;
    }
    try {
      const processed = await processImageFile(file, 1600);
      const nextBg: CanvasBackgroundConfig = {
        ...backgroundRef.current,
        type: 'image',
        imageDataUrl: processed.dataUrl,
      };
      backgroundRef.current = nextBg;
      setBackground(nextBg);
      const canvas = fabricRef.current;
      if (canvas) {
        await applyCanvasBackground(canvas, nextBg, project.width, project.height);
        commitHistorySnapshot(true, nextBg);
      }
    } catch (err) {
      pushToast({
        title: 'Background upload failed',
        description: err instanceof Error ? err.message : 'Unable to process background image.',
        tone: 'warning',
      });
    }
  };

  const handleResetBackground = async () => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const cleanBg: CanvasBackgroundConfig = {
      type: 'solid',
      color: '#FFFFFF',
      gradientStart: '#FFFFFF',
      gradientEnd: '#ECEBF5',
      gradientAngle: 135,
      imageDataUrl: null,
    };
    backgroundRef.current = cleanBg;
    setBackground(cleanBg);
    await applyCanvasBackground(canvas, cleanBg, project.width, project.height);
    commitHistorySnapshot(true, cleanBg);
  };

  const executeApplyTemplate = async (template: StarterTemplate) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    isRestoringRef.current = true;
    try {
      const nextBg = await applyStarterTemplateToCanvas(
        canvas,
        template,
        project.width,
        project.height
      );
      backgroundRef.current = nextBg;
      setBackground(nextBg);
    } finally {
      isRestoringRef.current = false;
    }
    commitHistorySnapshot(true, backgroundRef.current);
    setMobileSheet(null);
    pushToast({
      title: 'Starter layout applied',
      description: `${template.title} layers added to your canvas.`,
      tone: 'success',
    });
  };

  const handleRequestApplyTemplate = (template: StarterTemplate) => {
    const canvas = fabricRef.current;
    if (canvas && canvas.getObjects().length > 0) {
      setPendingTemplate(template);
    } else {
      void executeApplyTemplate(template);
    }
  };

  // Coalesced property updates for smooth 60fps sliders & typing without history spam
  const handleUpdateProp = (patch: Record<string, unknown>) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const active = canvas.getActiveObject();
    if (!active || active instanceof ActiveSelection) return;
    if ((active as PixoraFabricObject).pixoraLocked) return;

    active.set(patch);
    if (typeof patch.text === 'string' && active instanceof Textbox) {
      const firstLine = patch.text.trim().split('\n')[0];
      if (firstLine) {
        (active as PixoraFabricObject).pixoraName = firstLine.slice(0, 26);
      }
    }
    active.setCoords();
    canvas.requestRenderAll();
    scheduleHistoryCommit();
  };

  const handleUpdateDimensions = (nextW: number, nextH: number) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const active = canvas.getActiveObject();
    if (!active || active instanceof ActiveSelection) return;
    if ((active as PixoraFabricObject).pixoraLocked) return;

    const baseW = active.width || 1;
    const baseH = active.height || 1;
    if (active instanceof Textbox) {
      active.set({ width: Math.max(40, nextW), scaleX: 1, scaleY: 1 });
    } else if (active instanceof FabricImage) {
      const currW = Math.round(active.getScaledWidth());
      const uniform =
        Math.abs(nextW - currW) >= 1
          ? Math.max(0.05, nextW / baseW)
          : Math.max(0.05, nextH / baseH);
      active.set({ scaleX: uniform, scaleY: uniform });
      const meta = active as PixoraFabricObject;
      meta.pixoraFrameW = Math.round(baseW * uniform);
      meta.pixoraFrameH = Math.round(baseH * uniform);
      lockImageAspectControls(active);
    } else {
      active.set({
        scaleX: Math.max(0.05, nextW / baseW),
        scaleY: Math.max(0.05, nextH / baseH),
      });
    }
    active.setCoords();
    canvas.requestRenderAll();
    scheduleHistoryCommit();
  };

  const handleOpenPhotoModal = (
    mode: 'fill-placeholder' | 'replace-image' | 'add-new',
    targetId?: string
  ) => {
    const canvas = fabricRef.current;
    let frameAspectRatio = 1;
    let initialFitMode: 'cover' | 'contain' = 'cover';

    if (canvas && mode !== 'add-new') {
      const target = targetId
        ? findObjectByPixoraId(canvas, targetId)
        : (canvas.getActiveObject() as PixoraFabricObject | null);
      if (target && !(target instanceof ActiveSelection)) {
        const bounds = target.getBoundingRect();
        if (bounds.width > 0 && bounds.height > 0) {
          frameAspectRatio = bounds.width / bounds.height;
        }
        if (target.pixoraImageFit === 'contain') {
          initialFitMode = 'contain';
        }
      }
    }

    setPhotoModal({
      mode,
      targetId,
      frameAspectRatio,
      initialFitMode,
    });
  };

  const handleConfirmPhotoModal = async (photo: CustomerPhotoSelection) => {
    const canvas = fabricRef.current;
    if (!canvas || !photoModal) return;

    const baseName = photo.name.replace(/\.[^/.]+$/, '') || 'Uploaded Photo';

    if (photoModal.mode === 'add-new') {
      const img = await createImageElementFromUrl(
        photo.dataUrl,
        project.width,
        project.height,
        baseName
      );
      if (photo.fitMode === 'cover') {
        const targetW = Math.round(project.width * 0.65);
        const targetH = Math.round(project.height * 0.65);
        fitImageIntoFrame(img, targetW, targetH, { fit: 'cover' });
        img.set({
          originX: 'center',
          originY: 'center',
          left: Math.round(project.width / 2),
          top: Math.round(project.height / 2),
        });
        img.setCoords();
      }
      canvas.add(img);
      canvas.setActiveObject(img);
      canvas.requestRenderAll();
      commitHistorySnapshot(true);
      setMobileSheet(null);

      addImageAsset({
        name: baseName,
        category: 'uploaded',
        dataUrl: photo.dataUrl,
        width: photo.width,
        height: photo.height,
        sizeBytes: photo.sizeBytes,
        mimeType: photo.mimeType,
      });

      pushToast({ title: 'Photo added to canvas', description: baseName, tone: 'success' });
      return;
    }

    const target = photoModal.targetId
      ? findObjectByPixoraId(canvas, photoModal.targetId)
      : (canvas.getActiveObject() as PixoraFabricObject | null);

    if (!target || target instanceof ActiveSelection) return;

    if (photoModal.mode === 'replace-image' && target instanceof FabricImage) {
      await replaceImageSource(target, photo.dataUrl, { fit: photo.fitMode });
      (target as PixoraFabricObject).pixoraName = baseName.slice(0, 32);
      canvas.setActiveObject(target);
      canvas.requestRenderAll();
      commitHistorySnapshot(true);

      addImageAsset({
        name: baseName,
        category: 'uploaded',
        dataUrl: photo.dataUrl,
        width: photo.width,
        height: photo.height,
        sizeBytes: photo.sizeBytes,
        mimeType: photo.mimeType,
      });

      pushToast({ title: 'Photo replaced', description: baseName, tone: 'success' });
      return;
    }

    // Fill placeholder frame cleanly in-place
    const frameRect = target.getBoundingRect();
    const stackIndex = canvas.getObjects().indexOf(target);
    const frameRadius =
      target instanceof Rect ? Math.round((target.rx ?? 0) * Math.max(0.1, target.scaleX ?? 1)) : 0;

    const img = await createImageElementFromUrl(
      photo.dataUrl,
      project.width,
      project.height,
      baseName
    );

    fitImageIntoFrame(img, frameRect.width, frameRect.height, {
      borderRadius: frameRadius,
      fit: photo.fitMode,
    });

    img.set({
      originX: 'center',
      originY: 'center',
      left: frameRect.left + frameRect.width / 2,
      top: frameRect.top + frameRect.height / 2,
    });
    img.setCoords();

    canvas.remove(target);
    canvas.insertAt(Math.max(0, stackIndex), img);
    canvas.setActiveObject(img);
    canvas.requestRenderAll();
    commitHistorySnapshot(true);
    setMobileSheet(null);

    addImageAsset({
      name: baseName,
      category: 'uploaded',
      dataUrl: photo.dataUrl,
      width: photo.width,
      height: photo.height,
      sizeBytes: photo.sizeBytes,
      mimeType: photo.mimeType,
    });

    pushToast({ title: 'Photo inserted into frame', description: baseName, tone: 'success' });
  };

  const handleSetImageFitMode = (mode: 'cover' | 'contain') => {
    const canvas = fabricRef.current;
    const active = canvas?.getActiveObject();
    if (!canvas || !(active instanceof FabricImage)) return;
    setImageFitMode(active, mode);
    canvas.requestRenderAll();
    commitHistorySnapshot(true);
  };

  const handleApplyCropPreset = (preset: ImageCropPreset) => {
    const canvas = fabricRef.current;
    const active = canvas?.getActiveObject();
    if (!canvas || !(active instanceof FabricImage)) return;
    applyImageCropPreset(active, preset);
    canvas.requestRenderAll();
    commitHistorySnapshot(true);
  };

  const handleFitImageToCanvas = () => {
    const canvas = fabricRef.current;
    const active = canvas?.getActiveObject();
    if (!canvas || !(active instanceof FabricImage)) return;
    const w = active.width || 1;
    const h = active.height || 1;
    const coverScale = Math.max(project.width / w, project.height / h);
    active.set({
      left: project.width / 2,
      top: project.height / 2,
      originX: 'center',
      originY: 'center',
      scaleX: coverScale,
      scaleY: coverScale,
    });
    active.setCoords();
    canvas.requestRenderAll();
    commitHistorySnapshot(true);
  };

  const handleAlignSelection = (
    edge: 'left' | 'center-x' | 'right' | 'top' | 'center-y' | 'bottom'
  ) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const targets = getSelectedObjectsList(canvas);
    if (targets.length === 0) return;

    const wasMulti = canvas.getActiveObject() instanceof ActiveSelection;
    if (wasMulti) canvas.discardActiveObject();

    targets.forEach((obj) => {
      if ((obj as PixoraFabricObject).pixoraLocked) return;
      const rect = obj.getBoundingRect();
      let dx = 0;
      let dy = 0;
      if (edge === 'left') dx = -rect.left;
      if (edge === 'center-x') dx = project.width / 2 - (rect.left + rect.width / 2);
      if (edge === 'right') dx = project.width - (rect.left + rect.width);
      if (edge === 'top') dy = -rect.top;
      if (edge === 'center-y') dy = project.height / 2 - (rect.top + rect.height / 2);
      if (edge === 'bottom') dy = project.height - (rect.top + rect.height);
      obj.set({ left: (obj.left ?? 0) + dx, top: (obj.top ?? 0) + dy });
      obj.setCoords();
    });

    if (wasMulti && targets.length > 1) {
      const nextSelection = new ActiveSelection(targets, { canvas });
      canvas.setActiveObject(nextSelection);
    }
    canvas.requestRenderAll();
    commitHistorySnapshot(true);
  };

  const duplicateObjects = useCallback(
    async (targets: FabricObject[]) => {
      const canvas = fabricRef.current;
      if (!canvas || targets.length === 0) return;

      const clones: FabricObject[] = [];
      for (const obj of targets) {
        const cloned = await obj.clone(['pixoraName', 'pixoraCropPreset']);
        const meta = ensureObjectMetadata(cloned);
        meta.pixoraId = undefined;
        ensureObjectMetadata(cloned, `${(obj as PixoraFabricObject).pixoraName || 'Element'} Copy`);
        applyLockState(cloned, false);
        cloned.set({
          left: (obj.left ?? 0) + 28,
          top: (obj.top ?? 0) + 28,
        });
        canvas.add(cloned);
        clones.push(cloned);
      }

      if (clones.length === 1) {
        canvas.setActiveObject(clones[0]);
      } else if (clones.length > 1) {
        canvas.setActiveObject(new ActiveSelection(clones, { canvas }));
      }
      canvas.requestRenderAll();
      commitHistorySnapshot(true);
    },
    [commitHistorySnapshot]
  );

  const handleDuplicateSelected = useCallback(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const targets = getSelectedObjectsList(canvas);
    void duplicateObjects(targets);
  }, [duplicateObjects]);

  const handleDeleteSelected = useCallback(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const targets = getSelectedObjectsList(canvas);
    if (targets.length === 0) return;
    canvas.discardActiveObject();
    targets.forEach((obj) => canvas.remove(obj));
    canvas.requestRenderAll();
    commitHistorySnapshot(true);
  }, [commitHistorySnapshot]);

  const handleSelectLayer = (id: string) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const obj = findObjectByPixoraId(canvas, id);
    if (!obj) return;
    canvas.setActiveObject(obj);
    canvas.requestRenderAll();
    syncSelectionState();
  };

  const handleRenameLayer = (id: string, nextName: string) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const obj = findObjectByPixoraId(canvas, id);
    if (!obj) return;
    obj.pixoraName = nextName;
    commitHistorySnapshot(true);
  };

  const handleToggleLayerVisible = (id: string) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const obj = findObjectByPixoraId(canvas, id);
    if (!obj) return;
    const nextVisible = obj.visible === false;
    obj.set('visible', nextVisible);
    if (!nextVisible && canvas.getActiveObject() === obj) {
      canvas.discardActiveObject();
    }
    canvas.requestRenderAll();
    commitHistorySnapshot(true);
  };

  const handleToggleLayerLock = (id: string) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const obj = findObjectByPixoraId(canvas, id);
    if (!obj) return;
    applyLockState(obj, !obj.pixoraLocked);
    canvas.requestRenderAll();
    commitHistorySnapshot(true);
  };

  const handleBringLayerForward = (id?: string) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const target = id ? findObjectByPixoraId(canvas, id) : canvas.getActiveObject();
    if (!target || target instanceof ActiveSelection) return;
    canvas.bringObjectForward(target);
    canvas.requestRenderAll();
    commitHistorySnapshot(true);
  };

  const handleSendLayerBackward = (id?: string) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const target = id ? findObjectByPixoraId(canvas, id) : canvas.getActiveObject();
    if (!target || target instanceof ActiveSelection) return;
    canvas.sendObjectBackwards(target);
    canvas.requestRenderAll();
    commitHistorySnapshot(true);
  };

  const handleDuplicateLayer = (id: string) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const obj = findObjectByPixoraId(canvas, id);
    if (obj) void duplicateObjects([obj]);
  };

  const handleDeleteLayer = (id: string) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const obj = findObjectByPixoraId(canvas, id);
    if (!obj) return;
    if (canvas.getActiveObject() === obj) {
      canvas.discardActiveObject();
    }
    canvas.remove(obj);
    canvas.requestRenderAll();
    commitHistorySnapshot(true);
  };

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isFormControl =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      const canvas = fabricRef.current;
      const activeObj = canvas?.getActiveObject();
      const isEditingTextOnCanvas = activeObj instanceof Textbox && activeObj.isEditing;

      const isMod = event.metaKey || event.ctrlKey;

      if (isMod && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void handleSaveDesign();
        return;
      }

      if (isFormControl || isEditingTextOnCanvas) return;

      if (isMod && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }

      if (isMod && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        handleRedo();
        return;
      }

      if (isMod && event.key.toLowerCase() === 'd') {
        event.preventDefault();
        handleDuplicateSelected();
        return;
      }

      if (event.key === 'Delete' || event.key === 'Backspace') {
        if (activeObj) {
          event.preventDefault();
          handleDeleteSelected();
        }
        return;
      }

      if (
        activeObj &&
        !(activeObj as PixoraFabricObject).pixoraLocked &&
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)
      ) {
        event.preventDefault();
        const step = event.shiftKey ? 10 : 1;
        const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
        const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
        activeObj.set({
          left: (activeObj.left ?? 0) + dx,
          top: (activeObj.top ?? 0) + dy,
        });
        activeObj.setCoords();
        canvas?.requestRenderAll();
        scheduleHistoryCommit();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    handleDeleteSelected,
    handleDuplicateSelected,
    handleRedo,
    handleSaveDesign,
    handleUndo,
    scheduleHistoryCommit,
  ]);

  const handleRunExport = async (
    format: ExportFormat,
    quality: number,
    fileName: string,
    options?: { includeAttribution?: boolean; mode?: 'download' | 'share' }
  ): Promise<{ sizeBytes: number; shared?: boolean }> => {
    const canvas = fabricRef.current;
    if (!canvas) {
      throw new Error('Canvas is not ready for export.');
    }

    flushActiveTextEditing();
    const canvasJson = serializeCanvasState(canvas);
    const result = await renderDesignForExport({
      canvasJson,
      background: { ...backgroundRef.current },
      width: project.width,
      height: project.height,
      format,
      quality,
      includeAttribution: Boolean(options?.includeAttribution),
    });

    if (options?.mode === 'share') {
      const shareFile = dataUrlToFile(result.dataUrl, fileName);
      const nav = typeof navigator !== 'undefined' ? navigator : null;
      if (
        shareFile &&
        nav &&
        typeof nav.share === 'function' &&
        typeof nav.canShare === 'function' &&
        nav.canShare({ files: [shareFile] })
      ) {
        try {
          await nav.share({
            title: project.title,
            text: `Created with PIXORA STUDIO — ${project.title}`,
            files: [shareFile],
          });
          void recordActivityEvent({
            eventType: 'share_export',
            feature: `Share ${format.toUpperCase()}`,
            status: 'success',
            isExport: true,
          });
          pushToast({
            title: 'Design shared',
            description: `${fileName} (${result.width} × ${result.height} px)`,
            tone: 'success',
          });
          return { sizeBytes: result.sizeBytes, shared: true };
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            return { sizeBytes: result.sizeBytes, shared: false };
          }
          // Fall through to clean download fallback
        }
      }

      triggerImageDownload(result.dataUrl, fileName);
      void recordActivityEvent({
        eventType: 'share_export',
        feature: `Share Download ${format.toUpperCase()}`,
        status: 'success',
        isExport: true,
      });
      pushToast({
        title: 'Ready to share',
        description: `Downloaded ${fileName}. Attach it directly in WhatsApp, Instagram, or LinkedIn.`,
        tone: 'success',
      });
      return { sizeBytes: result.sizeBytes, shared: false };
    }

    triggerImageDownload(result.dataUrl, fileName);
    void recordActivityEvent({
      eventType: format === 'jpeg' ? 'export_jpg' : 'export_png',
      feature: `Export ${format.toUpperCase()}`,
      status: 'success',
      isExport: true,
    });
    pushToast({
      title: `Exported ${format === 'jpeg' ? 'JPG' : 'PNG'}`,
      description: `${fileName} (${result.width} × ${result.height} px)`,
      tone: 'success',
    });

    return { sizeBytes: result.sizeBytes, shared: false };
  };

  const handleRequestBack = () => {
    if (isDirty) {
      setConfirmExitOpen(true);
    } else {
      onExit();
    }
  };

  const statusText = isSaving
    ? 'Saving...'
    : draftStatus === 'saved'
      ? 'Saved'
      : draftStatus === 'autosaved'
        ? 'Draft autosaved'
        : 'Unsaved changes';

  const handleRunTalkCommand = async (
    commandText: string
  ): Promise<{ summary: string; updatedCount: number }> => {
    const canvas = fabricRef.current;
    if (!canvas) {
      throw new Error('Canvas is still initializing.');
    }
    flushActiveTextEditing();
    const snapshot = extractCanvasSnapshot(
      canvas,
      project.width,
      project.height,
      project.formatLabel,
      backgroundRef.current
    );

    const { plan } = await requestEditDesign({
      command: commandText,
      canvas: snapshot,
      languageHint: settings.language,
    });

    isRestoringRef.current = true;
    let applied;
    try {
      applied = await applyAIEditPlanToCanvas(
        canvas,
        plan,
        project.width,
        project.height,
        backgroundRef.current
      );
      backgroundRef.current = applied.nextBackground;
      setBackground(applied.nextBackground);
    } finally {
      isRestoringRef.current = false;
    }

    commitHistorySnapshot(true, backgroundRef.current);
    pushToast({
      title: 'Design updated',
      description: plan.summary,
      tone: 'success',
    });
    return {
      summary: plan.summary,
      updatedCount: applied.updatedCount + applied.addedCount + applied.removedCount,
    };
  };

  const handleRunQualityCheck = async (): Promise<AIQualityReport> => {
    const canvas = fabricRef.current;
    if (!canvas) {
      throw new Error('Canvas is still initializing.');
    }
    flushActiveTextEditing();
    const snapshot = extractCanvasSnapshot(
      canvas,
      project.width,
      project.height,
      project.formatLabel,
      backgroundRef.current
    );
    const localMetrics = computeLocalQualityMetrics(snapshot);
    const { report } = await requestQualityCheck({
      canvas: snapshot,
      localMetrics,
    });
    return report;
  };

  const handleApplyQualityFix = async (plan: AIEditPlan): Promise<{ summary: string }> => {
    const canvas = fabricRef.current;
    if (!canvas) {
      throw new Error('Canvas is not ready.');
    }
    flushActiveTextEditing();
    isRestoringRef.current = true;
    try {
      const applied = await applyAIEditPlanToCanvas(
        canvas,
        plan,
        project.width,
        project.height,
        backgroundRef.current
      );
      backgroundRef.current = applied.nextBackground;
      setBackground(applied.nextBackground);
    } finally {
      isRestoringRef.current = false;
    }

    commitHistorySnapshot(true, backgroundRef.current);
    pushToast({
      title: 'Quality fix applied',
      description: plan.summary,
      tone: 'success',
    });
    return { summary: plan.summary };
  };

  const handleRunSmartResize = async (params: {
    targetFormatId: DesignFormatId;
    targetFormatLabel: string;
    targetWidth: number;
    targetHeight: number;
    mode: 'new-project' | 'replace-current';
  }): Promise<{ summary: string; layoutStrategy: string }> => {
    const canvas = fabricRef.current;
    if (!canvas) {
      throw new Error('Canvas is not ready.');
    }
    flushActiveTextEditing();

    const snapshot = extractCanvasSnapshot(
      canvas,
      project.width,
      project.height,
      project.formatLabel,
      backgroundRef.current
    );

    const { plan } = await requestSmartResize({
      canvas: snapshot,
      targetFormatId: params.targetFormatId,
      targetFormatLabel: params.targetFormatLabel,
      targetWidth: params.targetWidth,
      targetHeight: params.targetHeight,
    });

    const sourceCanvasJson = serializeCanvasState(canvas);
    const targetProjectId =
      params.mode === 'new-project' ? generateId('proj') : project.id;

    const resized = await buildResizedProjectDocument({
      targetProjectId,
      sourceCanvasJson,
      sourceBackground: { ...backgroundRef.current },
      sourceWidth: project.width,
      sourceHeight: project.height,
      targetWidth: params.targetWidth,
      targetHeight: params.targetHeight,
      plan,
    });

    const aspectRatio = calculateAspectRatio(params.targetWidth, params.targetHeight);
    const backdropColor =
      backgroundRef.current.type === 'gradient'
        ? backgroundRef.current.gradientStart
        : backgroundRef.current.color;

    if (params.mode === 'new-project') {
      const created = await createProjectFromDocument({
        projectId: targetProjectId,
        title: `${(designTitle || project.title).trim()} (${params.targetFormatLabel})`,
        formatId: params.targetFormatId,
        formatLabel: params.targetFormatLabel,
        width: params.targetWidth,
        height: params.targetHeight,
        aspectRatio,
        backdropColor,
        thumbnailDataUrl: resized.thumbnailDataUrl,
        document: resized.document,
      });

      if (!created) {
        throw new Error('Could not save resized project locally.');
      }

      pushToast({
        title: `Resized to ${params.targetFormatLabel}`,
        description: `Opened new editable copy (${params.targetWidth} × ${params.targetHeight} px).`,
        tone: 'success',
      });
      setMobileSheet(null);
      openProjectInEditor(created.id);
    } else {
      const saveRes = await saveProjectDocument(resized.document);
      if (!saveRes.ok) {
        throw new Error(saveRes.error || 'Could not save resized canvas.');
      }
      resizeProjectMetadata(project.id, {
        formatId: params.targetFormatId,
        formatLabel: params.targetFormatLabel,
        width: params.targetWidth,
        height: params.targetHeight,
        aspectRatio,
        thumbnailDataUrl: resized.thumbnailDataUrl,
        updatedAt: resized.document.updatedAt,
      });
      setIsDirty(false);
      setDraftStatus('saved');
      pushToast({
        title: `Canvas resized to ${params.targetFormatLabel}`,
        description: `${params.targetWidth} × ${params.targetHeight} px`,
        tone: 'success',
      });
    }

    return {
      summary: plan.summary,
      layoutStrategy: plan.layoutStrategy,
    };
  };

  const activeResolvedTab: EditorToolTab =
    mobileSheet && mobileSheet !== 'properties' ? mobileSheet : activeLeftTab;

  const leftPanelElement =
    activeResolvedTab === 'ai' ? (
      <EditorAIToolsPanel
        currentFormatId={project.formatId}
        currentFormatLabel={project.formatLabel}
        currentWidth={project.width}
        currentHeight={project.height}
        canvasRevision={canvasRevision}
        canUndo={canUndo}
        onUndo={handleUndo}
        onRunTalkCommand={handleRunTalkCommand}
        onRunQualityCheck={handleRunQualityCheck}
        onApplyQualityFix={handleApplyQualityFix}
        onRunSmartResize={handleRunSmartResize}
      />
    ) : (
      <EditorLeftPanel
        activeTab={activeResolvedTab}
        brandKit={brandKit}
        libraryAssets={libraryAssets}
        background={background}
        layers={layers}
        selectedLayerIds={selectedLayerIds}
        onAddText={handleAddText}
        onAddShape={handleAddShape}
        onUploadImageFile={(file) => void handleUploadImageFile(file)}
        onOpenUploadPhotoModal={() => handleOpenPhotoModal('add-new')}
        onInsertImageUrl={(url, name) => void handleInsertImageUrl(url, name)}
        onUpdateBackground={(next) => void handleUpdateBackground(next)}
        onUploadBackgroundFile={(file) => void handleUploadBackgroundFile(file)}
        onResetBackground={() => void handleResetBackground()}
        onApplyTemplate={handleRequestApplyTemplate}
        onSelectLayer={handleSelectLayer}
        onRenameLayer={handleRenameLayer}
        onToggleLayerVisible={handleToggleLayerVisible}
        onToggleLayerLock={handleToggleLayerLock}
        onBringLayerForward={(id) => handleBringLayerForward(id)}
        onSendLayerBackward={(id) => handleSendLayerBackward(id)}
        onDuplicateLayer={handleDuplicateLayer}
        onDeleteLayer={handleDeleteLayer}
      />
    );

  const propertiesPanelElement = (
    <EditorPropertiesPanel
      selection={selection}
      designWidth={project.width}
      designHeight={project.height}
      aspectRatio={project.aspectRatio}
      onUpdateProp={handleUpdateProp}
      onUpdateDimensions={handleUpdateDimensions}
      onOpenUploadPhotoModal={(mode) => handleOpenPhotoModal(mode, selection.id)}
      onSetImageFitMode={handleSetImageFitMode}
      onApplyCropPreset={handleApplyCropPreset}
      onFitImageToCanvas={handleFitImageToCanvas}
      onAlignSelection={handleAlignSelection}
      onBringForward={() => handleBringLayerForward()}
      onSendBackward={() => handleSendLayerBackward()}
      onDuplicate={handleDuplicateSelected}
      onToggleLock={() => {
        if (selection.id) handleToggleLayerLock(selection.id);
      }}
      onDelete={handleDeleteSelected}
    />
  );

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[#FAFAFB] text-[#18181B] dark:bg-[#0D0D11] dark:text-[#F4F4F5]">
      {/* Top Toolbar */}
      <header className="z-20 flex h-14 shrink-0 items-center justify-between gap-1.5 border-b border-[#E4E4E8] bg-white px-2.5 sm:gap-2 sm:px-3 lg:px-4 dark:border-[#272732] dark:bg-[#15151B]">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={handleRequestBack}
            aria-label="Back to workspace"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E4E4E8] bg-white px-2 text-xs font-medium text-[#18181B] transition-studio hover:bg-[#F4F4F6] whitespace-nowrap shrink-0 sm:h-9 sm:px-2.5 dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5] dark:hover:bg-[#24242F]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Back</span>
          </button>

          <div className="min-w-0 flex-1">
            <input
              type="text"
              value={designTitle}
              onChange={(event) => {
                setDesignTitle(event.target.value);
                setIsDirty(true);
                setDraftStatus('dirty');
              }}
              onBlur={() => {
                const clean = designTitle.trim();
                if (clean && clean !== project.title) {
                  renameProject(project.id, clean);
                }
              }}
              aria-label="Design name"
              className="w-full max-w-[104px] truncate rounded-md border border-transparent bg-transparent px-1 py-0.5 font-display text-xs font-semibold text-[#18181B] hover:border-[#E4E4E8] focus:border-[#6D28D9] focus:bg-white sm:max-w-[216px] sm:px-1.5 sm:text-sm dark:text-[#F4F4F5] dark:hover:border-[#272732] dark:focus:bg-[#1C1C24]"
            />
            <p className="hidden px-1.5 font-mono-tabular text-[10px] text-[#71717A] sm:block dark:text-[#8A8A98]">
              {project.width} × {project.height} px · {statusText}
            </p>
          </div>
        </div>

        {/* Center: Undo / Redo / Zoom */}
        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
          <button
            type="button"
            disabled={!canUndo}
            onClick={handleUndo}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#52525B] transition-studio hover:bg-[#F4F4F6] hover:text-[#18181B] disabled:opacity-35 sm:h-9 sm:w-9 dark:text-[#B4B4C0] dark:hover:bg-[#24242F] dark:hover:text-[#F4F4F5]"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={handleRedo}
            title="Redo (Ctrl+Shift+Z)"
            aria-label="Redo"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#52525B] transition-studio hover:bg-[#F4F4F6] hover:text-[#18181B] disabled:opacity-35 sm:h-9 sm:w-9 dark:text-[#B4B4C0] dark:hover:bg-[#24242F] dark:hover:text-[#F4F4F5]"
          >
            <Redo2 className="h-4 w-4" />
          </button>

          <div className="mx-1 hidden h-5 w-px bg-[#E4E4E8] md:block dark:bg-[#272732]" />

          <div className="hidden items-center gap-1 md:flex">
            <button
              type="button"
              onClick={() => applyZoomToCanvas(zoom - 0.1)}
              title="Zoom out"
              aria-label="Zoom out"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#52525B] hover:bg-[#F4F4F6] dark:text-[#B4B4C0] dark:hover:bg-[#24242F]"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => applyZoomToCanvas(fitZoom)}
              title="Fit canvas to screen"
              className="h-8 min-w-[56px] rounded-lg px-2 font-mono-tabular text-xs font-medium text-[#18181B] hover:bg-[#F4F4F6] dark:text-[#F4F4F5] dark:hover:bg-[#24242F]"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => applyZoomToCanvas(zoom + 0.1)}
              title="Zoom in"
              aria-label="Zoom in"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#52525B] hover:bg-[#F4F4F6] dark:text-[#B4B4C0] dark:hover:bg-[#24242F]"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Right: Save & Export */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            disabled={isSaving}
            onClick={() => void handleSaveDesign()}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E4E4E8] bg-white px-2 text-xs font-medium text-[#18181B] transition-studio hover:bg-[#F4F4F6] disabled:opacity-60 whitespace-nowrap shrink-0 sm:h-9 sm:gap-1.5 sm:px-3 dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5] dark:hover:bg-[#24242F]"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{isSaving ? 'Saving...' : 'Save'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              flushActiveTextEditing();
              setExportOpen(true);
            }}
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#6D28D9] px-2.5 text-xs font-medium text-white transition-studio hover:bg-[#5B21B6] whitespace-nowrap shrink-0 sm:h-9 sm:gap-1.5 sm:px-3.5 dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export</span>
          </button>
        </div>
      </header>

      {/* Non-blocking Recovery Banner when an unsaved autosave draft exists */}
      {recoveryDraft && (
        <div
          role="status"
          className="z-10 flex flex-wrap items-center justify-between gap-2 border-b border-[#DDD6FE] bg-[#F5F3FF] px-4 py-2 text-xs text-[#18181B] dark:border-[#8B5CF6]/35 dark:bg-[#7C3AED]/15 dark:text-[#F4F4F5]"
        >
          <p className="flex items-center gap-2">
            <RotateCcw className="h-3.5 w-3.5 shrink-0 text-[#6D28D9] dark:text-[#C4B5FD]" />
            <span>
              An autosaved recovery draft from{' '}
              <span className="font-mono-tabular font-medium">
                {new Date(recoveryDraft.updatedAt).toLocaleTimeString(settings.language, {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>{' '}
              was found on this device.
            </span>
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleRestoreRecoveryDraft()}
              className="rounded-md bg-[#6D28D9] px-3 py-1 text-[11px] font-medium text-white hover:bg-[#5B21B6] whitespace-nowrap dark:bg-[#7C3AED]"
            >
              Restore Draft
            </button>
            <button
              type="button"
              onClick={handleDiscardRecoveryDraft}
              className="rounded-md border border-[#E4E4E8] bg-white px-2.5 py-1 text-[11px] font-medium text-[#52525B] hover:text-[#18181B] whitespace-nowrap dark:border-[#272732] dark:bg-[#15151B] dark:text-[#B4B4C0]"
            >
              Discard
            </button>
          </div>
        </div>
      )}

      {/* Main Editor Body */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Desktop Left Tool Rail + Panel */}
        <aside
          aria-label="Editor tools"
          className="hidden shrink-0 border-r border-[#E4E4E8] bg-white lg:flex dark:border-[#272732] dark:bg-[#15151B]"
        >
          <div className="flex w-[68px] flex-col items-center gap-1 border-r border-[#E4E4E8] py-3 dark:border-[#272732]">
            {LEFT_RAIL_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeLeftTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveLeftTab(tab.id)}
                  aria-pressed={active}
                  className={`flex w-14 flex-col items-center justify-center gap-1 rounded-lg py-2 text-[10px] font-medium transition-studio ${
                    active
                      ? 'bg-[#F5F3FF] text-[#5B21B6] dark:bg-[#7C3AED]/15 dark:text-[#C4B5FD]'
                      : 'text-[#71717A] hover:bg-[#F4F4F6] hover:text-[#18181B] dark:text-[#8A8A98] dark:hover:bg-[#1C1C24] dark:hover:text-[#F4F4F5]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span className="whitespace-nowrap">{tab.shortLabel}</span>
                </button>
              );
            })}
          </div>

          <div className="w-[236px] overflow-y-auto p-4">{leftPanelElement}</div>
        </aside>

        {/* Center Editable Canvas Stage */}
        <section
          ref={stageRef}
          aria-label="Design canvas workspace"
          className="relative flex min-w-0 flex-1 items-center justify-center overflow-auto bg-[#EFEFF2] p-4 lg:p-8 dark:bg-[#0B0B0F]"
        >
          {isLoadingCanvas && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#EFEFF2]/80 backdrop-blur-[1px] dark:bg-[#0B0B0F]/80">
              <p className="rounded-lg border border-[#E4E4E8] bg-white px-4 py-2 text-xs font-medium text-[#52525B] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#B4B4C0]">
                Loading canvas...
              </p>
            </div>
          )}

          {loadError && (
            <div className="absolute top-4 left-1/2 z-10 -translate-x-1/2 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-xs text-[#DC2626] dark:border-red-900/50 dark:bg-red-950/60 dark:text-red-300">
              {loadError}
            </div>
          )}

          <div className="relative touch-none rounded-[2px] shadow-[0_8px_30px_rgba(0,0,0,0.08)] ring-1 ring-black/8 dark:shadow-[0_12px_36px_rgba(0,0,0,0.45)] dark:ring-white/10">
            <canvas ref={canvasElRef} />

            {/* Interactive "Upload Your Photo" Overlay over Empty Generated Image Areas (excluded from export) */}
            {!isLoadingCanvas && placeholderOverlays.length > 0 && (
              <div className="pointer-events-none absolute inset-0 overflow-hidden">
                {placeholderOverlays.map((ov) => (
                  <div
                    key={ov.id}
                    style={{
                      left: `${ov.leftPct}%`,
                      top: `${ov.topPct}%`,
                      width: `${ov.widthPct}%`,
                      height: `${ov.heightPct}%`,
                    }}
                    className="absolute flex items-center justify-center p-2"
                  >
                    <button
                      type="button"
                      onClick={() => handleOpenPhotoModal('fill-placeholder', ov.id)}
                      className="pointer-events-auto inline-flex min-h-[40px] max-w-full flex-col items-center justify-center gap-1 rounded-xl border border-white/30 bg-[#18181B]/85 px-3.5 py-2 text-center text-white shadow-lg backdrop-blur-xs transition-studio hover:scale-[1.03] hover:bg-[#6D28D9]"
                    >
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap">
                        <Upload className="h-3.5 w-3.5 shrink-0" />
                        Upload Your Photo
                      </span>
                      <span className="hidden max-w-[180px] truncate text-[10px] text-white/80 sm:block">
                        Gallery or Camera · Tap to insert
                      </span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Mobile compact zoom controls */}
          <div className="fixed right-3 bottom-[68px] z-10 flex items-center gap-1 rounded-lg border border-[#E4E4E8] bg-white/95 p-1 shadow-sm lg:hidden dark:border-[#272732] dark:bg-[#15151B]/95">
            <button
              type="button"
              onClick={() => applyZoomToCanvas(zoom - 0.1)}
              aria-label="Zoom out"
              className="flex h-7 w-7 items-center justify-center rounded text-[#52525B] dark:text-[#B4B4C0]"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => applyZoomToCanvas(fitZoom)}
              className="px-1.5 font-mono-tabular text-[11px] font-medium text-[#18181B] dark:text-[#F4F4F5]"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => applyZoomToCanvas(zoom + 0.1)}
              aria-label="Zoom in"
              className="flex h-7 w-7 items-center justify-center rounded text-[#52525B] dark:text-[#B4B4C0]"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>
        </section>

        {/* Desktop Right Properties Panel */}
        <aside
          aria-label="Element properties"
          className="hidden w-[276px] shrink-0 overflow-y-auto border-l border-[#E4E4E8] bg-white p-4 lg:block dark:border-[#272732] dark:bg-[#15151B]"
        >
          {propertiesPanelElement}
        </aside>
      </div>

      {/* Mobile Collapsible Bottom Editing Sheet */}
      {mobileSheet && (
        <div className="fixed inset-x-0 bottom-14 z-20 max-h-[52vh] overflow-y-auto rounded-t-2xl border-t border-[#E4E4E8] bg-white p-4 shadow-xl lg:hidden dark:border-[#272732] dark:bg-[#15151B]">
          <div className="mb-3 flex items-center justify-between border-b border-[#E4E4E8] pb-2 dark:border-[#272732]">
            <span className="font-display text-xs font-semibold capitalize text-[#18181B] dark:text-[#F4F4F5]">
              {mobileSheet === 'properties'
                ? 'Properties'
                : mobileSheet === 'ai'
                  ? 'AI Design Studio'
                  : mobileSheet}
            </span>
            <button
              type="button"
              onClick={() => setMobileSheet(null)}
              aria-label="Close panel"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#71717A] hover:bg-[#F4F4F6] dark:text-[#8A8A98] dark:hover:bg-[#24242F]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {mobileSheet === 'properties' ? propertiesPanelElement : leftPanelElement}
        </div>
      )}

      {/* Mobile Bottom Editor Toolbar — Touch-friendly horizontally scrollable strip without page overflow */}
      <nav
        aria-label="Mobile editor tools"
        className="z-30 flex h-14 w-full shrink-0 items-stretch overflow-x-auto border-t border-[#E4E4E8] bg-white lg:hidden dark:border-[#272732] dark:bg-[#15151B]"
      >
        {(
          [
            { id: 'ai', label: 'AI', icon: Sparkles },
            { id: 'text', label: 'Text', icon: Type },
            { id: 'shapes', label: 'Shapes', icon: Shapes },
            { id: 'images', label: 'Images', icon: Images },
            { id: 'backgrounds', label: 'Bg', icon: Palette },
            { id: 'templates', label: 'Starters', icon: LayoutTemplate },
            { id: 'layers', label: 'Layers', icon: Layers },
            { id: 'properties', label: 'Edit', icon: SlidersHorizontal },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = mobileSheet === item.id;
          const highlightEdit = item.id === 'properties' && selection.type !== 'none' && !active;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() =>
                setMobileSheet((prev) => (prev === item.id ? null : item.id))
              }
              aria-pressed={active}
              className={`flex min-w-[54px] flex-1 shrink-0 flex-col items-center justify-center gap-0.5 px-1.5 text-[10px] font-medium transition-studio ${
                active
                  ? 'text-[#6D28D9] dark:text-[#C4B5FD]'
                  : highlightEdit
                    ? 'text-[#18181B] dark:text-[#F4F4F5]'
                    : 'text-[#71717A] hover:text-[#18181B] dark:text-[#8A8A98] dark:hover:text-[#F4F4F5]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      <ExportModal
        open={exportOpen}
        projectTitle={designTitle || project.title}
        width={project.width}
        height={project.height}
        aspectRatio={project.aspectRatio}
        onClose={() => setExportOpen(false)}
        onExport={handleRunExport}
      />

      <ConfirmDialog
        open={confirmExitOpen}
        title="Leave without saving?"
        description="You have unsaved edits on this canvas. Save your design first, or discard your unsaved changes and leave."
        confirmLabel="Discard & leave"
        cancelLabel="Stay in editor"
        destructive
        onCancel={() => setConfirmExitOpen(false)}
        onConfirm={() => {
          void clearProjectDraft(project.id);
          setConfirmExitOpen(false);
          onExit();
        }}
      />

      <ConfirmDialog
        open={Boolean(pendingTemplate)}
        title="Apply starter template?"
        description="Applying this starter template will replace the current layers on your canvas. You can undo this change afterward."
        confirmLabel="Apply template"
        onCancel={() => setPendingTemplate(null)}
        onConfirm={() => {
          if (pendingTemplate) {
            void executeApplyTemplate(pendingTemplate);
          }
          setPendingTemplate(null);
        }}
      />

      <CustomerPhotoUploadModal
        open={photoModal !== null}
        title={
          photoModal?.mode === 'replace-image'
            ? 'Replace Photo'
            : photoModal?.mode === 'fill-placeholder'
              ? 'Upload Your Photo'
              : 'Add Photo to Canvas'
        }
        subtitle="Choose from Gallery or capture with your Camera. Preview Fill vs Fit before inserting."
        frameAspectRatio={photoModal?.frameAspectRatio ?? 1}
        initialFitMode={photoModal?.initialFitMode ?? 'cover'}
        confirmLabel={
          photoModal?.mode === 'replace-image'
            ? 'Replace Photo'
            : photoModal?.mode === 'fill-placeholder'
              ? 'Insert Photo into Frame'
              : 'Add to Canvas'
        }
        onClose={() => setPhotoModal(null)}
        onRemove={
          photoModal?.mode === 'replace-image'
            ? () => {
                handleDeleteSelected();
              }
            : undefined
        }
        onConfirm={handleConfirmPhotoModal}
      />
    </div>
  );
}
