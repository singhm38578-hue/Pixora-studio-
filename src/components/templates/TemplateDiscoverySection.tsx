import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Eye, Heart, Layers, Search, X } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { STARTER_TEMPLATES, TEMPLATE_CATEGORIES } from '../../data/starterTemplates';
import { useI18n } from '../../lib/i18n/translations';
import type { StarterTemplate, TemplateCategory } from '../../types/workspace';
import { TemplateArtboard } from '../ui/TemplateArtboard';

type SortMode = 'featured' | 'recent' | 'popular';

interface TemplateDiscoverySectionProps {
  id?: string;
  compactHomeMode?: boolean;
  initialCategory?: TemplateCategory;
  controlledCategory?: TemplateCategory;
  onCategoryChange?: (category: TemplateCategory) => void;
}

export function TemplateDiscoverySection({
  id = 'featured-templates',
  compactHomeMode = false,
  initialCategory = 'all',
  controlledCategory,
  onCategoryChange,
}: TemplateDiscoverySectionProps) {
  const {
    favoriteTemplateIds,
    toggleTemplateFavorite,
    createProject,
    openProjectInEditor,
    openTemplatesWithCategory,
    templateUsageCounts,
    recordTemplateUsage,
  } = useWorkspace();
  const { t, isHindi } = useI18n();

  const [localCategory, setLocalCategory] = useState<TemplateCategory>(initialCategory);
  const [searchQuery, setSearchQuery] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>('featured');
  const [previewTemplate, setPreviewTemplate] = useState<StarterTemplate | null>(null);
  const [customTitle, setCustomTitle] = useState('');

  const activeCategory = controlledCategory ?? localCategory;

  const setActiveCategory = (next: TemplateCategory) => {
    if (onCategoryChange) {
      onCategoryChange(next);
    } else {
      setLocalCategory(next);
    }
  };

  useEffect(() => {
    if (!previewTemplate) return;
    setCustomTitle(previewTemplate.title);
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPreviewTemplate(null);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [previewTemplate]);

  const hasUsageData = useMemo(
    () => Object.values(templateUsageCounts).some((count) => count > 0),
    [templateUsageCounts]
  );

  const filteredTemplates = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const matched = STARTER_TEMPLATES.filter((template) => {
      if (favoritesOnly && !favoriteTemplateIds.includes(template.id)) {
        return false;
      }
      if (activeCategory !== 'all' && !template.categories.includes(activeCategory)) {
        return false;
      }
      if (!query) return true;
      return (
        template.title.toLowerCase().includes(query) ||
        template.formatLabel.toLowerCase().includes(query) ||
        template.styleTag.toLowerCase().includes(query) ||
        template.summary.toLowerCase().includes(query) ||
        template.headlineSample.toLowerCase().includes(query) ||
        template.tags.some((tag) => tag.toLowerCase().includes(query))
      );
    });

    const sorted = [...matched];
    if (sortMode === 'recent') {
      sorted.sort((a, b) => new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime());
    } else if (sortMode === 'popular') {
      sorted.sort((a, b) => {
        const diff = (templateUsageCounts[b.id] ?? 0) - (templateUsageCounts[a.id] ?? 0);
        if (diff !== 0) return diff;
        return Number(Boolean(b.featured)) - Number(Boolean(a.featured));
      });
    } else {
      sorted.sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
    }
    return sorted;
  }, [searchQuery, favoritesOnly, favoriteTemplateIds, activeCategory, sortMode, templateUsageCounts]);

  const visibleTemplates =
    compactHomeMode && activeCategory === 'all' && !searchQuery.trim() && !favoritesOnly
      ? filteredTemplates.slice(0, 6)
      : filteredTemplates;

  const resetFilters = () => {
    setSearchQuery('');
    setFavoritesOnly(false);
    setActiveCategory('all');
    setSortMode('featured');
  };

  const handleUseTemplate = (template: StarterTemplate, projectTitle?: string) => {
    const created = createProject({
      title: (projectTitle ?? template.title).trim() || template.title,
      formatId: template.formatId,
      formatLabel: template.formatLabel,
      width: template.width,
      height: template.height,
      aspectRatio: template.aspectRatio,
      backdropColor: template.backgroundColor,
      templateId: template.id,
    });
    if (created) {
      recordTemplateUsage(template.id);
      setPreviewTemplate(null);
      openProjectInEditor(created.id);
    }
  };

  const getCategoryLabel = (catId: TemplateCategory) => {
    const found = TEMPLATE_CATEGORIES.find((c) => c.id === catId);
    if (!found) return catId;
    return isHindi ? found.labelHi : found.label;
  };

  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="space-y-5 scroll-mt-20">
      {/* Header Row */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h2
            id={`${id}-heading`}
            className="font-display text-xl font-semibold tracking-tight text-[#18181B] sm:text-2xl dark:text-[#F4F4F5]"
          >
            {t.templates.sectionTitle}
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-[#52525B] dark:text-[#B4B4C0]">
            {t.templates.sectionSubtitle}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <p className="font-mono-tabular text-xs text-[#71717A] whitespace-nowrap dark:text-[#8A8A98]">
            {t.templates.countLabel(visibleTemplates.length, STARTER_TEMPLATES.length)}
          </p>
          {compactHomeMode && (
            <button
              type="button"
              onClick={() => openTemplatesWithCategory(activeCategory)}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#6D28D9] transition-studio hover:text-[#5B21B6] whitespace-nowrap dark:text-[#A78BFA] dark:hover:text-[#C4B5FD]"
            >
              {t.templates.viewAllTemplates}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Search + Sort + Favorites Controls */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative flex-1 max-w-lg">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#71717A] dark:text-[#8A8A98]"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder={t.templates.searchPlaceholder}
            aria-label={t.templates.searchPlaceholder}
            className="h-10 w-full rounded-lg border border-[#E4E4E8] bg-white pr-3.5 pl-10 text-sm text-[#18181B] placeholder:text-[#71717A] focus:border-[#6D28D9] focus:outline-none dark:border-[#272732] dark:bg-[#15151B] dark:text-[#F4F4F5] dark:placeholder:text-[#8A8A98]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label="Sort templates"
            value={sortMode}
            onChange={(event) => setSortMode(event.target.value as SortMode)}
            className="h-10 rounded-lg border border-[#E4E4E8] bg-white px-3 text-xs font-medium text-[#18181B] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#F4F4F5]"
          >
            <option value="featured">{t.templates.sortFeatured}</option>
            <option value="recent">{t.templates.sortRecent}</option>
            {hasUsageData && <option value="popular">{t.templates.sortMostUsed}</option>}
          </select>

          <button
            type="button"
            onClick={() => setFavoritesOnly((prev) => !prev)}
            aria-pressed={favoritesOnly}
            className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border px-3.5 text-xs font-medium transition-studio whitespace-nowrap shrink-0 ${
              favoritesOnly
                ? 'border-[#6D28D9] bg-[#F5F3FF] text-[#5B21B6] dark:border-[#8B5CF6] dark:bg-[#7C3AED]/15 dark:text-[#C4B5FD]'
                : 'border-[#E4E4E8] bg-white text-[#52525B] hover:bg-[#F4F4F6] hover:text-[#18181B] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#B4B4C0] dark:hover:bg-[#1C1C24] dark:hover:text-[#F4F4F5]'
            }`}
          >
            <Heart className={`h-3.5 w-3.5 ${favoritesOnly ? 'fill-current' : ''}`} />
            <span>
              {t.templates.favoritesLabel} ({favoriteTemplateIds.length})
            </span>
          </button>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div
        role="tablist"
        aria-label="Template categories"
        className="flex items-center gap-1.5 overflow-x-auto pb-1"
      >
        {TEMPLATE_CATEGORIES.map((tab) => {
          const active = activeCategory === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveCategory(tab.id)}
              className={`h-9 rounded-lg px-3.5 text-xs font-medium transition-studio whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#18181B] text-white dark:bg-[#F4F4F5] dark:text-[#18181B]'
                  : 'bg-[#F4F4F6] text-[#52525B] hover:bg-[#EAEAEF] hover:text-[#18181B] dark:bg-[#1C1C24] dark:text-[#B4B4C0] dark:hover:bg-[#24242F] dark:hover:text-[#F4F4F5]'
              }`}
            >
              {isHindi ? tab.labelHi : tab.label}
            </button>
          );
        })}
      </div>

      {/* Template Grid — 3 columns across Desktop, Tablet, and Compact Mobile without overflow */}
      {visibleTemplates.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#D4D4DC] bg-white px-6 py-12 text-center dark:border-[#363645] dark:bg-[#15151B]">
          <h3 className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
            {favoritesOnly ? t.templates.emptyFavoritesTitle : t.templates.emptyTitle}
          </h3>
          <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[#71717A] dark:text-[#8A8A98]">
            {favoritesOnly ? t.templates.emptyFavoritesDescription : t.templates.emptyDescription}
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 inline-flex h-9 items-center rounded-lg border border-[#E4E4E8] bg-white px-4 text-xs font-medium text-[#18181B] transition-studio hover:bg-[#F4F4F6] whitespace-nowrap dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5] dark:hover:bg-[#24242F]"
          >
            {t.templates.resetFilters}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:gap-4 lg:gap-5">
          {visibleTemplates.map((template) => {
            const isFavorite = favoriteTemplateIds.includes(template.id);
            const usedCount = templateUsageCounts[template.id] ?? 0;
            return (
              <article
                key={template.id}
                className="group flex min-w-0 flex-col overflow-hidden rounded-lg border border-[#E4E4E8] bg-white transition-studio hover:border-[#6D28D9]/45 sm:rounded-xl dark:border-[#272732] dark:bg-[#15151B] dark:hover:border-[#8B5CF6]/50"
              >
                <div className="relative aspect-[4/5] w-full overflow-hidden border-b border-[#E4E4E8] bg-[#F4F4F6] dark:border-[#272732] dark:bg-[#1C1C24]">
                  <button
                    type="button"
                    onClick={() => setPreviewTemplate(template)}
                    aria-label={`Preview ${template.title}`}
                    className="block h-full w-full overflow-hidden transition-transform duration-200 group-hover:scale-[1.02]"
                  >
                    <TemplateArtboard
                      template={template}
                      compact
                      fillContainer
                      className="h-full w-full"
                    />
                  </button>
                </div>

                <div className="flex min-w-0 flex-1 flex-col justify-between p-2 sm:p-3.5 lg:p-4">
                  <div className="min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <p className="truncate text-[10px] text-[#71717A] sm:text-xs dark:text-[#8A8A98]">
                        {getCategoryLabel(template.category)}
                      </p>
                      <button
                        type="button"
                        onClick={() => toggleTemplateFavorite(template.id)}
                        aria-label={
                          isFavorite
                            ? `Remove ${template.title} from saved templates`
                            : `Save ${template.title} template`
                        }
                        aria-pressed={isFavorite}
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#71717A] transition-studio hover:bg-[#F4F4F6] hover:text-[#6D28D9] sm:h-7 sm:w-7 dark:text-[#8A8A98] dark:hover:bg-[#24242F] dark:hover:text-[#C4B5FD]"
                      >
                        <Heart
                          className={`h-3 w-3 sm:h-3.5 sm:w-3.5 ${
                            isFavorite
                              ? 'fill-[#6D28D9] text-[#6D28D9] dark:fill-[#A78BFA] dark:text-[#A78BFA]'
                              : ''
                          }`}
                        />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewTemplate(template)}
                      className="mt-0.5 line-clamp-1 w-full text-left font-display text-[11px] font-semibold text-[#18181B] transition-studio hover:text-[#6D28D9] sm:mt-1 sm:text-sm dark:text-[#F4F4F5] dark:hover:text-[#C4B5FD]"
                    >
                      {template.title}
                    </button>
                    <p className="mt-1 hidden font-mono-tabular text-[11px] text-[#71717A] sm:block dark:text-[#8A8A98]">
                      {template.width} × {template.height} px
                      {template.language === 'hi' ? ' · हिन्दी' : ''}
                      {usedCount > 0 ? ` · Used ${usedCount}×` : ''}
                    </p>
                  </div>

                  <div className="mt-2 flex flex-col gap-1 border-t border-[#E4E4E8] pt-2 sm:mt-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2 sm:pt-3 dark:border-[#272732]">
                    <button
                      type="button"
                      onClick={() => setPreviewTemplate(template)}
                      className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-md border border-[#E4E4E8] px-1.5 py-1 text-[10px] font-medium text-[#52525B] transition-studio hover:text-[#18181B] sm:min-h-0 sm:border-0 sm:px-0 sm:py-0 sm:text-xs dark:border-[#272732] dark:text-[#B4B4C0] dark:hover:text-[#F4F4F5]"
                    >
                      <Eye className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" />
                      <span className="truncate">{t.templates.preview}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUseTemplate(template)}
                      className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-md bg-[#6D28D9] px-1.5 py-1 text-[10px] font-medium text-white transition-studio hover:bg-[#5B21B6] sm:min-h-0 sm:px-2.5 sm:py-1.5 sm:text-xs sm:whitespace-nowrap dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
                    >
                      <span className="truncate">{t.templates.useTemplate}</span>
                      <ArrowRight className="hidden h-3 w-3 shrink-0 sm:inline" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {compactHomeMode &&
        activeCategory === 'all' &&
        !searchQuery.trim() &&
        !favoritesOnly &&
        STARTER_TEMPLATES.length > visibleTemplates.length && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={() => openTemplatesWithCategory('all')}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#E4E4E8] bg-white px-5 text-xs font-medium text-[#18181B] transition-studio hover:border-[#6D28D9]/45 hover:text-[#6D28D9] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#F4F4F5] dark:hover:border-[#8B5CF6]/50 dark:hover:text-[#C4B5FD]"
            >
              Browse all {STARTER_TEMPLATES.length} editable templates
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

      {/* Template Preview Modal */}
      {previewTemplate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="template-preview-title"
          onClick={() => setPreviewTemplate(null)}
        >
          <div
            className="grid w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-xl border border-[#E4E4E8] bg-white shadow-xl md:grid-cols-12 dark:border-[#272732] dark:bg-[#15151B]"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex h-[280px] items-center justify-center border-b border-[#E4E4E8] bg-[#F4F4F6] p-5 md:col-span-6 md:h-auto md:min-h-[420px] md:border-r md:border-b-0 md:p-6 dark:border-[#272732] dark:bg-[#1C1C24]">
              <TemplateArtboard
                template={previewTemplate}
                compact={false}
                className={
                  previewTemplate.width >= previewTemplate.height
                    ? 'w-full max-w-[340px] max-h-full rounded-sm shadow-md'
                    : 'h-full max-h-[360px] max-w-full rounded-sm shadow-md'
                }
              />
            </div>

            <div className="flex flex-col justify-between p-6 md:col-span-6">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-[#6D28D9] dark:text-[#A78BFA]">
                      {getCategoryLabel(previewTemplate.category)} · {previewTemplate.styleTag}
                    </p>
                    <h3
                      id="template-preview-title"
                      className="mt-1 font-display text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]"
                    >
                      {previewTemplate.title}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewTemplate(null)}
                    aria-label="Close template preview"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#71717A] hover:bg-[#F4F4F6] dark:text-[#8A8A98] dark:hover:bg-[#24242F]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <p className="mt-2.5 text-sm leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
                  {previewTemplate.summary}
                </p>

                <dl className="mt-4 divide-y divide-[#E4E4E8] border-y border-[#E4E4E8] text-xs dark:divide-[#272732] dark:border-[#272732]">
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-[#71717A] dark:text-[#8A8A98]">Format</dt>
                    <dd className="font-medium text-[#18181B] dark:text-[#F4F4F5]">
                      {previewTemplate.formatLabel}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-[#71717A] dark:text-[#8A8A98]">Dimensions</dt>
                    <dd className="font-mono-tabular font-medium text-[#18181B] dark:text-[#F4F4F5]">
                      {previewTemplate.width} × {previewTemplate.height} px ({previewTemplate.aspectRatio})
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-[#71717A] dark:text-[#8A8A98]">Editable Layers</dt>
                    <dd className="inline-flex items-center gap-1 font-medium text-[#18181B] dark:text-[#F4F4F5]">
                      <Layers className="h-3.5 w-3.5 text-[#6D28D9] dark:text-[#A78BFA]" />
                      Text, Shapes, Colors{previewTemplate.imageSrc ? ', Photo' : ''}
                    </dd>
                  </div>
                </dl>

                <label className="mt-4 block">
                  <span className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
                    {t.templates.projectNameLabel}
                  </span>
                  <input
                    type="text"
                    value={customTitle}
                    onChange={(event) => setCustomTitle(event.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#E4E4E8] bg-white px-3 py-2 text-sm text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
                  />
                </label>

                <p className="mt-2 text-[11px] text-[#71717A] dark:text-[#8A8A98]">
                  {t.templates.editableCopyNote}
                </p>
              </div>

              <div className="mt-5 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => toggleTemplateFavorite(previewTemplate.id)}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[#E4E4E8] px-3.5 text-xs font-medium text-[#18181B] transition-studio hover:bg-[#F4F4F6] whitespace-nowrap shrink-0 dark:border-[#272732] dark:text-[#F4F4F5] dark:hover:bg-[#1C1C24]"
                >
                  <Heart
                    className={`h-3.5 w-3.5 ${
                      favoriteTemplateIds.includes(previewTemplate.id)
                        ? 'fill-[#6D28D9] text-[#6D28D9] dark:fill-[#A78BFA] dark:text-[#A78BFA]'
                        : ''
                    }`}
                  />
                  {favoriteTemplateIds.includes(previewTemplate.id) ? 'Saved' : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={() => handleUseTemplate(previewTemplate, customTitle)}
                  className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-[#6D28D9] px-4 text-xs font-medium text-white transition-studio hover:bg-[#5B21B6] whitespace-nowrap dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
                >
                  {t.templates.openInEditor}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
