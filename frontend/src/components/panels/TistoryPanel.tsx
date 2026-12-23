import { api } from "../../api/client";
import { useLoaded } from "../../hooks/use-loaded";
import { ErrorState } from "../common/ErrorState";
import { LoadingSpinner } from "../common/LoadingSpinner";
import { HealthRow } from "./HealthRow";

export function TistoryPanel() {
  const { data, loading, failure, reload } = useLoaded(api.health.detailed, 0);

  if (failure) return <ErrorState message={`블로그 상태를 읽지 못했습니다. ${failure}`} onRetry={reload} />;
  if (!data) return <LoadingSpinner message="블로그 연결 확인 중..." />;

  const { tistory } = data.checks;
  return (
    <div className="sb-panel-info">
      <HealthRow label="내 블로그" check={tistory} />
      {tistory.status === "disabled" && (
        <p className="sb-panel-note">종합 설정의 프로필에서 블로그 주소를 적어 주세요.</p>
      )}
      <button className="btn subtle health-retry" onClick={reload} disabled={loading}>
        {loading ? "확인 중..." : "다시 확인"}
      </button>
      <p className="sb-panel-note">
        최종 검수를 마치면 발행 준비 화면에서 본문과 태그를 복사해 Tistory 글쓰기에 붙여 넣습니다.
        올린 뒤 글 주소를 적으면 발행 완료로 바뀝니다. 카카오 로그인은 브라우저에서 직접 해 주세요.
      </p>
    </div>
  );
}
