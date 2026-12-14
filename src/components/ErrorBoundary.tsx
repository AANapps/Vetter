import React from 'react';

// Something that breaks shows what went wrong and a way on, never a blank white page (user, 2026-12-14)
export class ErrorBoundary extends React.Component<{ children: React.ReactNode; where?: string; onBack?: () => void }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error(`[${this.props.where ?? 'app'}]`, error, info.componentStack);
  }
  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="min-h-[50vh] grid place-items-center p-8 text-center">
        <div className="max-w-lg">
          <p className="text-[15px] font-semibold text-slate-900">Something went wrong here.</p>
          <p className="mt-2 text-[12.5px] text-slate-500">If it keeps happening, send this to the Corprax team:</p>
          <pre className="mt-2 max-h-40 overflow-auto rounded-lg bg-slate-100 p-3 text-left text-[11.5px] text-slate-700 whitespace-pre-wrap break-words">
            {this.props.where ? `${this.props.where}: ` : ''}
            {error.message}
            {'\n'}
            {(error.stack ?? '').split('\n').slice(1, 4).join('\n')}
          </pre>
          <div className="mt-3 flex justify-center gap-2">
            {this.props.onBack && (
              <button onClick={() => (this.setState({ error: null }), this.props.onBack!())} className="h-9 px-3.5 rounded-lg border border-slate-300 text-[13px] font-medium text-slate-700 hover:bg-slate-50">
                Go back
              </button>
            )}
            <button onClick={() => window.location.reload()} className="h-9 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-[13px] font-semibold text-white">
              Reload
            </button>
          </div>
        </div>
      </div>
    );
  }
}
