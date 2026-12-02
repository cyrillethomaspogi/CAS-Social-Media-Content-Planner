import React from 'react';
import { CasHubLogo } from './CasHubLogo';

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
    let readable = 'An unexpected error occurred while loading CAS Content Hub.';
    try {
      const parsed = JSON.parse(error.message) as {
        error?: string;
        operationType?: string;
        path?: string | null;
        authStatus?: string;
        userRole?: string;
      };
      if (parsed && parsed.error) {
        if (
          parsed.error.includes('Missing or insufficient permissions') ||
          parsed.error.includes('permission-denied')
        ) {
          readable = `Missing or insufficient permissions. (Operation: ${
            parsed.operationType || 'unknown'
          }, Resource: ${parsed.path || 'unknown'}, Auth: ${
            parsed.authStatus || 'unknown'
          }, Role: ${parsed.userRole || 'unknown'})`;
        } else {
          readable = parsed.error;
        }
      }
    } catch {
      if (error?.message) {
        readable = error.message;
      }
    }
    return { hasError: true, message: readable };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#FAF9F5] px-4 py-12 text-[#141D17]">
          <div className="w-full max-w-md rounded-lg border border-[#E4E2D8] bg-white p-8 text-center">
            <div className="flex justify-center">
              <CasHubLogo size={56} />
            </div>
            <h1 className="mt-4 font-editorial text-2xl font-semibold text-[#6B1422]">
              Something Went Wrong
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#424E46]">
              {this.state.message}
            </p>
            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={() => window.location.assign('/')}
                className="inline-flex min-h-[42px] items-center justify-center rounded-md bg-[#0F401D] px-5 py-2 text-sm font-medium text-white hover:bg-[#0A2E14]"
              >
                Return to Home
              </button>
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="inline-flex min-h-[42px] items-center justify-center rounded-md border border-[#E4E2D8] bg-white px-5 py-2 text-sm font-medium text-[#141D17] hover:bg-[#F3F2EC]"
              >
                Try Again
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
