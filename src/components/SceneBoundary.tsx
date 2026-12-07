import { Component, type ReactNode } from "react";

type Props = { children: ReactNode; onError?: () => void };
type State = { failed: boolean };

/** Keep an optional WebGL enhancement from taking down its surrounding page. */
export default class SceneBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onError?.();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
