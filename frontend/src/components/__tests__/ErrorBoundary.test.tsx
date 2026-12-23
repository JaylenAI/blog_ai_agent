import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ErrorBoundary } from "../common/ErrorBoundary";

function ThrowError({ shouldThrow }: { shouldThrow: boolean }) {
  if (shouldThrow) throw new Error("테스트 오류");
  return <div>정상 렌더링</div>;
}

describe("ErrorBoundary", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders children when no error", () => {
    render(
      <ErrorBoundary>
        <ThrowError shouldThrow={false} />
      </ErrorBoundary>,
    );
    expect(screen.getByText("정상 렌더링")).toBeTruthy();
  });

  it("renders default error UI when error occurs", () => {
    render(
      <ErrorBoundary>
        <ThrowError shouldThrow={true} />
      </ErrorBoundary>,
    );
    expect(screen.getByText("화면을 표시하지 못했습니다")).toBeTruthy();
    expect(screen.getByText("테스트 오류")).toBeTruthy();
    expect(screen.getByRole("button", { name: "화면 새로 고침" })).toBeTruthy();
  });

  it("renders custom fallback when provided", () => {
    render(
      <ErrorBoundary fallback={(error) => <div>커스텀: {error.message}</div>}>
        <ThrowError shouldThrow={true} />
      </ErrorBoundary>,
    );
    expect(screen.getByText("커스텀: 테스트 오류")).toBeTruthy();
  });

  it("retry button resets error state", () => {
    let shouldThrow = true;
    function Conditional() {
      if (shouldThrow) throw new Error("테스트 오류");
      return <div>정상 렌더링</div>;
    }

    render(
      <ErrorBoundary>
        <Conditional />
      </ErrorBoundary>,
    );
    expect(screen.getByText("다시 시도")).toBeTruthy();

    shouldThrow = false;
    fireEvent.click(screen.getByText("다시 시도"));
    expect(screen.getByText("정상 렌더링")).toBeTruthy();
  });
});
