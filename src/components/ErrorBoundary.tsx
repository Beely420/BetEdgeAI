import { Component, ErrorInfo, ReactNode } from 'react';

type Props = { children: ReactNode };
type State = { error: Error | null };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('App crashed:', error, info.componentStack);
  }

  handleReload = () => {
    this.setState({ error: null });
  };

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-black text-white p-6">
          <div className="max-w-md w-full bg-zinc-900 border border-zinc-700 rounded-xl p-8">
            <h1 className="text-2xl font-bold mb-3">Something went wrong</h1>
            <p className="text-zinc-400 text-sm mb-6">
              The app hit an unexpected error. Reloading often clears it up.
            </p>
            <pre className="text-xs text-red-400 bg-black/40 rounded p-3 mb-6 overflow-auto max-h-40">
              {this.state.error.message}
            </pre>
            <div className="flex gap-2">
              <button
                onClick={this.handleReload}
                className="px-4 py-2 bg-white text-black rounded font-semibold text-sm"
              >
                Try again
              </button>
              <button
                onClick={() => location.reload()}
                className="px-4 py-2 bg-zinc-800 text-white rounded font-semibold text-sm border border-zinc-700"
              >
                Reload page
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
