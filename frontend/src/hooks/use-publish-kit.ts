import { useEffect, useState } from "react";
import { api } from "../api/client";
import { reasonOf } from "../api/errors";
import { drawMissing } from "../services/publish/drawings";
import type { PublishKit } from "../types/publish";

interface PublishKitState {
  kit: PublishKit | null;
  /** 묶음을 읽지 못한 이유. */
  error: string | null;
  /** 다이어그램을 PNG 로 바꾸는 일이 끝났는지. 끝나야 HTML 에 그림이 들어간다. */
  drawingsReady: boolean;
  failedDrawings: number;
}

const INITIAL: PublishKitState = {
  kit: null,
  error: null,
  drawingsReady: false,
  failedDrawings: 0,
};

export function usePublishKit(articleId: number): PublishKitState {
  const [state, setState] = useState<PublishKitState>(INITIAL);

  useEffect(() => {
    let current = true;
    const update = (patch: Partial<PublishKitState>) => {
      if (current) setState((previous) => ({ ...previous, ...patch }));
    };

    const load = async () => {
      setState(INITIAL);
      const kit = await fetchKit(articleId);
      update({ kit });
      const { drawn, failed } = await drawMissing(articleId, kit);
      update({
        kit: drawn > 0 && current ? await fetchKit(articleId) : kit,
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
  }, [articleId]);

  return state;
}

async function fetchKit(articleId: number): Promise<PublishKit> {
  const { data, error } = await api.publishKit.get(articleId);
  if (!data) throw new Error(error ?? "발행에 쓸 내용을 받지 못했습니다");
  return data;
}
