import {
  ArrowRight,
  FolderOpen,
  Heart,
  ImagePlus,
  Images,
  Layers,
  LayoutTemplate,
  Palette,
  Plus,
  Sparkles,
  Stamp,
  SwatchBook,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useI18n } from '../../lib/i18n/translations';
import { formatDateTimeInTimezone } from '../../lib/saas/plans';
import { TemplateDiscoverySection } from '../templates/TemplateDiscoverySection';
import { ProjectThumbnail } from '../ui/TemplateArtboard';
import type { LibraryFilterTab } from '../../types/workspace';

export function HomeScreen() {
  const {
    navigate,
    openCreateWithMode,
    openLibraryWithTab,
    projects,
    openProjectInEditor,
    libraryAssets,
    settings,
  } = useWorkspace();
  const { t } = useI18n();

  const recentProjects = [...projects]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 4);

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

  const scrollToTemplates = () => {
    const el = document.getElementById('featured-templates');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      navigate('templates');
    }
  };

  return (
    <div className="space-y-12">
      {/* A. Hero Section — Clear PIXORA STUDIO Branding & Focal Anchor */}
      <section
        aria-labelledby="hero-heading"
        className="flex flex-col justify-between gap-6 border-b border-[#E4E4E8] pb-8 lg:flex-row lg:items-end dark:border-[#272732]"
      >
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-[#6D28D9] dark:text-[#A78BFA]">
            {t.hero.eyebrow}
          </p>
          <h1
            id="hero-heading"
            className="mt-2 font-display text-3xl font-semibold tracking-tight text-balance text-[#18181B] sm:text-4xl dark:text-[#F4F4F5]"
          >
            {t.hero.headline}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#52525B] sm:text-base dark:text-[#B4B4C0]">
            {t.hero.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => navigate('create')}
            className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#6D28D9] px-5 text-sm font-medium text-white transition-studio hover:bg-[#5B21B6] whitespace-nowrap shrink-0 dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
          >
            <Plus className="h-4 w-4" />
            {t.hero.primaryCta}
          </button>
          <button
            type="button"
            onClick={scrollToTemplates}
            className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#E4E4E8] bg-white px-4 text-sm font-medium text-[#18181B] transition-studio hover:bg-[#F4F4F6] whitespace-nowrap shrink-0 dark:border-[#272732] dark:bg-[#15151B] dark:text-[#F4F4F5] dark:hover:bg-[#1C1C24]"
          >
            <LayoutTemplate className="h-4 w-4" />
            {t.hero.secondaryCta}
          </button>
        </div>
      </section>

      {/* B & C. Featured Templates & Template Discovery — Immediately Visible on Home Page */}
      <TemplateDiscoverySection id="featured-templates" compactHomeMode />

      {/* Recent Projects */}
      <section aria-labelledby="recent-projects-heading">
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2
            id="recent-projects-heading"
            className="font-display text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]"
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
                onClick={() => openCreateWithMode('ai')}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E4E4E8] bg-white px-4 text-xs font-medium text-[#18181B] transition-studio hover:bg-[#F4F4F6] whitespace-nowrap shrink-0 dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5] dark:hover:bg-[#24242F]"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#6D28D9] dark:text-[#A78BFA]" />
                {t.hero.aiQuickLink}
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {recentProjects.map((project) => (
              <button
                key={project.id}
                type="button"
                onClick={() => openProjectInEditor(project.id)}
                className="group overflow-hidden rounded-xl border border-[#E4E4E8] bg-white text-left transition-studio hover:border-[#6D28D9]/45 dark:border-[#272732] dark:bg-[#15151B] dark:hover:border-[#8B5CF6]/50"
              >
                <div className="h-40 w-full border-b border-[#E4E4E8] bg-[#F4F4F6] dark:border-[#272732] dark:bg-[#1C1C24]">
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

      {/* Quick Actions */}
      <section aria-labelledby="quick-actions-heading">
        <div className="mb-4 flex items-center justify-between">
          <h2
            id="quick-actions-heading"
            className="font-display text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]"
          >
            {t.home.quickActions}
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            onClick={() => openCreateWithMode('ai')}
            className="group flex items-center justify-between rounded-xl border border-[#E4E4E8] bg-white p-4 text-left transition-studio hover:border-[#6D28D9]/45 dark:border-[#272732] dark:bg-[#15151B] dark:hover:border-[#8B5CF6]/50"
          >
            <div>
              <p className="text-sm font-medium text-[#18181B] dark:text-[#F4F4F5]">
                AI Design Generator
              </p>
              <p className="mt-0.5 text-xs text-[#71717A] dark:text-[#8A8A98]">
                Prompt to editable canvas
              </p>
            </div>
            <Sparkles className="h-4 w-4 shrink-0 text-[#6D28D9] dark:text-[#A78BFA]" />
          </button>

          <button
            type="button"
            onClick={() => openCreateWithMode('blank')}
            className="group flex items-center justify-between rounded-xl border border-[#E4E4E8] bg-white p-4 text-left transition-studio hover:border-[#6D28D9]/45 dark:border-[#272732] dark:bg-[#15151B] dark:hover:border-[#8B5CF6]/50"
          >
            <div>
              <p className="text-sm font-medium text-[#18181B] dark:text-[#F4F4F5]">
                Custom Canvas Size
              </p>
              <p className="mt-0.5 text-xs text-[#71717A] dark:text-[#8A8A98]">
                Social, print, slides & custom px
              </p>
            </div>
            <Plus className="h-4 w-4 shrink-0 text-[#71717A] transition-studio group-hover:text-[#6D28D9] dark:text-[#8A8A98] dark:group-hover:text-[#A78BFA]" />
          </button>

          <button
            type="button"
            onClick={() => openLibraryWithTab('uploaded')}
            className="group flex items-center justify-between rounded-xl border border-[#E4E4E8] bg-white p-4 text-left transition-studio hover:border-[#6D28D9]/45 dark:border-[#272732] dark:bg-[#15151B] dark:hover:border-[#8B5CF6]/50"
          >
            <div>
              <p className="text-sm font-medium text-[#18181B] dark:text-[#F4F4F5]">
                Upload Asset
              </p>
              <p className="mt-0.5 text-xs text-[#71717A] dark:text-[#8A8A98]">
                Images, logos & backdrops
              </p>
            </div>
            <ImagePlus className="h-4 w-4 shrink-0 text-[#71717A] transition-studio group-hover:text-[#6D28D9] dark:text-[#8A8A98] dark:group-hover:text-[#A78BFA]" />
          </button>

          <button
            type="button"
            onClick={() => navigate('brand')}
            className="group flex items-center justify-between rounded-xl border border-[#E4E4E8] bg-white p-4 text-left transition-studio hover:border-[#6D28D9]/45 dark:border-[#272732] dark:bg-[#15151B] dark:hover:border-[#8B5CF6]/50"
          >
            <div>
              <p className="text-sm font-medium text-[#18181B] dark:text-[#F4F4F5]">
                Set Up Brand Kit
              </p>
              <p className="mt-0.5 text-xs text-[#71717A] dark:text-[#8A8A98]">
                Logo, colors & fonts
              </p>
            </div>
            <Palette className="h-4 w-4 shrink-0 text-[#71717A] transition-studio group-hover:text-[#6D28D9] dark:text-[#8A8A98] dark:group-hover:text-[#A78BFA]" />
          </button>
        </div>
      </section>

      {/* Creative Library Shortcuts */}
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
    </div>
  );
}
