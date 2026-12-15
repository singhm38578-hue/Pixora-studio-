import { X } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';

export function ToastContainer() {
  const { toasts, dismissToast } = useWorkspace();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed right-4 bottom-20 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2 lg:bottom-5"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="pointer-events-auto flex items-start justify-between gap-3 rounded-xl border border-[#E4E4E8] bg-white px-4 py-3 shadow-md dark:border-[#272732] dark:bg-[#15151B]"
        >
          <div className="min-w-0">
            <p className="text-sm font-medium text-[#18181B] dark:text-[#F4F4F5]">{toast.title}</p>
            {toast.description && (
              <p className="mt-0.5 text-xs text-[#52525B] dark:text-[#B4B4C0]">
                {toast.description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            aria-label="Dismiss notification"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#71717A] transition-studio hover:bg-[#F4F4F6] hover:text-[#18181B] dark:text-[#8A8A98] dark:hover:bg-[#24242F] dark:hover:text-[#F4F4F5]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
