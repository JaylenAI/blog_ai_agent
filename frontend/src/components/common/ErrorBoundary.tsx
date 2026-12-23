import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
  /** 기본 안내 대신 보일 것. 내용 자리가 본문 흐름이 아닌 곳(창)에서 쓴다. */
  fallback?: (error: Error, reset: () => void) => ReactNode;
}

interface State {
  error: Error | null;
}

/** 안쪽 화면이 깨지면 그 자리에만 안내를 보이고, 나머지 화면은 그대로 둔다. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("[ErrorBoundary]", error, info.componentStack);
  }

  private readonly reset = () => this.setState({ error: null });

  render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;
    if (this.props.fallback) return this.props.fallback(error, this.reset);
    return (
      <div className="error-boundary" role="alert">
        <h2 className="error-boundary-title">화면을 표시하지 못했습니다</h2>
        <ErrorAdvice error={error} />
        <div className="error-boundary-actions">
          <button type="button" className="btn subtle" onClick={this.reset}>
            다시 시도
          </button>
          <ReloadButton />
        </div>
      </div>
    );
  }
}

export function ErrorAdvice({ error }: { error: Error }) {
  return (
    <p className="error-boundary-msg">
      다시 시도해도 같으면 화면을 새로 고쳐 주세요.
      <br />
      <span className="error-boundary-reason">{error.message}</span>
    </p>
  );
}

/** 새 버전을 올린 뒤에는 옛 화면이 찾는 파일이 없다. 새로 고쳐야 풀린다. */
export function ReloadButton() {
  return (
    <button type="button" className="btn primary" onClick={() => window.location.reload()}>
      화면 새로 고침
    </button>
  );
}
