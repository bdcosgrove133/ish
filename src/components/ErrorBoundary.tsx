import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  detail?: string;
}

export default class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    let message =
      error instanceof Error && error.message
        ? error.message
        : typeof error === 'string' && error.trim()
        ? error
        : 'An unexpected error occurred.';
    let detail: string | undefined;

    try {
      const rawMsg = error instanceof Error ? error.message : '';
      const parsed = rawMsg
        ? (JSON.parse(rawMsg) as {
            error?: string;
            operationType?: string;
            path?: string;
          })
        : null;
      if (parsed && typeof parsed === 'object' && parsed.operationType) {
        message = parsed.error || 'Database access error.';
        detail = `Operation: ${parsed.operationType}${parsed.path ? ` · Path: ${parsed.path}` : ''}`;
      }
    } catch {
      // Non-JSON runtime error message
    }

    return { hasError: true, message, detail };
  }

  componentDidCatch(error: unknown) {
    const msg = error instanceof Error ? error.message : String(error ?? '');
    const isStaleChunkSplit =
      /dispatcher\.useState|Invalid hook call|Failed to fetch dynamically imported module|Importing a module script failed/i.test(
        msg
      );
    if (isStaleChunkSplit && typeof window !== 'undefined') {
      try {
        const key = 'ish_stale_chunk_reload_ts';
        const lastReload = Number(window.sessionStorage.getItem(key) || '0');
        const now = Date.now();
        if (!Number.isFinite(lastReload) || now - lastReload > 10000) {
          window.sessionStorage.setItem(key, String(now));
          window.location.reload();
        }
      } catch {
        // Ignore sessionStorage restrictions in sandboxed frames
      }
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-neutral-950 text-neutral-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-neutral-900 border border-rose-800/70 rounded-2xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center space-x-3 text-rose-400">
              <AlertTriangle size={22} />
              <h2 className="text-base font-bold text-neutral-100">Application Error</h2>
            </div>
            <p className="text-xs text-neutral-300 leading-relaxed break-words">
              {this.state.message}
            </p>
            {this.state.detail && (
              <div className="text-[11px] font-mono bg-neutral-950 border border-neutral-800 rounded-lg p-2.5 text-neutral-400 break-all">
                {this.state.detail}
              </div>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center justify-center space-x-2 cursor-pointer transition-colors"
            >
              <RefreshCw size={14} />
              <span>Reload Application</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
