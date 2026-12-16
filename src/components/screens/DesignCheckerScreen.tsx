import { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FolderKanban,
  Loader2,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  AIClientError,
  requestQualityCheck,
  requestUploadedDesignCheck,
} from '../../lib/aiClient';
import { getProjectDocument as loadProjectDocument } from '../../lib/editorDb';
import { getContrastRatio, processImageFile } from '../../lib/storage';
import type {
  AIQualityReport,
  CanvasLayerSnapshot,
  CanvasSnapshotPayload,
  LocalQualityMetrics,
  UploadedDesignCheckReport,
} from '../../types/ai';
import type { Project, ProjectDocument } from '../../types/workspace';
import { BetaAccessGate } from '../ui/BetaAccessGate';

type CheckerTab = 'saved' | 'upload';

interface LocalSavedAudit {
  overallScore: number;
  metrics: LocalQualityMetrics;
  snapshot: CanvasSnapshotPayload;
  findings: Array<{
    severity: 'high' | 'medium' | 'low';
    dimension: string;
    title: string;
    detail: string;
  }>;
}

function buildSnapshotAndLocalAudit(project: Project, doc: ProjectDocument): LocalSavedAudit {
  const rawObjects = Array.isArray((doc.canvasJson as { objects?: unknown[] })?.objects)
    ? ((doc.canvasJson as { objects: Array<Record<string, unknown>> }).objects)
    : [];

  const width = Math.max(100, doc.width || project.width || 1080);
  const height = Math.max(100, doc.height || project.height || 1080);
  const bgColor = doc.background?.color || project.backdropColor || '#FFFFFF';

  const layers: CanvasLayerSnapshot[] = rawObjects.map((obj, idx) => {
    const rawType = String(obj.type || 'shape').toLowerCase();
    const isText = rawType.includes('text');
    const isImage = rawType === 'image';
    const isLine = rawType === 'line';
    const left = Number(obj.left || 0);
    const top = Number(obj.top || 0);
    const scaleX = Number(obj.scaleX || 1);
    const scaleY = Number(obj.scaleY || 1);
    const objW = Number(obj.width || 120) * scaleX;
    const objH = Number(obj.height || 40) * scaleY;
    return {
      id: String(obj.pixoraId || `layer_${idx}`),
      name: String(obj.pixoraName || (isText ? String(obj.text || '').slice(0, 24) : `Layer ${idx + 1}`)),
      type: isText ? 'text' : isImage ? 'image' : isLine ? 'line' : 'shape',
      leftPct: Number(((left / width) * 100).toFixed(1)),
      topPct: Number(((top / height) * 100).toFixed(1)),
      widthPct: Number(((objW / width) * 100).toFixed(1)),
      heightPct: Number(((objH / height) * 100).toFixed(1)),
      angle: Number(obj.angle || 0),
      opacity: Number(obj.opacity ?? 1),
      locked: Boolean(obj.lockMovementX),
      visible: obj.visible !== false,
      text: isText ? String(obj.text || '') : undefined,
      fontFamily: isText ? String(obj.fontFamily || 'DM Sans') : undefined,
      fontSize: isText ? Math.round(Number(obj.fontSize || 24) * scaleY) : undefined,
      fontWeight: isText ? String(obj.fontWeight || '400') : undefined,
      textAlign: isText ? (String(obj.textAlign || 'left') as 'left' | 'center' | 'right') : undefined,
      fill: typeof obj.fill === 'string' ? obj.fill : undefined,
    };
  });

  const textLayers = layers.filter((l) => l.type === 'text' && l.visible);
  const lowContrastLayerIds: LocalQualityMetrics['lowContrastLayerIds'] = [];
  const smallTextLayerIds: LocalQualityMetrics['smallTextLayerIds'] = [];
  const outOfBoundsLayerIds: LocalQualityMetrics['outOfBoundsLayerIds'] = [];
  const overlappingPairs: LocalQualityMetrics['overlappingPairs'] = [];
  const distinctFonts = Array.from(
    new Set(textLayers.map((l) => l.fontFamily).filter((f): f is string => Boolean(f)))
  );

  for (const layer of layers) {
    if (!layer.visible) continue;
    if (
      layer.leftPct < -2 ||
      layer.topPct < -2 ||
      layer.leftPct + layer.widthPct > 103 ||
      layer.topPct + layer.heightPct > 103
    ) {
      outOfBoundsLayerIds.push({ id: layer.id, name: layer.name });
    }
    if (layer.type === 'text') {
      if ((layer.fontSize || 0) > 0 && (layer.fontSize || 0) < Math.max(14, width * 0.015)) {
        smallTextLayerIds.push({ id: layer.id, name: layer.name, fontSize: layer.fontSize || 12 });
      }
      if (layer.fill && /^#[0-9a-fA-F]{3,6}$/.test(layer.fill) && /^#[0-9a-fA-F]{3,6}$/.test(bgColor)) {
        const ratio = getContrastRatio(layer.fill, bgColor);
        if (ratio < 3.2) {
          lowContrastLayerIds.push({ id: layer.id, name: layer.name, ratio: Number(ratio.toFixed(2)) });
        }
      }
    }
  }

  for (let i = 0; i < textLayers.length; i += 1) {
    for (let j = i + 1; j < textLayers.length; j += 1) {
      const a = textLayers[i];
      const b = textLayers[j];
      const overlapX = a.leftPct < b.leftPct + b.widthPct && a.leftPct + a.widthPct > b.leftPct;
      const overlapY = a.topPct < b.topPct + b.heightPct && a.topPct + a.heightPct > b.topPct;
      if (overlapX && overlapY) {
        overlappingPairs.push({ aId: a.id, aName: a.name, bId: b.id, bName: b.name });
      }
    }
  }

  const findings: LocalSavedAudit['findings'] = [];
  if (overlappingPairs.length > 0) {
    findings.push({
      severity: 'high',
      dimension: 'Spacing & Alignment',
      title: `${overlappingPairs.length} overlapping text layer pair(s) detected`,
      detail: `Check "${overlappingPairs[0].aName}" and "${overlappingPairs[0].bName}" — increase vertical spacing so text never collides.`,
    });
  }
  if (lowContrastLayerIds.length > 0) {
    findings.push({
      severity: 'high',
      dimension: 'Contrast',
      title: `${lowContrastLayerIds.length} text layer(s) may have low contrast against the canvas background`,
      detail: `"${lowContrastLayerIds[0].name}" has ~${lowContrastLayerIds[0].ratio}:1 contrast against ${bgColor}. Add a contrast scrim or adjust text color if not sitting on a card.`,
    });
  }
  if (smallTextLayerIds.length > 0) {
    findings.push({
      severity: 'medium',
      dimension: 'Readability',
      title: `${smallTextLayerIds.length} small text layer(s) may be hard to read on mobile`,
      detail: `"${smallTextLayerIds[0].name}" is ${smallTextLayerIds[0].fontSize}px on a ${width}px wide canvas. Consider increasing font size for mobile legibility.`,
    });
  }
  if (outOfBoundsLayerIds.length > 0) {
    findings.push({
      severity: 'medium',
      dimension: 'Composition & Margins',
      title: `${outOfBoundsLayerIds.length} layer(s) extend outside safe canvas edges`,
      detail: `"${outOfBoundsLayerIds[0].name}" sits past the outer edge. Keep key text inside a 5–8% safe margin.`,
    });
  }
  if (distinctFonts.length > 3) {
    findings.push({
      severity: 'low',
      dimension: 'Hierarchy & Typography',
      title: `${distinctFonts.length} distinct font families used`,
      detail: `Using ${distinctFonts.join(', ')} can dilute hierarchy. Stick to 2 complementary fonts (1 heading + 1 body).`,
    });
  }

  const penalty =
    overlappingPairs.length * 14 +
    lowContrastLayerIds.length * 12 +
    smallTextLayerIds.length * 6 +
    outOfBoundsLayerIds.length * 6 +
    Math.max(0, distinctFonts.length - 3) * 5;
  const overallScore = Math.max(35, Math.min(98, 96 - penalty));

  return {
    overallScore,
    metrics: {
      layerCount: layers.length,
      textLayerCount: textLayers.length,
      lowContrastLayerIds,
      overlappingPairs,
      outOfBoundsLayerIds,
      smallTextLayerIds,
      distinctFonts,
    },
    snapshot: {
      width,
      height,
      formatLabel: project.formatLabel,
      background: {
        type: doc.background?.type || 'solid',
        color: bgColor,
        gradientStart: doc.background?.gradientStart,
        gradientEnd: doc.background?.gradientEnd,
        gradientAngle: doc.background?.gradientAngle,
      },
      layers,
    },
    findings,
  };
}

