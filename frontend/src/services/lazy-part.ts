import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import { reasonOf } from "../api/errors";
import { PART_RETRY_DELAYS_MS } from "../constants/ui";

const FAILED_URL = /https?:\/\/\S+/;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * 나눠 받는 파일은 연결이 잠깐만 끊겨도 실패한다. 조금 쉬었다 다시 받는다.
 * 크롬은 실패한 주소를 기억해 두고 다시 요청하지 않으므로, 주소 끝을 바꿔서 부른다.
 */
export async function loadPart<M>(load: () => Promise<M>): Promise<M> {
  let failure: unknown;
  try {
    return await load();
  } catch (err) {
    failure = err;
  }
  const url = FAILED_URL.exec(reasonOf(failure))?.[0];
  for (const [i, delay] of PART_RETRY_DELAYS_MS.entries()) {
    await wait(delay);
    try {
      if (!url) return await load();
      return (await import(/* @vite-ignore */ `${url}?retry=${i + 1}`)) as M;
    } catch (err) {
      failure = err;
    }
  }
  throw failure;
}

/** 처음 쓸 때 내려받는 화면 조각. */
export function lazyPart<M, P>(
  load: () => Promise<M>,
  pick: (module: M) => ComponentType<P>,
): LazyExoticComponent<ComponentType<P>> {
  return lazy(async () => ({ default: pick(await loadPart(load)) }));
}
