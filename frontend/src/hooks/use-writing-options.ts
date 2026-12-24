import { useMemo, useState } from "react";
import { api } from "../api/client";
import { dataOf } from "../api/response";
import { DEBOUNCE } from "../constants/ui";
import type { ArticleLength } from "../types/article";
import type { BlogFormat } from "../types/format";
import { useDebounced } from "./use-debounced";
import { useLoaded, type Loaded } from "./use-loaded";

export interface WritingOptions {
  formats: Loaded<BlogFormat[]>;
  /** 고른 형식. 자동이면 null — 서버가 주제를 읽고 정한다. */
  formatId: string | null;
  setFormatId: (id: string | null) => void;
  /** 이대로 시작하면 쓰일 형식. 자동이면 주제로 짐작한 것이다. */
  expected: BlogFormat | undefined;
  length: ArticleLength;
  setLength: (length: ArticleLength) => void;
  autoGateOne: boolean;
  setAutoGateOne: (auto: boolean) => void;
}

const loadFormats = () => dataOf(api.formats.list());

/** 주제에 어울리는 형식. 짐작일 뿐이라 읽지 못해도 알리지 않는다. */
function useSuggestedFormat(topic: string): string | undefined {
  const settled = useDebounced(topic, DEBOUNCE.FORMAT_SUGGEST_MS);
  const load = useMemo(
    () => (settled ? () => dataOf(api.formats.suggest(settled)) : null),
    [settled],
  );
  const { data } = useLoaded(load);
  return topic ? data?.[0]?.format_id : undefined;
}

/** 글을 시작할 때 고르는 것. 새 글과 아직 쓰지 않은 글이 함께 쓴다. */
export function useWritingOptions(topic: string): WritingOptions {
  const formats = useLoaded(loadFormats);
  const [formatId, setFormatId] = useState<string | null>(null);
  const [length, setLength] = useState<ArticleLength>("standard");
  const [autoGateOne, setAutoGateOne] = useState(false);
  const suggested = useSuggestedFormat(topic.trim());
  const expected = formats.data?.find(({ id }) => id === (formatId ?? suggested));
  return {
    formats,
    formatId,
    setFormatId,
    expected,
    length,
    setLength,
    autoGateOne,
    setAutoGateOne,
  };
}
