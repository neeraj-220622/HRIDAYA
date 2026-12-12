import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

export class AppErrorBoundary extends Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  state: AppErrorBoundaryState = {
    hasError: false,
    errorMessage: null,
  };

  static getDerivedStateFromError(error: unknown): AppErrorBoundaryState {
    return {
      hasError: true,
      errorMessage:
        error instanceof Error && error.message
          ? error.message
          : 'An unexpected interface error occurred.',
    };
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    if (import.meta.env.DEV) {
      console.error('HRIDAYA UI ErrorBoundary caught error:', error, info);
    }
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6E8DF] px-4 text-[#2B1A12]">
        <div
          role="alert"
          className="w-full max-w-md space-y-4 rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE] p-7 text-center shadow-[0_8px_28px_rgba(80,40,20,0.10)]"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#A8382A]/12 text-[#A8382A]">
            <AlertCircle className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="font-display text-2xl text-[#2B1A12]">
            Unable to display this page
          </h1>
          <p className="text-xs leading-relaxed text-[#8A6A5C]">
            {this.state.errorMessage}
          </p>
          <div className="flex flex-wrap justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#3A2016] px-5 py-2.5 text-xs font-semibold text-[#FCF4EE] transition-colors hover:bg-[#B85F38]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Reload Page
            </button>
            <a
              href="/login"
              className="inline-flex items-center rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-5 py-2.5 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#F2D9C9]"
            >
              Back to Sign In
            </a>
          </div>
        </div>
      </div>
    );
  }
}
