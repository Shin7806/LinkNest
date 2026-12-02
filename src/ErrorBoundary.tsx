import { brand } from "./brand.mjs";
import { Component, type ReactNode } from "react";
/** A render failure never touches storage, so the library can always be reopened. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    if (!this.state.error) return this.props.children;
    return <main className="crash-page" role="alert">
      <h1>Something went wrong on this page.</h1>
      <p>Your saved library was not changed. Reloading usually fixes this.</p>
      <pre>{this.state.error.message}</pre>
      <button className="primary" onClick={() => window.location.reload()}>Reload {brand.name}</button>
    </main>;
  }
}
