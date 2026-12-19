import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Terjadi kendala saat menampilkan halaman.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F8F9F8] dark:bg-[#090F0C] px-6">
          <div className="max-w-md w-full bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-xl p-8 text-center">
            <h1 className="font-display text-2xl font-semibold text-[#0F1A14] dark:text-[#F1F5F2] mb-3">
              Terjadi kendala teknis
            </h1>
            <p className="text-sm text-[#4A5850] dark:text-[#94A39B] mb-6 leading-relaxed">
              Muat ulang halaman untuk mencoba lagi. Jika masalah berlanjut, periksa koneksi atau konfigurasi akun Anda.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0B3F26] rounded-lg transition-colors cursor-pointer"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