export function DesignCheckerScreen() {
  const { projects, openProjectInEditor, openFeedbackModal, navigate, pushToast } = useWorkspace();
  const { isSignedIn, betaAccess, signInWithGoogle, signingIn, refreshAccountData } = useAuth();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState<CheckerTab>('saved');

  // Saved Design State
  const [selectedProjectId, setSelectedProjectId] = useState<string>(projects[0]?.id || '');
  const [localAudit, setLocalAudit] = useState<LocalSavedAudit | null>(null);
  const [savedAIReport, setSavedAIReport] = useState<{ report: AIQualityReport; model: string } | null>(null);
  const [loadingSavedLocal, setLoadingSavedLocal] = useState(false);
  const [loadingSavedAI, setLoadingSavedAI] = useState(false);
  const [savedError, setSavedError] = useState<string | null>(null);

  // Uploaded Image State
  const [uploadedPreview, setUploadedPreview] = useState<{
    name: string;
    dataUrl: string;
    mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
    width: number;
    height: number;
  } | null>(null);
  const [designType, setDesignType] = useState('Instagram Post / Business Poster');
  const [creatorNotes, setCreatorNotes] = useState('');
  const [loadingUploadAI, setLoadingUploadAI] = useState(false);
  const [uploadReport, setUploadReport] = useState<{
    report: UploadedDesignCheckReport;
    model: string;
  } | null>(null);
  const [uploadError, setUploadError] = useState<{ message: string; code?: string } | null>(null);

  const selectedProject = projects.find((p) => p.id === selectedProjectId) ?? projects[0] ?? null;

  const handleRunLocalSavedAudit = async (project: Project | null) => {
    if (!project) return;
    setLoadingSavedLocal(true);
    setSavedError(null);
    setSavedAIReport(null);
    try {
      const doc = await loadProjectDocument(project.id);
      if (!doc) {
        setLocalAudit(null);
        setSavedError(
          'This project does not have saved canvas layers yet. Open it in the Design Editor and save once first.'
        );
        return;
      }
      const audit = buildSnapshotAndLocalAudit(project, doc);
      setLocalAudit(audit);
    } catch (err) {
      setSavedError(err instanceof Error ? err.message : 'Unable to inspect saved design.');
    } finally {
      setLoadingSavedLocal(false);
    }
  };

  const handleRunDeepSavedAICheck = async () => {
    if (!localAudit) return;
    if (!isSignedIn) {
      setSavedError('Sign in with Google to run Gemini AI deep critique on your saved design.');
      return;
    }
    setLoadingSavedAI(true);
    setSavedError(null);
    try {
      const response = await requestQualityCheck({
        canvas: localAudit.snapshot,
        localMetrics: localAudit.metrics,
      });
      setSavedAIReport({ report: response.report, model: response.model });
      void refreshAccountData();
      pushToast({ title: 'AI design critique complete', tone: 'success' });
    } catch (err) {
      setSavedError(
        err instanceof AIClientError ? err.message : 'Could not complete AI critique right now.'
      );
    } finally {
      setLoadingSavedAI(false);
    }
  };

  const handleUploadFile = async (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    setUploadReport(null);
    try {
      const processed = await processImageFile(file, 1400);
      const mime =
        processed.mimeType === 'image/png' || processed.mimeType === 'image/webp'
          ? processed.mimeType
          : 'image/jpeg';
      setUploadedPreview({
        name: file.name,
        dataUrl: processed.dataUrl,
        mimeType: mime,
        width: processed.width,
        height: processed.height,
      });
    } catch (err) {
      setUploadError({
        message: err instanceof Error ? err.message : 'Please select a PNG, JPG, or WebP image.',
      });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAnalyzeUploadedDesign = async () => {
    if (!uploadedPreview) return;
    if (!isSignedIn) {
      setUploadError({
        code: 'AUTH_REQUIRED',
        message: 'Sign in with Google to run AI visual design analysis on uploaded images.',
      });
      return;
    }
    setLoadingUploadAI(true);
    setUploadError(null);
    try {
      const response = await requestUploadedDesignCheck({
        imageDataUrl: uploadedPreview.dataUrl,
        mimeType: uploadedPreview.mimeType,
        width: uploadedPreview.width,
        height: uploadedPreview.height,
        designType,
        notes: creatorNotes.trim() || undefined,
      });
      setUploadReport({ report: response.report, model: response.model });
      void refreshAccountData();
      pushToast({ title: 'Uploaded design analyzed', tone: 'success' });
    } catch (err) {
      if (err instanceof AIClientError) {
        setUploadError({ message: err.message, code: err.code });
      } else {
        setUploadError({
          message: err instanceof Error ? err.message : 'Could not analyze uploaded image.',
        });
      }
    } finally {
      setLoadingUploadAI(false);
    }
  };

  if (isSignedIn && betaAccess.checked && !betaAccess.allowed) {
    return <BetaAccessGate featureName="AI Design Checker" />;
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 border-b border-[#E4E4E8] pb-5 sm:flex-row sm:items-end dark:border-[#272732]">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#18181B] sm:text-3xl dark:text-[#F4F4F5]">
            AI Design Checker
          </h1>
          <p className="mt-1 text-sm text-[#52525B] dark:text-[#B4B4C0]">
            Audit readability, spacing, alignment, contrast, visual hierarchy, and composition on saved PIXORA projects or uploaded designs.
          </p>
        </div>

        <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E8] bg-white px-3 py-2 text-xs text-[#52525B] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#B4B4C0]">
          <ShieldCheck className="h-4 w-4 text-emerald-600" />
          Read-only audit — never auto-modifies your design
        </div>
      </header>

      {/* Mode Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('saved')}
          className={`inline-flex h-10 items-center gap-2 rounded-lg border px-4 text-xs font-medium transition-studio ${
            activeTab === 'saved'
              ? 'border-[#6D28D9] bg-[#F5F3FF] text-[#5B21B6] dark:border-[#8B5CF6] dark:bg-[#7C3AED]/15 dark:text-[#DDD6FE]'
              : 'border-[#E4E4E8] bg-white text-[#52525B] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#B4B4C0]'
          }`}
        >
          <FolderKanban className="h-3.5 w-3.5" />
          Check Existing PIXORA Design ({projects.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('upload')}
          className={`inline-flex h-10 items-center gap-2 rounded-lg border px-4 text-xs font-medium transition-studio ${
            activeTab === 'upload'
              ? 'border-[#6D28D9] bg-[#F5F3FF] text-[#5B21B6] dark:border-[#8B5CF6] dark:bg-[#7C3AED]/15 dark:text-[#DDD6FE]'
              : 'border-[#E4E4E8] bg-white text-[#52525B] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#B4B4C0]'
          }`}
        >
          <Upload className="h-3.5 w-3.5" />
          Check Uploaded Design Image
        </button>
      </div>

      {activeTab === 'saved' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="space-y-4 rounded-xl border border-[#E4E4E8] bg-white p-5 lg:col-span-5 dark:border-[#272732] dark:bg-[#15151B]">
            <h2 className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              Select Saved Design
            </h2>
            {projects.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#D4D4DC] p-6 text-center dark:border-[#363645]">
                <p className="text-xs text-[#52525B] dark:text-[#B4B4C0]">
                  No saved projects yet. Open any template to create your first design, or switch to the Uploaded Design Image tab.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('templates')}
                  className="mt-3 inline-flex h-9 items-center rounded-lg bg-[#6D28D9] px-3.5 text-xs font-medium text-white hover:bg-[#5B21B6]"
                >
                  Browse Templates
                </button>
              </div>
            ) : (
              <>
                <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                  {projects.map((proj) => {
                    const selected = (selectedProject?.id || '') === proj.id;
                    return (
                      <button
                        key={proj.id}
                        type="button"
                        onClick={() => {
                          setSelectedProjectId(proj.id);
                          setLocalAudit(null);
                          setSavedAIReport(null);
                          setSavedError(null);
                        }}
                        className={`flex w-full items-center gap-3 rounded-lg border p-2.5 text-left transition-studio ${
                          selected
                            ? 'border-[#6D28D9] bg-[#F5F3FF]/60 dark:border-[#8B5CF6] dark:bg-[#7C3AED]/15'
                            : 'border-[#E4E4E8] bg-[#FAFAFB] hover:border-[#D4D4DC] dark:border-[#272732] dark:bg-[#1C1C24]'
                        }`}
                      >
                        <div
                          className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded border border-black/10"
                          style={{ backgroundColor: proj.backdropColor }}
                        >
                          {proj.thumbnailDataUrl ? (
                            <img
                              src={proj.thumbnailDataUrl}
                              alt={proj.title}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span className="text-[10px] font-medium text-[#71717A]">Canvas</span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                            {proj.title}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#71717A]">
                            {proj.formatLabel} · {proj.width}×{proj.height}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    type="button"
                    disabled={!selectedProject || loadingSavedLocal}
                    onClick={() => void handleRunLocalSavedAudit(selectedProject)}
                    className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-[#6D28D9] px-4 text-xs font-medium text-white hover:bg-[#5B21B6] disabled:opacity-50"
                  >
                    {loadingSavedLocal ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ScanSearch className="h-3.5 w-3.5" />
                    )}
                    Inspect Layout &amp; Contrast (Free)
                  </button>
                  {selectedProject && (
                    <button
                      type="button"
                      onClick={() => openProjectInEditor(selectedProject.id)}
                      className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#E4E4E8] px-3 text-xs font-medium text-[#18181B] hover:bg-[#F4F4F6] dark:border-[#272732] dark:text-[#F4F4F5]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Editor
                    </button>
                  )}
                </div>
              </>
            )}

            {savedError && (
              <div
                role="alert"
                className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900 dark:border-red-900/50 dark:bg-red-950/35 dark:text-red-200"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{savedError}</span>
                </div>
                {isSignedIn && (
                  <button
                    type="button"
                    onClick={() =>
                      openFeedbackModal({
                        category: 'ai_failure',
                        title: 'AI Design Checker failed on saved design',
                        message: savedError,
                        pageContext: '/design-checker',
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-current/30 bg-white px-2.5 py-1 text-[11px] font-medium dark:bg-[#1C1C24]"
                  >
                    Report AI Issue
                  </button>
                )}
              </div>
            )}
          </section>

          {/* Saved Design Audit Results */}
          <section className="space-y-4 lg:col-span-7">
            {!localAudit ? (
              <div className="rounded-xl border border-dashed border-[#D4D4DC] bg-white p-8 text-center dark:border-[#363645] dark:bg-[#15151B]">
                <ScanSearch className="mx-auto h-6 w-6 text-[#6D28D9]" />
                <h2 className="mt-3 font-display text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                  Select a saved project to inspect
                </h2>
                <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
                  Runs an instant deterministic check for overlapping text, low contrast, tiny fonts, safe margins, and font pairing, plus optional Gemini AI deep review.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-xl border border-[#E4E4E8] bg-white p-5 dark:border-[#272732] dark:bg-[#15151B]">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-[#6D28D9] dark:text-[#A78BFA]">
                        Local Structural Audit · {selectedProject?.title}
                      </p>
                      <p className="mt-0.5 text-2xl font-bold font-mono-tabular text-[#18181B] dark:text-[#F4F4F5]">
                        {localAudit.overallScore} / 100
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={loadingSavedAI}
                      onClick={() => void handleRunDeepSavedAICheck()}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#6D28D9] px-3.5 text-xs font-medium text-white hover:bg-[#5B21B6] disabled:opacity-50"
                    >
                      {loadingSavedAI ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      Run Deep Gemini AI Critique
                    </button>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <div className="rounded-lg border border-[#E4E4E8] p-2.5 dark:border-[#272732]">
                      <p className="text-[11px] text-[#71717A]">Layers</p>
                      <p className="font-mono-tabular text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                        {localAudit.metrics.layerCount}
                      </p>
                    </div>
                    <div className="rounded-lg border border-[#E4E4E8] p-2.5 dark:border-[#272732]">
                      <p className="text-[11px] text-[#71717A]">Text Overlaps</p>
                      <p className="font-mono-tabular text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                        {localAudit.metrics.overlappingPairs.length}
                      </p>
                    </div>
                    <div className="rounded-lg border border-[#E4E4E8] p-2.5 dark:border-[#272732]">
                      <p className="text-[11px] text-[#71717A]">Low Contrast</p>
                      <p className="font-mono-tabular text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                        {localAudit.metrics.lowContrastLayerIds.length}
                      </p>
                    </div>
                    <div className="rounded-lg border border-[#E4E4E8] p-2.5 dark:border-[#272732]">
                      <p className="text-[11px] text-[#71717A]">Fonts Used</p>
                      <p className="font-mono-tabular text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                        {localAudit.metrics.distinctFonts.length}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 space-y-2">
                    {localAudit.findings.length === 0 ? (
                      <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/35 dark:text-emerald-200">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        No structural overlaps, clipping, or low-contrast text issues detected in local inspection.
                      </div>
                    ) : (
                      localAudit.findings.map((finding, idx) => (
                        <div
                          key={idx}
                          className="rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] p-3 text-xs dark:border-[#272732] dark:bg-[#1C1C24]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                              {finding.title}
                            </span>
                            <span className="rounded bg-[#F5F3FF] px-2 py-0.5 text-[10px] font-medium text-[#5B21B6] dark:bg-[#7C3AED]/20 dark:text-[#DDD6FE]">
                              {finding.dimension}
                            </span>
                          </div>
                          <p className="mt-1 leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
                            {finding.detail}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {savedAIReport && (
                  <div className="space-y-4 rounded-xl border border-[#6D28D9]/35 bg-white p-5 dark:border-[#8B5CF6]/40 dark:bg-[#15151B]">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-medium text-[#6D28D9] dark:text-[#A78BFA]">
                          Gemini AI Critique · {savedAIReport.model}
                        </p>
                        <p className="mt-0.5 text-xl font-bold font-mono-tabular text-[#18181B] dark:text-[#F4F4F5]">
                          {savedAIReport.report.overallScore} / 100
                        </p>
                      </div>
                      {selectedProject && (
                        <button
                          type="button"
                          onClick={() => openProjectInEditor(selectedProject.id)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E4E4E8] px-3 text-xs font-medium text-[#18181B] dark:border-[#272732] dark:text-[#F4F4F5]"
                        >
                          Edit Design Manually
                        </button>
                      )}
                    </div>
                    <p className="text-xs leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
                      {savedAIReport.report.summary}
                    </p>
                    <div className="space-y-2">
                      {savedAIReport.report.issues.map((issue) => (
                        <div
                          key={issue.id}
                          className="rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] p-3 text-xs dark:border-[#272732] dark:bg-[#1C1C24]"
                        >
                          <p className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                            [{issue.category.toUpperCase()}] {issue.title}
                          </p>
                          <p className="mt-1 text-[#52525B] dark:text-[#B4B4C0]">{issue.explanation}</p>
                          <p className="mt-1 font-medium text-[#5B21B6] dark:text-[#C4B5FD]">
                            Suggestion: {issue.suggestion}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      ) : (
        /* TAB 2 — UPLOADED DESIGN IMAGE CHECKER */
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="space-y-4 rounded-xl border border-[#E4E4E8] bg-white p-5 lg:col-span-5 dark:border-[#272732] dark:bg-[#15151B]">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                Upload Any Graphic Design
              </h2>
              <p className="mt-0.5 text-xs text-[#71717A]">
                Upload a poster, Instagram post, YouTube thumbnail, or banner (PNG, JPG, WebP) for a 6-point AI design audit.
              </p>
            </div>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[#D4D4DC] bg-[#FAFAFB] p-6 text-center transition-studio hover:border-[#6D28D9] dark:border-[#363645] dark:bg-[#1C1C24]"
            >
              {uploadedPreview ? (
                <img
                  src={uploadedPreview.dataUrl}
                  alt={uploadedPreview.name}
                  className="max-h-56 rounded-lg object-contain"
                />
              ) : (
                <>
                  <Upload className="h-5 w-5 text-[#6D28D9]" />
                  <span className="text-xs font-medium text-[#18181B] dark:text-[#F4F4F5]">
                    Choose Design Image to Analyze
                  </span>
                </>
              )}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => void handleUploadFile(e.target.files?.[0])}
            />

            {uploadedPreview && (
              <p className="font-mono-tabular text-[11px] text-[#71717A]">
                {uploadedPreview.name} · {uploadedPreview.width}×{uploadedPreview.height}px
              </p>
            )}

            <label className="block">
              <span className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
                Design Format / Context
              </span>
              <input
                type="text"
                value={designType}
                onChange={(e) => setDesignType(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-[#E4E4E8] bg-white px-3 text-xs text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
                Optional Focus Notes
              </span>
              <textarea
                rows={2}
                maxLength={300}
                value={creatorNotes}
                onChange={(e) => setCreatorNotes(e.target.value)}
                placeholder="e.g. Will be viewed mostly on mobile WhatsApp status..."
                className="mt-1 w-full rounded-lg border border-[#E4E4E8] bg-white px-3 py-2 text-xs text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
              />
            </label>

            {uploadError && (
              <div
                role="alert"
                className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900 dark:border-red-900/50 dark:bg-red-950/35 dark:text-red-200"
              >
                <p>{uploadError.message}</p>
                <div className="flex flex-wrap gap-2">
                  {uploadError.code === 'AUTH_REQUIRED' && (
                    <button
                      type="button"
                      disabled={signingIn}
                      onClick={() => void signInWithGoogle()}
                      className="rounded-md bg-[#6D28D9] px-3 py-1.5 text-xs font-medium text-white"
                    >
                      Sign in with Google
                    </button>
                  )}
                  {uploadError.code && uploadError.code !== 'AUTH_REQUIRED' && (
                    <button
                      type="button"
                      onClick={() =>
                        openFeedbackModal({
                          category: 'ai_failure',
                          title: `AI Design Checker failed (${uploadError.code})`,
                          message: uploadError.message,
                          pageContext: '/design-checker',
                        })
                      }
                      className="rounded-md border border-current/30 bg-white px-2.5 py-1 text-[11px] font-medium dark:bg-[#1C1C24]"
                    >
                      Report AI Issue
                    </button>
                  )}
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={!uploadedPreview || loadingUploadAI}
              onClick={() => void handleAnalyzeUploadedDesign()}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#6D28D9] px-4 text-xs font-medium text-white hover:bg-[#5B21B6] disabled:opacity-50"
            >
              {loadingUploadAI ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Analyzing Design...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Run AI Design Check
                </>
              )}
            </button>
          </section>

          <section className="space-y-4 lg:col-span-7">
            {!uploadReport ? (
              <div className="rounded-xl border border-dashed border-[#D4D4DC] bg-white p-8 text-center dark:border-[#363645] dark:bg-[#15151B]">
                <ScanSearch className="mx-auto h-6 w-6 text-[#6D28D9]" />
                <h2 className="mt-3 font-display text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                  6-Dimension Visual Audit
                </h2>
                <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
                  Upload any finished or work-in-progress design to get honest scores and practical suggestions across Readability, Spacing, Alignment, Contrast, Visual Hierarchy, and Composition.
                </p>
              </div>
            ) : (
              <div className="space-y-4 rounded-xl border border-[#E4E4E8] bg-white p-5 dark:border-[#272732] dark:bg-[#15151B]">
                <div className="flex items-center justify-between border-b border-[#E4E4E8] pb-4 dark:border-[#272732]">
                  <div>
                    <p className="text-xs font-medium text-[#6D28D9] dark:text-[#A78BFA]">
                      AI Visual Design Audit · {uploadReport.model}
                    </p>
                    <p className="mt-1 text-2xl font-bold font-mono-tabular text-[#18181B] dark:text-[#F4F4F5]">
                      {uploadReport.report.overallScore} / 100
                    </p>
                  </div>
                </div>

                <p className="text-sm leading-relaxed text-[#18181B] dark:text-[#F4F4F5]">
                  {uploadReport.report.summary}
                </p>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {(
                    Object.entries(uploadReport.report.dimensionScores) as Array<[string, number]>
                  ).map(([dim, score]) => (
                    <div
                      key={dim}
                      className="rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] p-3 dark:border-[#272732] dark:bg-[#1C1C24]"
                    >
                      <p className="text-[11px] capitalize text-[#71717A]">{dim}</p>
                      <p className="mt-0.5 font-mono-tabular text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                        {score}/100
                      </p>
                    </div>
                  ))}
                </div>

                {uploadReport.report.strengths.length > 0 && (
                  <div className="space-y-1.5">
                    <h3 className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                      What Works Well
                    </h3>
                    <ul className="space-y-1 text-xs text-[#52525B] dark:text-[#B4B4C0]">
                      {uploadReport.report.strengths.map((s, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          <span>{s}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="space-y-2.5">
                  <h3 className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                    Practical Suggestions ({uploadReport.report.suggestions.length})
                  </h3>
                  {uploadReport.report.suggestions.map((sug) => (
                    <div
                      key={sug.id}
                      className="rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] p-3.5 text-xs dark:border-[#272732] dark:bg-[#1C1C24]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                          {sug.title}
                        </p>
                        <span className="rounded bg-[#F5F3FF] px-2 py-0.5 text-[10px] font-medium capitalize text-[#5B21B6] dark:bg-[#7C3AED]/20 dark:text-[#DDD6FE]">
                          {sug.dimension} · {sug.severity}
                        </span>
                      </div>
                      <p className="mt-1 text-[#52525B] dark:text-[#B4B4C0]">{sug.observation}</p>
                      <p className="mt-1.5 font-medium text-[#5B21B6] dark:text-[#C4B5FD]">
                        Recommended fix: {sug.recommendation}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
