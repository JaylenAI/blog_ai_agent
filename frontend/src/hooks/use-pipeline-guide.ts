import { useCallback } from "react";
import { api } from "../api/client";
import { dataOf } from "../api/response";
import type { PipelineGuide } from "../types/pipeline";
import { useLoaded, type Loaded } from "./use-loaded";

let guide: Promise<PipelineGuide> | null = null;

/** 서버가 켜져 있는 동안 바뀌지 않아 한 번만 읽는다. 읽지 못했으면 다음에 다시 읽는다. */
function loadGuide(): Promise<PipelineGuide> {
  guide ??= dataOf(api.pipeline.guide()).catch((err: unknown) => {
    guide = null;
    throw err;
  });
  return guide;
}

/** 자료를 찾는 곳과 자동으로 검증하는 항목. */
export function usePipelineGuide(): Loaded<PipelineGuide> {
  return useLoaded(loadGuide);
}

/** 자료를 찾은 곳의 이름. 서버가 모르는 곳은 「기타」, 이름을 아직 모르면 빈 글자. */
export function useSourceLabel(): (id: string) => string {
  const { data } = usePipelineGuide();
  return useCallback(
    (id) => (data ? (data.sources.find((s) => s.id === id)?.label ?? "기타") : ""),
    [data],
  );
}
