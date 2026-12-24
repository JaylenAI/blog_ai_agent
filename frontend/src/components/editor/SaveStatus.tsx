import { DoneMark } from "../common/DoneMark";

export type SaveState =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved" }
  | { kind: "failed"; reason: string };

/** 저장이 어디까지 왔는지. 저장 단추 옆 한 자리에서 바뀐다. */
export function SaveStatus({ state, dirty }: { state: SaveState; dirty: boolean }) {
  return (
    <div className="save-status" role="status">
      <span key={state.kind} data-kind={state.kind}>
        {state.kind === "failed" ? (
          `저장하지 못했습니다: ${state.reason}`
        ) : state.kind === "saving" ? (
          "저장하는 중"
        ) : dirty ? (
          "저장하지 않음"
        ) : (
          state.kind === "saved" && (
            <>
              <DoneMark s={12} just />
              저장했습니다
            </>
          )
        )}
      </span>
    </div>
  );
}
