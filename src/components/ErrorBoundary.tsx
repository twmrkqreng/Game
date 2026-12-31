import { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMsg: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = { hasError: false, errorMsg: '' };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMsg: error?.message || 'Terjadi kesalahan grafis 3D.' };
  }

  public componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Error handled cleanly via fallback UI
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 flex items-center justify-center bg-[#07100c] p-6 text-[#f4f1ea]">
          <div className="w-full max-w-md rounded-xl border border-[#d94e45]/50 bg-[#0d1712] p-6 shadow-2xl">
            <div className="font-display text-3xl font-bold tracking-wider text-[#e9c46a]">
              FLIGHT 407
            </div>
            <p className="mt-2 text-sm text-[#c8d1c9]">
              Gagal memuat tampilan permainan 3D di perangkat ini.
            </p>
            <p className="mt-3 rounded border border-white/10 bg-black/30 px-3 py-2 font-mono-num text-xs text-[#f2a69f]">
              {this.state.errorMsg}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 w-full cursor-pointer rounded-lg bg-[#e9c46a] px-4 py-2.5 text-sm font-bold tracking-wide text-[#0b1410] hover:bg-[#f2d282]"
            >
              MUAT ULANG
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
