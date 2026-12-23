import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import { dataOf } from "../api/response";
import { reasonOf } from "../api/errors";
import { drawMissing } from "../services/publish/drawings";
import type { Article } from "../types/article";
import type { PublishKit } from "../types/publish";

interface PublishKitState {
  kit: PublishKit | null;
  /** 묶음을 읽지 못한 이유. */
  error: string | null;
  /** 다이어그램을 PNG 로 바꾸는 일이 끝났는지. 끝나야 HTML 에 그림이 들어간다. */
  drawingsReady: boolean;
  failedDrawings: number;
}

interface PublishKitHandle extends PublishKitState {
  /** 이 창에서 바꾼 태그와 발행 상태를 다시 읽지 않고 반영한다. */
  applyArticle: (article: Article) => void;
  reload: () => void;
}

const INITIAL: PublishKitState = {
  kit: null,
  error: null,
  drawingsReady: false,
  failedDrawings: 0,
};

export function usePublishKit(articleId: number): PublishKitHandle {
  const [state, setState] = useState<PublishKitState>(INITIAL);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    const update = (patch: Partial<PublishKitState>) => {
      if (current) setState((previous) => ({ ...previous, ...patch }));
    };

    const load = async () => {
      setState(INITIAL);
      const kit = await dataOf(api.publishKit.get(articleId));
      update({ kit });
      const { drawn, failed } = await drawMissing(articleId, kit);
      update({
        kit: drawn > 0 && current ? await dataOf(api.publishKit.get(articleId)) : kit,
        drawingsReady: true,
        failedDrawings: failed,
      });
    };

    load().catch((error: unknown) => {
      update({ error: reasonOf(error) });
    });
    return () => {
      current = false;
    };
  }, [articleId, attempt]);

  const applyArticle = useCallback(
    ({ tags, status, published_url, published_at }: Article) =>
      setState((previous) => ({
        ...previous,
        kit: previous.kit && { ...previous.kit, tags, status, published_url, published_at },
      })),
    [],
  );

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  return { ...state, applyArticle, reload };
}
