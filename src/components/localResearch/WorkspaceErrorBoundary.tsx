import { Component, type ReactNode } from 'react';

export class WorkspaceErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <section role="alert" className="mx-auto max-w-lg rounded-2xl border border-border-muted bg-neutral-900 p-6 text-text-main">
      <h2 className="text-lg font-semibold">Workspace unavailable</h2>
      <p className="mt-2 text-sm text-text-muted">This workspace could not load. Try another section or reload the application.</p>
      <button type="button" className="mt-4 min-h-[44px] rounded-xl bg-primary px-4 font-semibold text-black" onClick={() => window.location.reload()}>Reload application</button>
    </section>;
  }
}
