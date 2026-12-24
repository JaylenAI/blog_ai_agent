import type { ReactNode } from "react";
import type { SettingsForm } from "../../../hooks/use-settings-form";
import { Button } from "../../common/Button";
import { DoneMark } from "../../common/DoneMark";
import { ErrorState } from "../../common/ErrorState";

interface SettingsFormViewProps<T extends object> {
  form: SettingsForm<T>;
  children: (value: T, change: (patch: Partial<T>) => void) => ReactNode;
}

/** 읽는 중, 읽지 못함, 저장 단추처럼 모든 설정 탭이 같이 쓰는 틀. */
export function SettingsFormView<T extends object>({ form, children }: SettingsFormViewProps<T>) {
  if (form.loadError !== null) {
    return <ErrorState message={`설정을 불러오지 못했습니다: ${form.loadError}`} onRetry={form.reload} />;
  }
  if (!form.value) return <p className="field-hint" role="status">불러오는 중…</p>;
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        void form.submit();
      }}
    >
      {children(form.value, form.change)}
      <div className="form-foot">
        <Button
          tone="primary"
          type="submit"
          busy={form.saving}
          icon={form.saved && <DoneMark s={13} just />}
        >
          저장
        </Button>
        <span className="field-hint" role="status">
          {form.saved && "저장했습니다"}
        </span>
      </div>
    </form>
  );
}
