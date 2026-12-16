import { useMemo, useState } from 'react';
import { ArrowLeftRight, ArrowRight, Check, LayoutGrid, SlidersHorizontal, Sparkles } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { calculateAspectRatio, DESIGN_PRESETS, getPresetById } from '../../data/presets';
import type { DesignFormatId } from '../../types/workspace';
import { AIDesignGenerator } from '../ai/AIDesignGenerator';

const BACKDROP_OPTIONS = [
  { label: 'Pure White', hex: '#FFFFFF' },
  { label: 'Warm Paper', hex: '#F6F5F1' },
  { label: 'Soft Neutral', hex: '#F4F4F6' },
  { label: 'Charcoal', hex: '#18181B' },
];

export function CreateDesignScreen() {
  const {
    createProject,
    brandKit,
    openProjectInEditor,
    navigate,
    createScreenMode,
    setCreateScreenMode,
  } = useWorkspace();

  const [selectedFormatId, setSelectedFormatId] = useState<DesignFormatId>('instagram-post');
  const [title, setTitle] = useState('');
  const [customWidth, setCustomWidth] = useState('1440');
  const [customHeight, setCustomHeight] = useState('1080');
  const [swapped, setSwapped] = useState(false);
  const [backdropColor, setBackdropColor] = useState('#FFFFFF');
  const [dimensionError, setDimensionError] = useState<string | null>(null);
  const [createdProjectId, setCreatedProjectId] = useState<string | null>(null);

  const selectedPreset = useMemo(() => getPresetById(selectedFormatId), [selectedFormatId]);

  const effectiveDimensions = useMemo(() => {
    if (selectedFormatId === 'custom') {
      const w = Number.parseInt(customWidth, 10);
      const h = Number.parseInt(customHeight, 10);
      const safeW = Number.isFinite(w) && w > 0 ? w : 1080;
      const safeH = Number.isFinite(h) && h > 0 ? h : 1080;
      return {
        width: safeW,
        height: safeH,
        aspectRatio: calculateAspectRatio(safeW, safeH),
      };
    }

    const width = swapped ? selectedPreset.height : selectedPreset.width;
    const height = swapped ? selectedPreset.width : selectedPreset.height;
    return {
      width,
      height,
      aspectRatio: swapped ? calculateAspectRatio(width, height) : selectedPreset.aspectRatio,
    };
  }, [selectedFormatId, customWidth, customHeight, selectedPreset, swapped]);

  const backdropPalette = useMemo(() => {
    const list = [...BACKDROP_OPTIONS];
    if (brandKit.updatedAt && brandKit.primaryColor) {
      const alreadyIncluded = list.some(
        (item) => item.hex.toLowerCase() === brandKit.primaryColor.toLowerCase()
      );
      if (!alreadyIncluded) {
        list.push({ label: 'Brand Primary', hex: brandKit.primaryColor });
      }
    }
    return list;
  }, [brandKit]);

  const handleSelectFormat = (id: DesignFormatId) => {
    setSelectedFormatId(id);
    setSwapped(false);
    setDimensionError(null);
    setCreatedProjectId(null);
  };

  const handleSwapOrientation = () => {
    if (selectedFormatId === 'custom') {
      setCustomWidth(customHeight);
      setCustomHeight(customWidth);
      return;
    }
    if (selectedPreset.supportsOrientationSwap) {
      setSwapped((prev) => !prev);
    }
  };

  const handleCreateSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setDimensionError(null);

    if (selectedFormatId === 'custom') {
      const w = Number.parseInt(customWidth, 10);
      const h = Number.parseInt(customHeight, 10);
      if (!Number.isFinite(w) || !Number.isFinite(h) || w < 100 || h < 100 || w > 8000 || h > 8000) {
        setDimensionError('Width and height must be between 100 px and 8000 px.');
        return;
      }
    }

    const project = createProject({
      title: title.trim() || `Untitled ${selectedPreset.name}`,
      formatId: selectedFormatId,
      formatLabel: selectedPreset.name,
      width: effectiveDimensions.width,
      height: effectiveDimensions.height,
      aspectRatio: effectiveDimensions.aspectRatio,
      backdropColor,
    });

    if (project) {
      setCreatedProjectId(project.id);
      setTitle('');
      openProjectInEditor(project.id);
    }
  };

  return (
    <div className="space-y-8">
      <header className="flex flex-col justify-between gap-4 border-b border-[#E4E4E8] pb-6 sm:flex-row sm:items-end dark:border-[#272732]">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#18181B] sm:text-3xl dark:text-[#F4F4F5]">
            Create Design
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#52525B] dark:text-[#B4B4C0]">
            {createScreenMode === 'ai'
              ? 'Generate an editable canvas layout (Mode A) from your brief, then customize with your own uploaded photos in the editor.'
              : 'Choose a ready-made format or set custom pixel dimensions to initialize a blank canvas.'}
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Design creation mode"
          className="inline-flex shrink-0 rounded-lg border border-[#E4E4E8] bg-[#F4F4F6] p-1 dark:border-[#272732] dark:bg-[#1C1C24]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={createScreenMode === 'ai'}
            onClick={() => setCreateScreenMode('ai')}
            className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-studio whitespace-nowrap ${
              createScreenMode === 'ai'
                ? 'bg-white text-[#6D28D9] shadow-xs dark:bg-[#15151B] dark:text-[#C4B5FD]'
                : 'text-[#52525B] hover:text-[#18181B] dark:text-[#B4B4C0] dark:hover:text-[#F4F4F5]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            AI Generator
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={createScreenMode === 'blank'}
            onClick={() => setCreateScreenMode('blank')}
            className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-studio whitespace-nowrap ${
              createScreenMode === 'blank'
                ? 'bg-white text-[#18181B] shadow-xs dark:bg-[#15151B] dark:text-[#F4F4F5]'
                : 'text-[#52525B] hover:text-[#18181B] dark:text-[#B4B4C0] dark:hover:text-[#F4F4F5]'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Blank &amp; Presets
          </button>
        </div>
      </header>

      {createScreenMode === 'ai' ? (
        <AIDesignGenerator />
      ) : (
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Format Preset Grid */}
        <section aria-label="Design formats" className="lg:col-span-8">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {DESIGN_PRESETS.map((preset) => {
              const isSelected = selectedFormatId === preset.id;
              const isCustom = preset.id === 'custom';

              // Proportional wireframe preview box capped neatly inside 48×48 stage
              const ratio = preset.width / preset.height;
              const frameWidth = ratio >= 1 ? 42 : Math.max(20, Math.round(42 * ratio));
              const frameHeight = ratio >= 1 ? Math.max(20, Math.round(42 / ratio)) : 42;

              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectFormat(preset.id)}
                  aria-pressed={isSelected}
                  className={`flex items-start gap-4 rounded-xl border p-4 text-left transition-studio ${
                    isSelected
                      ? 'border-[#6D28D9] bg-[#F5F3FF]/55 dark:border-[#8B5CF6] dark:bg-[#7C3AED]/12'
                      : 'border-[#E4E4E8] bg-white hover:border-[#D4D4DC] dark:border-[#272732] dark:bg-[#15151B] dark:hover:border-[#363645]'
                  }`}
                >
                  {/* Proportional Aspect Wireframe */}
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] dark:border-[#272732] dark:bg-[#1C1C24]">
                    {isCustom ? (
                      <SlidersHorizontal
                        className={`h-5 w-5 ${
                          isSelected
                            ? 'text-[#6D28D9] dark:text-[#C4B5FD]'
                            : 'text-[#71717A] dark:text-[#8A8A98]'
                        }`}
                      />
                    ) : (
                      <div
                        style={{ width: `${frameWidth}px`, height: `${frameHeight}px` }}
                        className={`rounded-[3px] border transition-studio ${
                          isSelected
                            ? 'border-[#6D28D9] bg-[#6D28D9]/15 dark:border-[#A78BFA] dark:bg-[#8B5CF6]/20'
                            : 'border-[#A1A1AA] bg-white dark:border-[#52525B] dark:bg-[#15151B]'
                        }`}
                      />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                        {preset.name}
                      </span>
                      {isSelected && (
                        <Check className="h-4 w-4 shrink-0 text-[#6D28D9] dark:text-[#C4B5FD]" />
                      )}
                    </div>

                    <p className="mt-1 font-mono-tabular text-xs text-[#52525B] dark:text-[#B4B4C0]">
                      {isCustom
                        ? '100 – 8000 px · Any ratio'
                        : `${preset.width} × ${preset.height} px · ${preset.aspectRatio}`}
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#71717A] dark:text-[#8A8A98]">
                      {preset.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Right Design Setup Panel */}
        <aside className="lg:col-span-4">
          <form
            onSubmit={handleCreateSubmit}
            className="sticky top-20 rounded-xl border border-[#E4E4E8] bg-white p-5 dark:border-[#272732] dark:bg-[#15151B]"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#E4E4E8] pb-4 dark:border-[#272732]">
              <div>
                <p className="text-xs text-[#71717A] dark:text-[#8A8A98]">Selected format</p>
                <h2 className="mt-0.5 font-display text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                  {selectedPreset.name}
                </h2>
              </div>
              {(selectedPreset.supportsOrientationSwap || selectedFormatId === 'custom') && (
                <button
                  type="button"
                  onClick={handleSwapOrientation}
                  title="Swap width and height"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E4E4E8] px-2.5 text-xs font-medium text-[#52525B] transition-studio hover:bg-[#F4F4F6] hover:text-[#18181B] whitespace-nowrap shrink-0 dark:border-[#272732] dark:text-[#B4B4C0] dark:hover:bg-[#1C1C24] dark:hover:text-[#F4F4F5]"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  Swap
                </button>
              )}
            </div>

            {/* Live Proportional Stage Preview */}
            <div className="mt-4 flex h-40 items-center justify-center rounded-lg border border-[#E4E4E8] bg-[#F4F4F6] p-4 dark:border-[#272732] dark:bg-[#1C1C24]">
              <div
                style={{
                  aspectRatio: `${effectiveDimensions.width} / ${effectiveDimensions.height}`,
                  backgroundColor: backdropColor,
                }}
                className="flex max-h-full max-w-full flex-col items-center justify-center rounded-xs border border-black/15 px-3 py-2 text-center shadow-xs dark:border-white/20"
              >
                <span
                  className={`font-mono-tabular text-[11px] font-medium ${
                    backdropColor === '#18181B' ? 'text-zinc-200' : 'text-zinc-700'
                  }`}
                >
                  {effectiveDimensions.width} × {effectiveDimensions.height}
                </span>
                <span
                  className={`mt-0.5 font-mono-tabular text-[10px] ${
                    backdropColor === '#18181B' ? 'text-zinc-400' : 'text-zinc-500'
                  }`}
                >
                  {effectiveDimensions.aspectRatio}
                </span>
              </div>
            </div>

            {/* Custom Dimensions Inputs */}
            {selectedFormatId === 'custom' && (
              <div className="mt-4 space-y-2">
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
                      Width (px)
                    </span>
                    <input
                      type="number"
                      min={100}
                      max={8000}
                      value={customWidth}
                      onChange={(event) => {
                        setCustomWidth(event.target.value);
                        setDimensionError(null);
                      }}
                      className="mt-1 w-full rounded-lg border border-[#E4E4E8] bg-white px-3 py-2 font-mono-tabular text-sm text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
                      Height (px)
                    </span>
                    <input
                      type="number"
                      min={100}
                      max={8000}
                      value={customHeight}
                      onChange={(event) => {
                        setCustomHeight(event.target.value);
                        setDimensionError(null);
                      }}
                      className="mt-1 w-full rounded-lg border border-[#E4E4E8] bg-white px-3 py-2 font-mono-tabular text-sm text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
                    />
                  </label>
                </div>
                {dimensionError && (
                  <p className="text-xs text-[#DC2626] dark:text-red-400">{dimensionError}</p>
                )}
              </div>
            )}

            {/* Project Title */}
            <label className="mt-4 block">
              <span className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
                Project Name
              </span>
              <input
                type="text"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder={`Untitled ${selectedPreset.name}`}
                className="mt-1 w-full rounded-lg border border-[#E4E4E8] bg-white px-3 py-2 text-sm text-[#18181B] placeholder:text-[#71717A] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5] dark:placeholder:text-[#8A8A98]"
              />
            </label>

            {/* Starting Backdrop */}
            <div className="mt-4">
              <span className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
                Starting Canvas Backdrop
              </span>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {backdropPalette.map((swatch) => {
                  const active = backdropColor.toLowerCase() === swatch.hex.toLowerCase();
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      onClick={() => setBackdropColor(swatch.hex)}
                      title={`${swatch.label} (${swatch.hex})`}
                      aria-label={`Select ${swatch.label} backdrop`}
                      aria-pressed={active}
                      className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-studio ${
                        active
                          ? 'ring-2 ring-[#6D28D9] ring-offset-2 ring-offset-white dark:ring-[#8B5CF6] dark:ring-offset-[#15151B]'
                          : 'border-[#D4D4DC] dark:border-[#363645]'
                      }`}
                      style={{ backgroundColor: swatch.hex }}
                    >
                      {active && (
                        <Check
                          className={`h-3.5 w-3.5 ${
                            swatch.hex === '#18181B' || swatch.label === 'Brand Primary'
                              ? 'text-white'
                              : 'text-[#18181B]'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dimension Summary */}
            <dl className="mt-5 flex items-center justify-between border-t border-[#E4E4E8] pt-4 text-xs dark:border-[#272732]">
              <dt className="text-[#71717A] dark:text-[#8A8A98]">Canvas size</dt>
              <dd className="font-mono-tabular font-medium text-[#18181B] dark:text-[#F4F4F5]">
                {effectiveDimensions.width} × {effectiveDimensions.height} px ({effectiveDimensions.aspectRatio})
              </dd>
            </dl>

            <button
              type="submit"
              className="mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#6D28D9] px-4 text-sm font-medium text-white transition-studio hover:bg-[#5B21B6] dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
            >
              Create Project
              <ArrowRight className="h-4 w-4" />
            </button>

            {createdProjectId && (
              <div className="mt-3 flex items-center justify-between border-t border-[#E4E4E8] pt-3 text-xs dark:border-[#272732]">
                <span className="text-[#52525B] dark:text-[#B4B4C0]">Saved to My Projects.</span>
                <button
                  type="button"
                  onClick={() => navigate('projects')}
                  className="font-medium text-[#6D28D9] hover:underline dark:text-[#A78BFA]"
                >
                  Open My Projects
                </button>
              </div>
            )}
          </form>
        </aside>
      </div>
      )}
    </div>
  );
}
