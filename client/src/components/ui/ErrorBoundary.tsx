import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Onbekende fout opgetreden.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('KerstQuiz Live renderfout:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="festive-bg flex min-h-screen items-center justify-center p-6 text-festive-champagne">
          <div className="w-full max-w-md rounded-2xl border border-[var(--border-strong)] bg-festive-card p-6 shadow-2xl">
            <h1 className="font-display text-2xl font-bold text-festive-gold">
              Er ging iets mis
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-festive-secondary">
              Het scherm kon niet goed worden geladen. Vernieuw de pagina om
              opnieuw verbinding te maken met KerstQuiz Live.
            </p>
            {this.state.errorMessage && (
              <p className="mt-3 rounded-xl border border-[var(--border-subtle)] bg-festive-sunken px-3 py-2 font-mono text-xs text-festive-muted">
                {this.state.errorMessage}
              </p>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-festive-gold px-4 py-2.5 text-sm font-bold text-festive-canvas transition hover:brightness-105 active:scale-[0.98]"
            >
              <RotateCcw className="h-4 w-4" />
              Pagina opnieuw laden
            </button>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
