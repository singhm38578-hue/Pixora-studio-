import { useEffect, useState } from 'react';
import { Copy, Heart, Pencil, Trash2, X } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { formatDateTime } from '../../lib/storage';
import { getStarterTemplateById } from '../../data/starterTemplates';
import { ProjectThumbnail } from './TemplateArtboard';
import { ConfirmDialog } from './ConfirmDialog';

export function ProjectDetailModal() {
  const {
    selectedProject,
    setSelectedProject,
    openProjectInEditor,
    renameProject,
    duplicateProject,
    toggleProjectFavorite,
    deleteProject,
    settings,
  } = useWorkspace();

  const [isRenaming, setIsRenaming] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  useEffect(() => {
    if (selectedProject) {
      setDraftTitle(selectedProject.title);
      setIsRenaming(false);
      setConfirmDeleteOpen(false);
    }
  }, [selectedProject]);

  useEffect(() => {
    if (!selectedProject) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !confirmDeleteOpen) {
        setSelectedProject(null);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [selectedProject, confirmDeleteOpen, setSelectedProject]);

  if (!selectedProject) return null;

  const sourceTemplate = getStarterTemplateById(selectedProject.templateId);

  const handleRenameSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!draftTitle.trim()) return;
    renameProject(selectedProject.id, draftTitle);
    setIsRenaming(false);
  };

  return (
    <>
      <div
        className="fixed inset-0 z-40 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="project-modal-title"
        onClick={() => setSelectedProject(null)}
      >
        <div
          className="grid w-full max-w-3xl overflow-hidden rounded-xl border border-[#E4E4E8] bg-white shadow-xl md:grid-cols-12 dark:border-[#272732] dark:bg-[#15151B]"
          onClick={(event) => event.stopPropagation()}
        >
          {/* Left Canvas Preview Stage */}
          <div className="flex min-h-[240px] items-center justify-center border-b border-[#E4E4E8] bg-[#F4F4F6] md:col-span-6 md:min-h-[380px] md:border-r md:border-b-0 dark:border-[#272732] dark:bg-[#1C1C24]">
            <div className="h-[240px] w-full md:h-[340px]">
              <ProjectThumbnail project={selectedProject} compact={false} />
            </div>
          </div>

          {/* Right Specifications & Actions */}
          <div className="flex flex-col justify-between p-6 md:col-span-6">
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-[#71717A] dark:text-[#8A8A98]">
                    {selectedProject.formatLabel} · {selectedProject.aspectRatio}
                  </p>
                  {isRenaming ? (
                    <form onSubmit={handleRenameSubmit} className="mt-1.5 flex items-center gap-2">
                      <input
                        type="text"
                        value={draftTitle}
                        onChange={(event) => setDraftTitle(event.target.value)}
                        autoFocus
                        aria-label="Project name"
                        className="w-full rounded-lg border border-[#6D28D9] bg-white px-2.5 py-1.5 text-sm font-medium text-[#18181B] dark:border-[#7C3AED] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
                      />
                      <button
                        type="submit"
                        className="rounded-lg bg-[#6D28D9] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#5B21B6] whitespace-nowrap shrink-0 dark:bg-[#7C3AED]"
                      >
                        Save
                      </button>
                    </form>
                  ) : (
                    <h2
                      id="project-modal-title"
                      className="mt-1 font-display text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]"
                    >
                      {selectedProject.title}
                    </h2>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedProject(null)}
                  aria-label="Close project details"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#71717A] transition-studio hover:bg-[#F4F4F6] hover:text-[#18181B] dark:text-[#8A8A98] dark:hover:bg-[#24242F] dark:hover:text-[#F4F4F5]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <dl className="mt-5 divide-y divide-[#E4E4E8] border-y border-[#E4E4E8] text-sm dark:divide-[#272732] dark:border-[#272732]">
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-[#71717A] dark:text-[#8A8A98]">Dimensions</dt>
                  <dd className="font-mono-tabular text-xs font-medium text-[#18181B] dark:text-[#F4F4F5]">
                    {selectedProject.width} × {selectedProject.height} px
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-[#71717A] dark:text-[#8A8A98]">Aspect ratio</dt>
                  <dd className="font-mono-tabular text-xs font-medium text-[#18181B] dark:text-[#F4F4F5]">
                    {selectedProject.aspectRatio}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-[#71717A] dark:text-[#8A8A98]">Backdrop</dt>
                  <dd className="flex items-center gap-2 font-mono-tabular text-xs text-[#18181B] dark:text-[#F4F4F5]">
                    <span
                      className="h-3.5 w-3.5 rounded-xs border border-black/15 dark:border-white/20"
                      style={{ backgroundColor: selectedProject.backdropColor }}
                    />
                    {selectedProject.backdropColor.toUpperCase()}
                  </dd>
                </div>
                {sourceTemplate && (
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-[#71717A] dark:text-[#8A8A98]">Starter source</dt>
                    <dd className="text-xs font-medium text-[#18181B] dark:text-[#F4F4F5]">
                      {sourceTemplate.title}
                    </dd>
                  </div>
                )}
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-[#71717A] dark:text-[#8A8A98]">Last updated</dt>
                  <dd className="tabular-nums text-xs text-[#18181B] dark:text-[#F4F4F5]">
                    {formatDateTime(selectedProject.updatedAt, settings.language)}
                  </dd>
                </div>
              </dl>

              <button
                type="button"
                onClick={() => openProjectInEditor(selectedProject.id)}
                className="mt-5 flex h-10 w-full items-center justify-center rounded-lg bg-[#6D28D9] px-4 text-xs font-medium text-white transition-studio hover:bg-[#5B21B6] dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
              >
                Open in Design Editor
              </button>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E4E8] pt-4 dark:border-[#272732]">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => toggleProjectFavorite(selectedProject.id)}
                  aria-label={selectedProject.favorite ? 'Remove from favorites' : 'Add to favorites'}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E4E4E8] px-3 text-xs font-medium text-[#18181B] transition-studio hover:bg-[#F4F4F6] whitespace-nowrap shrink-0 dark:border-[#272732] dark:text-[#F4F4F5] dark:hover:bg-[#24242F]"
                >
                  <Heart
                    className={`h-3.5 w-3.5 ${
                      selectedProject.favorite
                        ? 'fill-[#6D28D9] text-[#6D28D9] dark:fill-[#A78BFA] dark:text-[#A78BFA]'
                        : ''
                    }`}
                  />
                  {selectedProject.favorite ? 'Favorited' : 'Favorite'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsRenaming((prev) => !prev)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E4E4E8] px-3 text-xs font-medium text-[#18181B] transition-studio hover:bg-[#F4F4F6] whitespace-nowrap shrink-0 dark:border-[#272732] dark:text-[#F4F4F5] dark:hover:bg-[#24242F]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Rename
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void duplicateProject(selectedProject.id).then((copy) => {
                      if (copy) setSelectedProject(copy);
                    });
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E4E4E8] px-3 text-xs font-medium text-[#18181B] transition-studio hover:bg-[#F4F4F6] whitespace-nowrap shrink-0 dark:border-[#272732] dark:text-[#F4F4F5] dark:hover:bg-[#24242F]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Duplicate
                </button>
              </div>

              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-[#DC2626] transition-studio hover:bg-red-50 whitespace-nowrap shrink-0 dark:text-red-400 dark:hover:bg-red-950/40"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete project?"
        description={`"${selectedProject.title}" will be permanently removed from your browser's local storage.`}
        confirmLabel="Delete project"
        destructive
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          deleteProject(selectedProject.id);
          setConfirmDeleteOpen(false);
        }}
      />
    </>
  );
}
