import { HealthPanel } from "./HealthPanel";
import { HealthRow } from "./HealthRow";

const GUIDE = (
  <p className="sb-panel-note">
    최종 검수를 마치면 발행 준비 화면에서 본문과 태그를 복사해 Tistory 글쓰기에 붙여 넣습니다.
    올린 뒤 글 주소를 적으면 발행 완료로 바뀝니다. 카카오 로그인은 브라우저에서 직접 해 주세요.
  </p>
);

export function TistoryPanel() {
  return (
    <HealthPanel what="블로그 상태를" note={GUIDE}>
      {({ tistory }) => (
        <>
          <HealthRow label="내 블로그" check={tistory} />
          {tistory.status === "disabled" && (
            <p className="sb-panel-note">종합 설정의 프로필에서 블로그 주소를 적어 주세요.</p>
          )}
        </>
      )}
    </HealthPanel>
  );
}
