import { useEffect, useState } from "react";
import { PIPELINE } from "../../constants/ui";
import { Icons } from "../common/Icons";

/** 진행을 듣는 연결이 끊겼다가 이어지는 것을 한 줄로 알린다. 이어져 있으면 아무것도 없다. */
export function ConnectionLine({ reconnecting }: { reconnecting: boolean }) {
  const [noted, setNoted] = useState(reconnecting);
  if (reconnecting && !noted) setNoted(true);

  useEffect(() => {
    if (reconnecting || !noted) return;
    const timer = setTimeout(() => setNoted(false), PIPELINE.RECOVERED_NOTE_MS);
    return () => clearTimeout(timer);
  }, [reconnecting, noted]);

  return (
    <div role="status">
      {noted && (
        <p className="connection-line" data-lost={reconnecting || undefined}>
          {reconnecting ? <span className="btn-spin" /> : <Icons.Check s={12} w={2.5} />}
          {reconnecting
            ? "연결이 끊겨 다시 잇는 중입니다. 글은 서버에서 계속 만들고 있습니다."
            : "다시 이어졌습니다."}
        </p>
      )}
    </div>
  );
}
