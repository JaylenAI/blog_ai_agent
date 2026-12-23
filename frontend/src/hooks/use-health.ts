import { api } from "../api/client";
import { dataOf } from "../api/response";
import type { HealthReport } from "../types/health";
import { useLoaded, type Loaded } from "./use-loaded";

const load = (signal: AbortSignal) => dataOf(api.health.detailed(signal));

/** 글을 만드는 데 필요한 것들의 상태. */
export function useHealth(): Loaded<HealthReport> {
  return useLoaded(load);
}
