import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || "Kutilmagan xatolik yuz berdi.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Sanetti UI ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F7F7F8] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E2E3E7] rounded-2xl p-8 text-center">
            <h1 className="font-display text-3xl font-semibold text-[#141416] mb-3">
              Sanetti
            </h1>
            <p className="text-sm text-[#5A5D66] leading-relaxed mb-6">
              Ilovada texnik xatolik yuz berdi. Sahifani yangilab qayta urinib ko'ring.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-[#141416] text-white text-sm font-medium hover:bg-[#2A2B30] transition-colors cursor-pointer"
            >
              Sahifani yangilash
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
