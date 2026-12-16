import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Eraser,
  FileText,
  FolderOpen,
  Heart,
  Images,
  Layers,
  LayoutTemplate,
  Lock,
  Palette,
  Plus,
  Sparkles,
  Stamp,
  SwatchBook,
  Users,
  Wand2,
} from 'lucide-react';
import { useState } from 'react';
import ogShowcaseImg from '../../assets/images/pixora_og_showcase_1797417429148.jpg';
import mobileStudioImg from '../../assets/images/pixora_mobile_studio_1797417427827.jpg';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  POPULAR_HOME_CATEGORIES,
  STARTER_TEMPLATES,
} from '../../data/starterTemplates';
import { useI18n } from '../../lib/i18n/translations';
import { getPathForSection } from '../../lib/routes';
import { formatDateTimeInTimezone } from '../../lib/saas/plans';
import { TemplateDiscoverySection } from '../templates/TemplateDiscoverySection';
import { ProjectThumbnail, TemplateArtboard } from '../ui/TemplateArtboard';
import { HELP_FAQ_ITEMS } from './PublicPages';
import type { LibraryFilterTab, StarterTemplate } from '../../types/workspace';

export function HomeScreen() {
  const {
    navigate,
    openCreateWithMode,
    openCreateWithAIMode,
    openTemplatesWithCategory,
    openLibraryWithTab,
    projects,
    createProject,
    openProjectInEditor,
    recordTemplateUsage,
    libraryAssets,
    settings,
  } = useWorkspace();
  const { t, isHindi } = useI18n();
  const [openFaqId, setOpenFaqId] = useState<string | null>(HELP_FAQ_ITEMS[0]?.id ?? null);

  const recentProjects = [...projects]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 6);

  const featuredShowcase = STARTER_TEMPLATES.filter((tpl) =>
    [
      'tpl-clothing-festive-sale',
      'tpl-food-chai-samosa',
      'tpl-product-botanical-serum',
    ].includes(tpl.id)
  );

  const landingFaqs = HELP_FAQ_ITEMS.filter((item) =>
    ['start-template', 'export-formats', 'hindi-support', 'free-vs-pro', 'controlled-beta'].includes(
      item.id
    )
  );

  const libraryShortcuts: Array<{
    id: LibraryFilterTab;
    label: string;
    count: number;
    icon: typeof Images;
  }> = [
    {
      id: 'uploaded',
      label: 'Uploaded Images',
      count: libraryAssets.filter((a) => a.category === 'uploaded').length,
      icon: Images,
    },
    {
      id: 'logos',
      label: 'Logos',
      count: libraryAssets.filter((a) => a.category === 'logos').length,
      icon: Stamp,
    },
    {
      id: 'backgrounds',
      label: 'Backgrounds',
      count: libraryAssets.filter((a) => a.category === 'backgrounds').length,
      icon: SwatchBook,
    },
    {
      id: 'saved',
      label: 'Saved Assets',
      count: libraryAssets.filter((a) => a.category === 'saved').length,
      icon: Layers,
    },
    {
      id: 'favorites',
      label: 'Favorites',
      count: libraryAssets.filter((a) => a.favorite).length,
      icon: Heart,
    },
  ];

  const handleUseFeaturedTemplate = (template: StarterTemplate) => {
    const created = createProject({
      title: template.title,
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
      openProjectInEditor(created.id);
    }
  };

  return (
    <div className="space-y-12">
      {/* 1. Hero Section — Clear PIXORA STUDIO Positioning + Start Creating CTA + Key Navigation */}
      <section
        aria-labelledby="hero-heading"
        className="grid grid-cols-1 gap-8 border-b border-[#E4E4E8] pb-10 lg:grid-cols-12 lg:items-center dark:border-[#272732]"
      >
        <div className="lg:col-span-7">
          <p className="text-xs font-medium text-[#6D28D9] dark:text-[#A78BFA]">
            PIXORA STUDIO — Official Public Launch · Open Public Access
          </p>
          <h1
            id="hero-heading"
            className="mt-2.5 font-display text-3xl font-semibold tracking-tight text-balance text-[#18181B] sm:text-4xl lg:text-[42px] lg:leading-[1.12] dark:text-[#F4F4F5]"
          >
            {t.hero.headline}
          </h1>
          <p className="mt-3.5 max-w-xl text-sm leading-relaxed text-[#52525B] sm:text-base dark:text-[#B4B4C0]">
            {t.hero.subtitle}
          </p>
          <p className="mt-2 max-w-xl text-xs leading-relaxed text-[#71717A] dark:text-[#8A8A98]">
            Browse all {STARTER_TEMPLATES.length} editable templates, customize designs in the browser editor, remove photo backgrounds locally, and export PNG or JPG files with no login required.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => openCreateWithMode('blank')}
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#6D28D9] px-5 text-sm font-medium text-white transition-studio hover:bg-[#5B21B6] whitespace-nowrap shrink-0 dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
            >
              <Plus className="h-4 w-4" />
              {t.hero.primaryCta}
            </button>
            <button
              type="button"
              onClick={() => openCreateWithAIMode('layout')}
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#6D28D9]/35 bg-[#F5F3FF] px-4 text-sm font-medium text-[#5B21B6] transition-studio hover:bg-[#EDE9FE] whitespace-nowrap shrink-0 dark:border-[#8B5CF6]/40 dark:bg-[#7C3AED]/15 dark:text-[#DDD6FE] dark:hover:bg-[#7C3AED]/25"
            >
              <Sparkles className="h-4 w-4" />
              {t.hero.aiQuickLink}
            </button>
            <a
              href={getPathForSection('templates')}
              onClick={(e) => {
                e.preventDefault();
                navigate('templates');
              }}
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#E4E4E8] bg-white px-4 text-sm font-medium text-[#18181B] transition-studio hover:bg-[#F4F4F6] whitespace-nowrap shrink-0 dark:border-[#272732] dark:bg-[#15151B] dark:text-[#F4F4F5] dark:hover:bg-[#1C1C24]"
            >
              <LayoutTemplate className="h-4 w-4" />
              {t.hero.secondaryCta}
            </a>
            <button
              type="button"
              onClick={() => navigate('projects')}
              className="inline-flex h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-[#52525B] transition-studio hover:bg-[#F4F4F6] hover:text-[#18181B] whitespace-nowrap shrink-0 dark:text-[#B4B4C0] dark:hover:bg-[#1C1C24] dark:hover:text-[#F4F4F5]"
            >
              <FolderOpen className="h-4 w-4" />
              {t.nav.projects}
              {projects.length > 0 ? ` (${projects.length})` : ''}
            </button>
          </div>
        </div>

        {/* Hero Visual Preview Strip — Real Clickable Starter Templates */}
        <div className="min-w-0 lg:col-span-5">
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {featuredShowcase.map((template) => (
              <button
                key={template.id}
                type="button"
                onClick={() => handleUseFeaturedTemplate(template)}
                aria-label={`Open ${template.title} in editor`}
                className="group flex min-w-0 flex-col overflow-hidden rounded-xl border border-[#E4E4E8] bg-white text-left transition-studio hover:border-[#6D28D9]/50 dark:border-[#272732] dark:bg-[#15151B] dark:hover:border-[#8B5CF6]/55"
              >
                <div className="aspect-[4/5] w-full overflow-hidden bg-[#F4F4F6] dark:bg-[#1C1C24]">
                  <TemplateArtboard
                    template={template}
                    compact
                    fillContainer
                    className="h-full w-full transition-transform duration-200 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="min-w-0 p-2">
                  <p className="truncate font-display text-[11px] font-semibold text-[#18181B] group-hover:text-[#6D28D9] dark:text-[#F4F4F5] dark:group-hover:text-[#C4B5FD]">
                    {template.title}
                  </p>
                  <p className="mt-0.5 truncate text-[10px] text-[#71717A] dark:text-[#8A8A98]">
                    {template.formatLabel}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 2. Popular Design Categories */}
      <section aria-labelledby="popular-categories-heading">
        <div className="mb-4 flex items-end justify-between gap-4">
          <div>
            <h2
              id="popular-categories-heading"
              className="font-display text-lg font-semibold tracking-tight text-[#18181B] sm:text-xl dark:text-[#F4F4F5]"
            >
              Popular Design Categories
            </h2>
            <p className="mt-0.5 text-xs text-[#52525B] sm:text-sm dark:text-[#B4B4C0]">
              Jump directly into ready-to-edit layouts sized for social media, print, and campaigns.
            </p>
          </div>
          <a
            href={getPathForSection('templates')}
            onClick={(e) => {
              e.preventDefault();
              openTemplatesWithCategory('all');
            }}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#6D28D9] transition-studio hover:text-[#5B21B6] whitespace-nowrap shrink-0 dark:text-[#A78BFA] dark:hover:text-[#C4B5FD]"
          >
            All {STARTER_TEMPLATES.length} templates
            <ArrowRight className="h-3.5 w-3.5" />
          </a>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:gap-3.5">
          {POPULAR_HOME_CATEGORIES.map((category) => {
            const count = STARTER_TEMPLATES.filter((tpl) =>
              tpl.categories.includes(category.id as Exclude<typeof category.id, 'all'>)
            ).length;
            return (
              <button
                key={category.id}
                type="button"
                onClick={() => openTemplatesWithCategory(category.id)}
                className="group flex min-w-0 flex-col justify-between rounded-lg border border-[#E4E4E8] bg-white p-2.5 text-left transition-studio hover:border-[#6D28D9]/45 sm:rounded-xl sm:p-4 dark:border-[#272732] dark:bg-[#15151B] dark:hover:border-[#8B5CF6]/50"
              >
                <div className="min-w-0">
                  <p className="truncate font-display text-xs font-semibold text-[#18181B] group-hover:text-[#6D28D9] sm:text-sm dark:text-[#F4F4F5] dark:group-hover:text-[#C4B5FD]">
                    {isHindi ? category.labelHi : category.label}
                  </p>
                  <p className="mt-1 hidden text-xs leading-relaxed text-[#71717A] sm:line-clamp-2 dark:text-[#8A8A98]">
                    {category.description}
                  </p>
                </div>
                <div className="mt-2 flex items-center justify-between gap-1 border-t border-[#E4E4E8] pt-1.5 text-[10px] text-[#71717A] sm:mt-3 sm:pt-2 sm:text-xs dark:border-[#272732] dark:text-[#8A8A98]">
                  <span className="truncate font-mono-tabular">{count} templates</span>
                  <ArrowRight className="h-3 w-3 shrink-0 transition-studio group-hover:translate-x-0.5 group-hover:text-[#6D28D9] dark:group-hover:text-[#A78BFA]" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Visible Templates Gallery (3-column Grid on Desktop, Tablet & Mobile) */}
      <TemplateDiscoverySection id="featured-templates" compactHomeMode />

      {/* 4. AI Design Generator Section (Mode A: AI Layout & Mode B: AI Image) */}
      <section
        aria-labelledby="home-ai-heading"
        className="rounded-xl border border-[#E4E4E8] bg-white p-5 sm:p-7 dark:border-[#272732] dark:bg-[#15151B]"
      >
        <div className="flex flex-col justify-between gap-4 border-b border-[#E4E4E8] pb-5 md:flex-row md:items-end dark:border-[#272732]">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6D28D9] dark:text-[#A78BFA]">
              <Sparkles className="h-3.5 w-3.5" />
              AI Design Studio &amp; Smart Tools
            </p>
            <h2
              id="home-ai-heading"
              className="mt-1.5 font-display text-xl font-semibold tracking-tight text-[#18181B] sm:text-2xl dark:text-[#F4F4F5]"
            >
              Generate Editable Layouts, Marketing Copy &amp; Quality Audits
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
              Turn prompts into editable canvas layers, write Hindi and English copy, remove photo backgrounds locally, and upload your own shop photos into ready-to-edit frames.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openCreateWithAIMode('layout')}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#6D28D9] px-4 text-xs font-medium text-white transition-studio hover:bg-[#5B21B6] whitespace-nowrap shrink-0 dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
          >
            Open AI Layout Generator
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="flex flex-col justify-between rounded-xl border border-[#E4E4E8] bg-[#FAFAFB] p-4 sm:p-5 dark:border-[#272732] dark:bg-[#1C1C24]">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD]">
                <Wand2 className="h-4 w-4" />
                Mode A · Editable AI Design Layout
              </div>
              <h3 className="mt-2 font-display text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                Prompt to Editable Canvas Layers
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
                Describe a poster, Instagram post, YouTube thumbnail, or Hindi festival greeting. Gemini builds real editable text boxes, shapes, colors, and CTA buttons that open straight inside the Design Editor.
              </p>
            </div>
            <div className="mt-4">
              <button
                type="button"
                onClick={() => openCreateWithAIMode('layout')}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#18181B] px-3.5 text-xs font-medium text-white transition-studio hover:bg-[#27272A] dark:bg-[#F4F4F5] dark:text-[#18181B] dark:hover:bg-white"
              >
                Generate AI Layout
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-[#E4E4E8] bg-[#FAFAFB] p-4 sm:p-5 dark:border-[#272732] dark:bg-[#1C1C24]">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD]">
                <Eraser className="h-4 w-4" />
                Creator Toolkit · Zero Extra Cost
              </div>
              <h3 className="mt-2 font-display text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                Background Remover, AI Writer &amp; Design Checker
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
                Upload real shop photos with local transparent cutouts, generate Hindi/English captions, or audit any design for contrast and spacing. (Paid AI image &amp; video generation remain paused for a future release.)
              </p>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => navigate('bg-remover')}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E4E4E8] bg-white px-3.5 text-xs font-medium text-[#18181B] transition-studio hover:bg-[#F4F4F6] dark:border-[#363645] dark:bg-[#15151B] dark:text-[#F4F4F5] dark:hover:bg-[#24242F]"
              >
                Remove Background
              </button>
              <button
                type="button"
                onClick={() => navigate('writer')}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E4E4E8] bg-white px-3.5 text-xs font-medium text-[#18181B] transition-studio hover:bg-[#F4F4F6] dark:border-[#363645] dark:bg-[#15151B] dark:text-[#F4F4F5] dark:hover:bg-[#24242F]"
              >
                AI Content Writer
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Recently Created Projects (Real User Projects Only — Honest Empty State) */}
      <section aria-labelledby="recent-projects-heading">
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2
            id="recent-projects-heading"
            className="font-display text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]"
          >
            {t.home.recentProjects}
          </h2>
          {projects.length > 0 && (
            <button
              type="button"
              onClick={() => navigate('projects')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#6D28D9] transition-studio hover:text-[#5B21B6] whitespace-nowrap shrink-0 dark:text-[#A78BFA] dark:hover:text-[#C4B5FD]"
            >
              {t.home.viewAll} ({projects.length})
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {recentProjects.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#D4D4DC] bg-white px-6 py-10 text-center dark:border-[#363645] dark:bg-[#15151B]">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F4F4F6] text-[#71717A] dark:bg-[#1C1C24] dark:text-[#8A8A98]">
              <FolderOpen className="h-5 w-5" />
            </div>
            <h3 className="mt-3 font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              {t.home.noProjectsTitle}
            </h3>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#71717A] dark:text-[#8A8A98]">
              {t.home.noProjectsDesc}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => openCreateWithMode('blank')}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#6D28D9] px-4 text-xs font-medium text-white transition-studio hover:bg-[#5B21B6] whitespace-nowrap shrink-0 dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
              >
                <Plus className="h-3.5 w-3.5" />
                {t.home.startFirstDesign}
              </button>
              <button
                type="button"
                onClick={() => openCreateWithAIMode('layout')}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E4E4E8] bg-white px-4 text-xs font-medium text-[#18181B] transition-studio hover:bg-[#F4F4F6] whitespace-nowrap shrink-0 dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5] dark:hover:bg-[#24242F]"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#6D28D9] dark:text-[#A78BFA]" />
                {t.hero.aiQuickLink}
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {recentProjects.map((project) => (
              <button
                key={project.id}
                type="button"
                onClick={() => openProjectInEditor(project.id)}
                className="group overflow-hidden rounded-xl border border-[#E4E4E8] bg-white text-left transition-studio hover:border-[#6D28D9]/45 dark:border-[#272732] dark:bg-[#15151B] dark:hover:border-[#8B5CF6]/50"
              >
                <div className="h-44 w-full border-b border-[#E4E4E8] bg-[#F4F4F6] dark:border-[#272732] dark:bg-[#1C1C24]">
                  <ProjectThumbnail project={project} compact />
                </div>
                <div className="p-3.5">
                  <p className="truncate text-sm font-medium text-[#18181B] group-hover:text-[#6D28D9] dark:text-[#F4F4F5] dark:group-hover:text-[#C4B5FD]">
                    {project.title}
                  </p>
                  <p className="mt-1 truncate text-xs text-[#71717A] tabular-nums dark:text-[#8A8A98]">
                    {project.formatLabel} ·{' '}
                    {formatDateTimeInTimezone(
                      project.updatedAt,
                      settings.timezone || 'UTC',
                      settings.language
                    )}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* 6. Workspace Shortcuts & Brand Kit */}
      <section aria-labelledby="quick-actions-heading">
        <div className="mb-4 flex items-center justify-between">
          <h2
            id="quick-actions-heading"
            className="font-display text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]"
          >
            {t.home.quickActions}
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <button
            type="button"
            onClick={() => openCreateWithMode('blank')}
            className="group flex items-center justify-between gap-2 rounded-xl border border-[#E4E4E8] bg-white p-3.5 text-left transition-studio hover:border-[#6D28D9]/45 sm:p-4 dark:border-[#272732] dark:bg-[#15151B] dark:hover:border-[#8B5CF6]/50"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-[#18181B] dark:text-[#F4F4F5]">
                Custom Canvas Size
              </p>
              <p className="mt-0.5 truncate text-xs text-[#71717A] dark:text-[#8A8A98]">
                Social, print &amp; custom px
              </p>
            </div>
            <Plus className="h-4 w-4 shrink-0 text-[#71717A] transition-studio group-hover:text-[#6D28D9] dark:text-[#8A8A98] dark:group-hover:text-[#A78BFA]" />
          </button>

          <button
            type="button"
            onClick={() => openTemplatesWithCategory('all')}
            className="group flex items-center justify-between gap-2 rounded-xl border border-[#E4E4E8] bg-white p-3.5 text-left transition-studio hover:border-[#6D28D9]/45 sm:p-4 dark:border-[#272732] dark:bg-[#15151B] dark:hover:border-[#8B5CF6]/50"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-[#18181B] dark:text-[#F4F4F5]">
                Template Gallery
              </p>
              <p className="mt-0.5 truncate text-xs text-[#71717A] dark:text-[#8A8A98]">
                {STARTER_TEMPLATES.length} editable starters
              </p>
            </div>
            <LayoutTemplate className="h-4 w-4 shrink-0 text-[#71717A] transition-studio group-hover:text-[#6D28D9] dark:text-[#8A8A98] dark:group-hover:text-[#A78BFA]" />
          </button>

          <button
            type="button"
            onClick={() => navigate('writer')}
            className="group flex items-center justify-between gap-2 rounded-xl border border-[#E4E4E8] bg-white p-3.5 text-left transition-studio hover:border-[#6D28D9]/45 sm:p-4 dark:border-[#272732] dark:bg-[#15151B] dark:hover:border-[#8B5CF6]/50"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-[#18181B] dark:text-[#F4F4F5]">
                AI Content Writer
              </p>
              <p className="mt-0.5 truncate text-xs text-[#71717A] dark:text-[#8A8A98]">
                Hindi &amp; English captions
              </p>
            </div>
            <FileText className="h-4 w-4 shrink-0 text-[#71717A] transition-studio group-hover:text-[#6D28D9] dark:text-[#8A8A98] dark:group-hover:text-[#A78BFA]" />
          </button>

          <button
            type="button"
            onClick={() => navigate('bg-remover')}
            className="group flex items-center justify-between gap-2 rounded-xl border border-[#E4E4E8] bg-white p-3.5 text-left transition-studio hover:border-[#6D28D9]/45 sm:p-4 dark:border-[#272732] dark:bg-[#15151B] dark:hover:border-[#8B5CF6]/50"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-[#18181B] dark:text-[#F4F4F5]">
                Background Remover
              </p>
              <p className="mt-0.5 truncate text-xs text-[#71717A] dark:text-[#8A8A98]">
                Local transparent PNG cutout
              </p>
            </div>
            <Eraser className="h-4 w-4 shrink-0 text-[#71717A] transition-studio group-hover:text-[#6D28D9] dark:text-[#8A8A98] dark:group-hover:text-[#A78BFA]" />
          </button>

          <button
            type="button"
            onClick={() => navigate('design-checker')}
            className="group flex items-center justify-between gap-2 rounded-xl border border-[#E4E4E8] bg-white p-3.5 text-left transition-studio hover:border-[#6D28D9]/45 sm:p-4 dark:border-[#272732] dark:bg-[#15151B] dark:hover:border-[#8B5CF6]/50"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-[#18181B] dark:text-[#F4F4F5]">
                AI Design Checker
              </p>
              <p className="mt-0.5 truncate text-xs text-[#71717A] dark:text-[#8A8A98]">
                Readability &amp; contrast audit
              </p>
            </div>
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#71717A] transition-studio group-hover:text-[#6D28D9] dark:text-[#8A8A98] dark:group-hover:text-[#A78BFA]" />
          </button>

          <button
            type="button"
            onClick={() => navigate('brand')}
            className="group flex items-center justify-between gap-2 rounded-xl border border-[#E4E4E8] bg-white p-3.5 text-left transition-studio hover:border-[#6D28D9]/45 sm:p-4 dark:border-[#272732] dark:bg-[#15151B] dark:hover:border-[#8B5CF6]/50"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-[#18181B] dark:text-[#F4F4F5]">
                Brand Workspace
              </p>
              <p className="mt-0.5 truncate text-xs text-[#71717A] dark:text-[#8A8A98]">
                Multi-brand logos &amp; palettes
              </p>
            </div>
            <Palette className="h-4 w-4 shrink-0 text-[#71717A] transition-studio group-hover:text-[#6D28D9] dark:text-[#8A8A98] dark:group-hover:text-[#A78BFA]" />
          </button>

          <button
            type="button"
            onClick={() => navigate('planner')}
            className="group flex items-center justify-between gap-2 rounded-xl border border-[#E4E4E8] bg-white p-3.5 text-left transition-studio hover:border-[#6D28D9]/45 sm:p-4 dark:border-[#272732] dark:bg-[#15151B] dark:hover:border-[#8B5CF6]/50"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-[#18181B] dark:text-[#F4F4F5]">
                Social Planner
              </p>
              <p className="mt-0.5 truncate text-xs text-[#71717A] dark:text-[#8A8A98]">
                Content calendar &amp; status
              </p>
            </div>
            <CalendarDays className="h-4 w-4 shrink-0 text-[#71717A] transition-studio group-hover:text-[#6D28D9] dark:text-[#8A8A98] dark:group-hover:text-[#A78BFA]" />
          </button>

          <button
            type="button"
            onClick={() => navigate('teams')}
            className="group flex items-center justify-between gap-2 rounded-xl border border-[#E4E4E8] bg-white p-3.5 text-left transition-studio hover:border-[#6D28D9]/45 sm:p-4 dark:border-[#272732] dark:bg-[#15151B] dark:hover:border-[#8B5CF6]/50"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-[#18181B] dark:text-[#F4F4F5]">
                Team Collaboration
              </p>
              <p className="mt-0.5 truncate text-xs text-[#71717A] dark:text-[#8A8A98]">
                Role-based shared spaces
              </p>
            </div>
            <Users className="h-4 w-4 shrink-0 text-[#71717A] transition-studio group-hover:text-[#6D28D9] dark:text-[#8A8A98] dark:group-hover:text-[#A78BFA]" />
          </button>
        </div>
      </section>

      {/* 7. Creative Library Shortcuts */}
      <section aria-labelledby="library-shortcuts-heading">
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2
            id="library-shortcuts-heading"
            className="font-display text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]"
          >
            {t.home.creativeLibrary}
          </h2>
          <button
            type="button"
            onClick={() => openLibraryWithTab('all')}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#52525B] transition-studio hover:text-[#18181B] whitespace-nowrap shrink-0 dark:text-[#B4B4C0] dark:hover:text-[#F4F4F5]"
          >
            {t.home.openLibrary}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {libraryShortcuts.map((shortcut) => {
            const Icon = shortcut.icon;
            return (
              <button
                key={shortcut.id}
                type="button"
                onClick={() => openLibraryWithTab(shortcut.id)}
                className="group flex flex-col justify-between rounded-xl border border-[#E4E4E8] bg-white p-4 text-left transition-studio hover:border-[#6D28D9]/45 dark:border-[#272732] dark:bg-[#15151B] dark:hover:border-[#8B5CF6]/50"
              >
                <Icon className="h-4 w-4 text-[#71717A] transition-studio group-hover:text-[#6D28D9] dark:text-[#8A8A98] dark:group-hover:text-[#A78BFA]" />
                <div className="mt-3">
                  <p className="text-sm font-medium text-[#18181B] dark:text-[#F4F4F5]">
                    {shortcut.label}
                  </p>
                  <p className="mt-0.5 tabular-nums text-xs text-[#71717A] dark:text-[#8A8A98]">
                    {shortcut.count === 1 ? '1 item' : `${shortcut.count} items`}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 8. Product Previews & Core Studio Benefits */}
      <section aria-labelledby="product-showcase-heading" className="space-y-6 border-t border-[#E4E4E8] pt-10 dark:border-[#272732]">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-[#6D28D9] dark:text-[#A78BFA]">
              Workspace Preview &amp; Key Benefits
            </p>
            <h2
              id="product-showcase-heading"
              className="mt-1 font-display text-xl font-semibold tracking-tight text-[#18181B] sm:text-2xl dark:text-[#F4F4F5]"
            >
              Built for Creators, Local Shops, Educators &amp; Small Teams
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
              Design promotional posters, social graphics, and thumbnails in your browser with real typography, local photo cutouts, and brand consistency.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <a
              href={getPathForSection('features')}
              onClick={(e) => {
                e.preventDefault();
                navigate('features');
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E4E4E8] bg-white px-3.5 text-xs font-medium text-[#18181B] hover:bg-[#F4F4F6] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#F4F4F5] dark:hover:bg-[#1C1C24]"
            >
              Explore All Features
              <ArrowRight className="h-3.5 w-3.5" />
            </a>
            <a
              href={getPathForSection('plans')}
              onClick={(e) => {
                e.preventDefault();
                navigate('plans');
              }}
              className="inline-flex h-9 items-center gap-1.5 text-xs font-medium text-[#6D28D9] hover:text-[#5B21B6] dark:text-[#A78BFA]"
            >
              View Free &amp; Pro Plans
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <figure className="overflow-hidden rounded-xl border border-[#E4E4E8] bg-white dark:border-[#272732] dark:bg-[#15151B]">
            <div className="aspect-video w-full overflow-hidden bg-[#F4F4F6] dark:bg-[#1C1C24]">
              <img
                src={ogShowcaseImg}
                alt="PIXORA STUDIO browser design editor showing an editable festive boutique poster, brand color swatches, and typography tools"
                loading="lazy"
                className="h-full w-full object-cover"
              />
            </div>
            <figcaption className="border-t border-[#E4E4E8] p-4 dark:border-[#272732]">
              <p className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                Layered Browser Canvas Editor
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
                Edit headlines, colors, fonts, shapes, and shop product photos side by side with layer ordering, undo/redo history, and 1x or 2x PNG/JPG export.
              </p>
            </figcaption>
          </figure>

          <figure className="overflow-hidden rounded-xl border border-[#E4E4E8] bg-white dark:border-[#272732] dark:bg-[#15151B]">
            <div className="aspect-video w-full overflow-hidden bg-[#F4F4F6] dark:bg-[#1C1C24]">
              <img
                src={mobileStudioImg}
                alt="PIXORA STUDIO responsive mobile and tablet design workspace showing social media post templates and local shop photo cutouts"
                loading="lazy"
                className="h-full w-full object-cover"
              />
            </div>
            <figcaption className="border-t border-[#E4E4E8] p-4 dark:border-[#272732]">
              <p className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                Responsive Workspace &amp; Shop Photo Cutouts
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
                Upload real shop photos directly from your phone or desktop, crop and frame them privately in your browser, and remove backgrounds without paid image APIs.
              </p>
            </figcaption>
          </figure>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-[#E4E4E8] bg-white p-5 dark:border-[#272732] dark:bg-[#15151B]">
            <p className="font-mono-tabular text-xs font-semibold text-[#6D28D9] dark:text-[#A78BFA]">
              01 · Ready-to-Edit Starter Library
            </p>
            <h3 className="mt-1.5 font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              {STARTER_TEMPLATES.length} Visual Templates Across 9+ Categories
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
              Start from real multi-layer layouts for business ads, shop promotions, food menus, clothing offers, YouTube thumbnails, Instagram posts, and festival posters.
            </p>
          </div>

          <div className="rounded-xl border border-[#E4E4E8] bg-white p-5 dark:border-[#272732] dark:bg-[#15151B]">
            <p className="font-mono-tabular text-xs font-semibold text-[#6D28D9] dark:text-[#A78BFA]">
              02 · Privacy-First Local Photo Pipeline
            </p>
            <h3 className="mt-1.5 font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              Shop Photo Upload &amp; Local Background Remover
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
              Keep original product photos sharp inside IndexedDB browser storage and produce transparent PNG cutouts right on your device with before-and-after inspection.
            </p>
          </div>

          <div className="rounded-xl border border-[#E4E4E8] bg-white p-5 dark:border-[#272732] dark:bg-[#15151B]">
            <p className="font-mono-tabular text-xs font-semibold text-[#6D28D9] dark:text-[#A78BFA]">
              03 · Bilingual English &amp; Hindi AI Workflows
            </p>
            <h3 className="mt-1.5 font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              AI Layout Generator, Content Writer &amp; Design Checker
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
              Approved closed-beta testers can generate editable layout drafts, write English and Devanagari marketing copy, and audit contrast, alignment, and hierarchy.
            </p>
          </div>

          <div className="rounded-xl border border-[#E4E4E8] bg-white p-5 dark:border-[#272732] dark:bg-[#15151B]">
            <p className="font-mono-tabular text-xs font-semibold text-[#6D28D9] dark:text-[#A78BFA]">
              04 · Brand Kits, Planner &amp; Teams
            </p>
            <h3 className="mt-1.5 font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              Consistent Marketing Operations in One Place
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
              Store reusable brand logos, fonts, and color palettes in Brand Workspace, organize scheduled posts in Social Media Planner, and collaborate inside role-based Team workspaces.
            </p>
          </div>
        </div>
      </section>

      {/* 9. Closed Beta Status & Access Transparency */}
      <section
        aria-labelledby="closed-beta-heading"
        className="rounded-xl border border-[#6D28D9]/25 bg-[#F5F3FF]/60 p-5 sm:p-7 dark:border-[#8B5CF6]/30 dark:bg-[#7C3AED]/10"
      >
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#5B21B6] dark:text-[#DDD6FE]">
              <Lock className="h-3.5 w-3.5" />
              PIXORA STUDIO — Official Public Launch · Access Overview
            </div>
            <h2
              id="closed-beta-heading"
              className="font-display text-lg font-semibold text-[#18181B] sm:text-xl dark:text-[#F4F4F5]"
            >
              Open Public Studio Today · Invite-Only Cloud &amp; AI Beta
            </h2>
            <p className="text-xs leading-relaxed text-[#52525B] sm:text-sm dark:text-[#B4B4C0]">
              PIXORA STUDIO — Official Public Launch is live for public visitors. Anyone can explore the homepage, customize all {STARTER_TEMPLATES.length} starter templates locally, upload shop photos, remove photo backgrounds locally, and export PNG/JPG graphics without signing in. Protected server features not yet open for general access—AI Design Layout Generator, AI Content Writer, AI Design Checker, Cloud Sync, and Team Collaboration—remain under Closed Beta access for approved tester Google accounts.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => openCreateWithMode('blank')}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#6D28D9] px-4 text-xs font-medium text-white hover:bg-[#5B21B6] dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
            >
              Try Editor Without Login
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <a
              href={getPathForSection('contact')}
              onClick={(e) => {
                e.preventDefault();
                navigate('contact');
              }}
              className="inline-flex h-10 items-center rounded-lg border border-[#E4E4E8] bg-white px-4 text-xs font-medium text-[#18181B] hover:bg-[#F4F4F6] dark:border-[#363645] dark:bg-[#15151B] dark:text-[#F4F4F5]"
            >
              Request Beta Info
            </a>
          </div>
        </div>
      </section>

      {/* 10. Landing Page Frequently Asked Questions */}
      <section aria-labelledby="landing-faq-heading" className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2
              id="landing-faq-heading"
              className="font-display text-lg font-semibold tracking-tight text-[#18181B] sm:text-xl dark:text-[#F4F4F5]"
            >
              Frequently Asked Questions
            </h2>
            <p className="mt-0.5 text-xs text-[#52525B] sm:text-sm dark:text-[#B4B4C0]">
              Quick answers on templates, PNG/JPG export, bilingual Hindi support, Free Plan limits, and Closed Beta access.
            </p>
          </div>
          <a
            href={getPathForSection('help')}
            onClick={(e) => {
              e.preventDefault();
              navigate('help');
            }}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#6D28D9] hover:text-[#5B21B6] whitespace-nowrap shrink-0 dark:text-[#A78BFA] dark:hover:text-[#C4B5FD]"
          >
            All FAQs
            <ArrowRight className="h-3.5 w-3.5" />
          </a>
        </div>

        <div className="divide-y divide-[#E4E4E8] rounded-xl border border-[#E4E4E8] bg-white dark:divide-[#272732] dark:border-[#272732] dark:bg-[#15151B]">
          {landingFaqs.map((faq) => {
            const isOpen = openFaqId === faq.id;
            return (
              <div key={faq.id} className="p-4 sm:p-5">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                  className="flex w-full items-start justify-between gap-4 text-left"
                >
                  <h3 className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                    {faq.question}
                  </h3>
                  <ChevronDown
                    className={`mt-0.5 h-4 w-4 shrink-0 text-[#71717A] transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="mt-2.5 text-xs leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
                    {faq.answer}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
