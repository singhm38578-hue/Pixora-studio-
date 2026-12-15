import { useMemo, useState } from 'react';
import {
  Copy,
  FolderOpen,
  Heart,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { formatDateTime } from '../../lib/storage';
import type { Project } from '../../types/workspace';
import { ProjectThumbnail } from '../ui/TemplateArtboard';
import { ConfirmDialog } from '../ui/ConfirmDialog';

type ProjectSortKey = 'updated-desc' | 'created-desc' | 'title-asc' | 'area-desc';

export function ProjectsScreen() {
  const {
    projects,
    navigate,
    openTemplatesWithCategory,
    openProjectInEditor,
    renameProject,
    duplicateProject,
    toggleProjectFavorite,
    deleteProject,
    settings,
  } = useWorkspace();

  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<ProjectSortKey>('updated-desc');
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = projects.filter((project) => {
      if (favoritesOnly && !project.favorite) return false;
      if (!q) return true;
      return (
        project.title.toLowerCase().includes(q) ||
        project.formatLabel.toLowerCase().includes(q) ||
        project.aspectRatio.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case 'created-desc':
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        case 'title-asc':
          return a.title.localeCompare(b.title);
        case 'area-desc':
          return b.width * b.height - a.width * a.height;
        case 'updated-desc':
        default:
          return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      }
    });
  }, [projects, searchQuery, sortBy, favoritesOnly]);

  const startRename = (project: Project) => {
    setRenamingId(project.id);
    setRenameDraft(project.title);
  };

  const commitRename = (id: string) => {
    if (renameDraft.trim()) {
      renameProject(id, renameDraft);
    }
    setRenamingId(null);
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 border-b border-[#E4E4E8] pb-6 sm:flex-row sm:items-end dark:border-[#272732]">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#18181B] sm:text-3xl dark:text-[#F4F4F5]">
            My Projects
          </h1>
          <p className="mt-1.5 text-sm text-[#52525B] dark:text-[#B4B4C0]">
            Manage designs stored locally in your browser. Rename, duplicate, favorite, or remove projects anytime.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate('create')}
          className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#6D28D9] px-4 text-xs font-medium text-white transition-studio hover:bg-[#5B21B6] whitespace-nowrap shrink-0 dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
        >
          <Plus className="h-4 w-4" />
          New Design
        </button>
      </header>

      {projects.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#D4D4DC] bg-white px-6 py-16 text-center dark:border-[#363645] dark:bg-[#15151B]">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#F4F4F6] text-[#71717A] dark:bg-[#1C1C24] dark:text-[#8A8A98]">
            <FolderOpen className="h-5 w-5" />
          </div>
          <h2 className="mt-4 font-display text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]">
            You have no saved projects yet
          </h2>
          <p className="mt-1.5 max-w-md text-sm leading-relaxed text-[#71717A] dark:text-[#8A8A98]">
            Start a new design from preset dimensions or pick a sample starter template. Your projects are stored privately on this device.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => navigate('create')}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#6D28D9] px-4 text-xs font-medium text-white transition-studio hover:bg-[#5B21B6] whitespace-nowrap shrink-0 dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
            >
              <Plus className="h-4 w-4" />
              Create Design
            </button>
            <button
              type="button"
              onClick={() => openTemplatesWithCategory('all')}
              className="inline-flex h-10 items-center rounded-lg border border-[#E4E4E8] bg-white px-4 text-xs font-medium text-[#18181B] transition-studio hover:bg-[#F4F4F6] whitespace-nowrap shrink-0 dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5] dark:hover:bg-[#24242F]"
            >
              Browse Starter Templates
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Search, Filter & Sort Controls */}
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#71717A] dark:text-[#8A8A98]"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search projects by name or format..."
                aria-label="Search projects"
                className="h-10 w-full rounded-lg border border-[#E4E4E8] bg-white pr-3.5 pl-10 text-sm text-[#18181B] placeholder:text-[#71717A] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#F4F4F5] dark:placeholder:text-[#8A8A98]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center rounded-lg bg-[#F4F4F6] p-1 dark:bg-[#1C1C24]">
                <button
                  type="button"
                  onClick={() => setFavoritesOnly(false)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-studio whitespace-nowrap ${
                    !favoritesOnly
                      ? 'bg-white text-[#18181B] shadow-xs dark:bg-[#15151B] dark:text-[#F4F4F5]'
                      : 'text-[#52525B] hover:text-[#18181B] dark:text-[#B4B4C0] dark:hover:text-[#F4F4F5]'
                  }`}
                >
                  All ({projects.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFavoritesOnly(true)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-studio whitespace-nowrap ${
                    favoritesOnly
                      ? 'bg-white text-[#18181B] shadow-xs dark:bg-[#15151B] dark:text-[#F4F4F5]'
                      : 'text-[#52525B] hover:text-[#18181B] dark:text-[#B4B4C0] dark:hover:text-[#F4F4F5]'
                  }`}
                >
                  Favorites ({projects.filter((p) => p.favorite).length})
                </button>
              </div>

              <label className="flex items-center gap-2 text-xs text-[#52525B] dark:text-[#B4B4C0]">
                <span className="sr-only">Sort projects</span>
                <select
                  value={sortBy}
                  onChange={(event) => setSortBy(event.target.value as ProjectSortKey)}
                  className="h-10 rounded-lg border border-[#E4E4E8] bg-white px-3 text-xs font-medium text-[#18181B] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#F4F4F5]"
                >
                  <option value="updated-desc">Sort: Last modified</option>
                  <option value="created-desc">Sort: Newest created</option>
                  <option value="title-asc">Sort: Name (A–Z)</option>
                  <option value="area-desc">Sort: Canvas size</option>
                </select>
              </label>
            </div>
          </div>

          {filteredProjects.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#D4D4DC] bg-white px-6 py-12 text-center dark:border-[#363645] dark:bg-[#15151B]">
              <p className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                No projects match your current filter
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setFavoritesOnly(false);
                }}
                className="mt-4 inline-flex h-9 items-center rounded-lg border border-[#E4E4E8] bg-white px-4 text-xs font-medium text-[#18181B] hover:bg-[#F4F4F6] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5] dark:hover:bg-[#24242F]"
              >
                Clear search and filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredProjects.map((project) => {
                const isRenaming = renamingId === project.id;
                return (
                  <article
                    key={project.id}
                    className="group flex flex-col overflow-hidden rounded-xl border border-[#E4E4E8] bg-white transition-studio hover:border-[#6D28D9]/45 dark:border-[#272732] dark:bg-[#15151B] dark:hover:border-[#8B5CF6]/50"
                  >
                    <div className="relative h-48 border-b border-[#E4E4E8] bg-[#F4F4F6] dark:border-[#272732] dark:bg-[#1C1C24]">
                      <button
                        type="button"
                        onClick={() => openProjectInEditor(project.id)}
                        aria-label={`Open ${project.title} in editor`}
                        className="h-full w-full"
                      >
                        <ProjectThumbnail project={project} compact />
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleProjectFavorite(project.id)}
                        aria-label={project.favorite ? 'Unfavorite project' : 'Favorite project'}
                        aria-pressed={project.favorite}
                        className="absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4E4E8] bg-white/95 text-[#52525B] transition-studio hover:text-[#6D28D9] dark:border-[#272732] dark:bg-[#15151B]/95 dark:text-[#B4B4C0] dark:hover:text-[#C4B5FD]"
                      >
                        <Heart
                          className={`h-4 w-4 ${
                            project.favorite
                              ? 'fill-[#6D28D9] text-[#6D28D9] dark:fill-[#A78BFA] dark:text-[#A78BFA]'
                              : ''
                          }`}
                        />
                      </button>
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-4">
                      <div>
                        {isRenaming ? (
                          <form
                            onSubmit={(event) => {
                              event.preventDefault();
                              commitRename(project.id);
                            }}
                            className="flex items-center gap-1.5"
                          >
                            <input
                              type="text"
                              value={renameDraft}
                              onChange={(event) => setRenameDraft(event.target.value)}
                              autoFocus
                              onBlur={() => commitRename(project.id)}
                              aria-label="New project name"
                              className="w-full rounded-md border border-[#6D28D9] bg-white px-2 py-1 text-sm font-medium text-[#18181B] dark:border-[#8B5CF6] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
                            />
                          </form>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openProjectInEditor(project.id)}
                            className="block w-full truncate text-left font-display text-sm font-semibold text-[#18181B] hover:text-[#6D28D9] dark:text-[#F4F4F5] dark:hover:text-[#C4B5FD]"
                          >
                            {project.title}
                          </button>
                        )}

                        <p className="mt-1 font-mono-tabular text-xs text-[#71717A] dark:text-[#8A8A98]">
                          {project.formatLabel} · {project.width} × {project.height} px
                        </p>
                        <p className="mt-0.5 tabular-nums text-xs text-[#71717A] dark:text-[#8A8A98]">
                          Updated {formatDateTime(project.updatedAt, settings.language)}
                        </p>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-[#E4E4E8] pt-3 dark:border-[#272732]">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startRename(project)}
                            title="Rename project"
                            aria-label={`Rename ${project.title}`}
                            className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs text-[#52525B] transition-studio hover:bg-[#F4F4F6] hover:text-[#18181B] dark:text-[#B4B4C0] dark:hover:bg-[#1C1C24] dark:hover:text-[#F4F4F5]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Rename
                          </button>
                          <button
                            type="button"
                            onClick={() => void duplicateProject(project.id)}
                            title="Duplicate project"
                            aria-label={`Duplicate ${project.title}`}
                            className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs text-[#52525B] transition-studio hover:bg-[#F4F4F6] hover:text-[#18181B] dark:text-[#B4B4C0] dark:hover:bg-[#1C1C24] dark:hover:text-[#F4F4F5]"
                          >
                            <Copy className="h-3.5 w-3.5" />
                            Copy
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => setProjectToDelete(project)}
                          title="Delete project"
                          aria-label={`Delete ${project.title}`}
                          className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs text-[#DC2626] transition-studio hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={Boolean(projectToDelete)}
        title="Delete project?"
        description={
          projectToDelete
            ? `"${projectToDelete.title}" will be permanently removed from your local storage.`
            : ''
        }
        confirmLabel="Delete project"
        destructive
        onCancel={() => setProjectToDelete(null)}
        onConfirm={() => {
          if (projectToDelete) {
            deleteProject(projectToDelete.id);
          }
          setProjectToDelete(null);
        }}
      />
    </div>
  );
}
