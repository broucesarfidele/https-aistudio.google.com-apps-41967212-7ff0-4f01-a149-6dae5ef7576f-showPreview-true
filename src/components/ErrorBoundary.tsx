import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let message = 'Une erreur inattendue est survenue.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed && typeof parsed.error === 'string') {
        message = parsed.error.includes('Missing or insufficient permissions')
          ? 'Accès refusé à cette ressource. Vérifiez votre compte et reconnectez-vous.'
          : parsed.error;
      }
    } catch {
      if (error.message && error.message.length < 180) {
        message = error.message;
      }
    }
    return { hasError: true, message };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Application ErrorBoundary:', error, info);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <main className="min-h-screen bg-[#F8F9F8] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-lg border border-[#E2E5E2] bg-white p-6 text-center shadow-xs">
            <h1 className="font-display text-2xl text-[#141916]">
              AGRI-D MARKET
            </h1>
            <p className="mt-2 text-sm text-[#525C55] leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="mt-5 inline-flex min-h-[40px] items-center justify-center rounded-md bg-[#1F4A3A] px-5 py-2 text-xs font-medium text-white hover:bg-[#16362A] cursor-pointer"
            >
              Recharger l’application
            </button>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}
