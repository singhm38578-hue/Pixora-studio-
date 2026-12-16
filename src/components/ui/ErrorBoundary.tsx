import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { reportClientError } from '../../lib/aiClient';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let friendly = 'An unexpected error occurred in PIXORA STUDIO.';
    if (error?.message) {
      if (error.message.includes('permission-denied') || error.message.includes('PERMISSION_DENIED')) {
        friendly = 'Access was denied by workspace security rules. Please sign in with the authorized account and try again.';
      } else if (!error.message.startsWith('{')) {
        friendly = error.message;
      }
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: Error): void {
    console.error('PIXORA STUDIO ErrorBoundary caught:', error);
    void reportClientError({
      feature: 'ui_error_boundary',
      errorCode: error?.name || 'RENDER_ERROR',
    });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-neutral-50 dark:bg-neutral-950 px-6">
          <div className="max-w-md w-full rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 flex items-center justify-center text-amber-600 dark:text-amber-400">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
                  Something went wrong
                </h1>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Your saved local projects and cloud profile remain protected.
                </p>
              </div>
            </div>
            <p className="text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-sm font-medium px-4 py-2 transition-colors"
            >
              <RotateCcw className="h-4 w-4" />
              Reload PIXORA STUDIO
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
