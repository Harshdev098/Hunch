import { Component, type ReactNode } from 'react';

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="grid min-h-screen place-items-center px-4 text-center">
        <div>
          <h1 className="text-2xl font-extrabold">Something broke</h1>
          <p className="mt-2 text-slate-600">
            Reload the page. Your funds are safe in the federation's escrow.
          </p>
        </div>
      </div>
    );
  }
}
