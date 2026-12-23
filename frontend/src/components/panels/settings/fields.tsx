import { useId, type ReactNode } from "react";
import { ErrorState } from "../../common/ErrorState";
import type { SettingsForm } from "../../../hooks/use-settings-form";

interface FieldProps {
  label: string;
  hint?: string;
}

interface TextFieldProps extends FieldProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
}

export function TextField({ label, hint, value, onChange, ...input }: TextFieldProps) {
  const id = useId();
  return (
    <div className="settings-group">
      <label className="settings-label" htmlFor={id}>{label}</label>
      <input
        id={id}
        className="settings-input"
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        {...input}
      />
      {hint && <span className="settings-hint">{hint}</span>}
    </div>
  );
}

interface NumberFieldProps extends FieldProps {
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
}

export function NumberField({ label, hint, value, onChange, ...input }: NumberFieldProps) {
  const id = useId();
  return (
    <div className="settings-group">
      <label className="settings-label" htmlFor={id}>{label}</label>
      <input
        id={id}
        className="settings-input"
        type="number"
        required
        value={Number.isNaN(value) ? "" : value}
        onChange={(e) => onChange(e.target.valueAsNumber)}
        {...input}
      />
      {hint && <span className="settings-hint">{hint}</span>}
    </div>
  );
}

interface SelectFieldProps<T extends string> extends FieldProps {
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}

export function SelectField<T extends string>({
  label,
  hint,
  value,
  options,
  onChange,
}: SelectFieldProps<T>) {
  const id = useId();
  return (
    <div className="settings-group">
      <label className="settings-label" htmlFor={id}>{label}</label>
      <select
        id={id}
        className="settings-input"
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
      {hint && <span className="settings-hint">{hint}</span>}
    </div>
  );
}

interface CheckFieldProps extends FieldProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function CheckField({ label, hint, checked, onChange }: CheckFieldProps) {
  return (
    <div className="settings-group">
      <label className="settings-label">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        {" "}{label}
      </label>
      {hint && <span className="settings-hint">{hint}</span>}
    </div>
  );
}

interface SettingsFormViewProps<T extends object> {
  form: SettingsForm<T>;
  children: (value: T, change: (patch: Partial<T>) => void) => ReactNode;
}

/** 읽는 중, 읽지 못함, 저장 단추처럼 모든 설정 탭이 같이 쓰는 틀. */
export function SettingsFormView<T extends object>({ form, children }: SettingsFormViewProps<T>) {
  if (form.loadError !== null) {
    return <ErrorState message={`설정을 불러오지 못했습니다: ${form.loadError}`} onRetry={form.reload} />;
  }
  if (!form.value) return <p className="settings-hint" role="status">불러오는 중…</p>;
  return (
    <form
      className="settings-form"
      onSubmit={(e) => {
        e.preventDefault();
        void form.submit();
      }}
    >
      {children(form.value, form.change)}
      <button className="settings-save" type="submit" disabled={form.saving}>
        {form.saving ? "저장 중…" : "저장"}
      </button>
    </form>
  );
}
