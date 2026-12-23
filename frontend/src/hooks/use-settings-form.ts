import { useCallback, useEffect, useState } from "react";
import { useToastStore } from "../stores/toast-store";
import type { ApiResponse } from "../types/article";

interface SettingsSource<T> {
  /** 알림에 쓰는 이름. 예: "Obsidian 설정" */
  label: string;
  load: () => Promise<ApiResponse<T>>;
  save: (value: T) => Promise<ApiResponse<T>>;
  onSaved?: (value: T) => void;
}

export interface SettingsForm<T> {
  value: T | null;
  /** 읽지 못한 이유. 값이 없는 것과 읽지 못한 것은 다르다. */
  loadError: string | null;
  saving: boolean;
  change: (patch: Partial<T>) => void;
  submit: () => Promise<void>;
  reload: () => void;
}

function reasonOf(err: unknown): string {
  return err instanceof Error ? err.message : "알 수 없는 오류";
}

function dataOf<T>(res: ApiResponse<T>): T {
  if (!res.success || res.data === undefined) throw new Error(res.error ?? "빈 응답");
  return res.data;
}

/** 설정 한 묶음을 읽고 고치고 저장한다. source 는 모듈 상수여야 한다. */
export function useSettingsForm<T extends object>(source: SettingsSource<T>): SettingsForm<T> {
  const [value, setValue] = useState<T | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const addToast = useToastStore((s) => s.addToast);

  useEffect(() => {
    let current = true;
    setLoadError(null);
    source
      .load()
      .then((res) => {
        if (current) setValue(dataOf(res));
      })
      .catch((err: unknown) => {
        if (current) setLoadError(reasonOf(err));
      });
    return () => {
      current = false;
    };
  }, [source, attempt]);

  const change = useCallback((patch: Partial<T>) => {
    setValue((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const submit = useCallback(async () => {
    if (!value) return;
    setSaving(true);
    try {
      const saved = dataOf(await source.save(value));
      setValue(saved);
      source.onSaved?.(saved);
      addToast({ type: "success", message: `${source.label} 저장을 마쳤습니다` });
    } catch (err) {
      addToast({ type: "error", message: `${source.label} 저장 실패: ${reasonOf(err)}` });
    } finally {
      setSaving(false);
    }
  }, [source, value, addToast]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  return { value, loadError, saving, change, submit, reload };
}
