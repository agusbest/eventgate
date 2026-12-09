import { Component } from "react";
import type { ErrorInfo, ReactNode } from "react";
import { Alert } from "./ui";

interface Props {
  children: ReactNode;
}
interface State {
  failed: boolean;
}

/** Catches render errors and failed lazy-loaded screens (e.g. a never-visited page opened while offline). */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  render() {
    if (this.state.failed) {
      return (
        <Alert kind="error">
          <p>This screen could not be loaded. Check your connection and try again.</p>
          <button type="button" className="btn btn-small" onClick={() => window.location.reload()}>
            Reload
          </button>
        </Alert>
      );
    }
    return this.props.children;
  }
}
