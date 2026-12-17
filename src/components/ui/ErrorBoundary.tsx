import { Component, type ErrorInfo, type ReactNode } from "react";
import { TriangleAlert } from "lucide-react";

interface Props {
  /** Shown in the message, e.g. "The request editor". */
  area: string;
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * Catches rendering errors in one part of the window, so a bug in, say, the
 * response viewer does not blank the whole app. Unsaved tabs stay in memory.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`${this.props.area} crashed:`, error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div role="alert" className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
        <TriangleAlert size={26} className="text-danger" />
        <p className="text-[14px] font-semibold">{this.props.area} ran into a problem.</p>
        <p className="max-w-md text-[12.5px] break-words text-muted select-text">{error.message || String(error)}</p>
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            onClick={() => this.setState({ error: null })}
            className="h-8 rounded-md border border-line px-3 text-[13px] hover:bg-surface-2"
          >
            Try again
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="h-8 rounded-md border border-line px-3 text-[13px] hover:bg-surface-2"
          >
            Reload window
          </button>
        </div>
      </div>
    );
  }
}
