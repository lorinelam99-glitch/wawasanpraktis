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
        <div className="min-h-screen flex items-center justify-center bg-[#F7FAFC] dark:bg-[#07111B] px-6">
          <div className="max-w-md w-full bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-xl p-8 text-center">
            <h1 className="font-display text-2xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] mb-3">
              Terjadi kendala teknis
            </h1>
            <p className="text-sm text-[#4A6073] dark:text-[#8DA3B6] mb-6 leading-relaxed">
              Muat ulang halaman untuk mencoba lagi. Jika masalah berlanjut, periksa koneksi atau konfigurasi akun Anda.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 text-sm font-medium text-white bg-[#0B4F7A] hover:bg-[#083A5B] rounded-lg transition-colors cursor-pointer"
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
