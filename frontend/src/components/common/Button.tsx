import type { ComponentProps, ReactNode } from "react";
import { classNames } from "../../services/class-names";

interface ButtonLook {
  /** 얼마나 눈에 띄는지. 한 자리에 primary 는 하나만 둔다. */
  tone?: "primary" | "subtle" | "ghost" | "link";
  /** 뜻이 있는 색. 되돌릴 수 없는 일은 danger 로 알린다. */
  mood?: "accent" | "danger";
  size?: "md" | "sm" | "xs";
}

interface ButtonProps extends ButtonLook, ComponentProps<"button"> {
  icon?: ReactNode;
  /** 맡긴 일이 끝나지 않았다. 다시 누를 수 없고 도는 표시가 보인다. */
  busy?: boolean;
  /** 이름만으로 알 수 없는 것. 머물면 보인다. */
  tip?: string;
}

/** 글자가 있는 모든 단추. */
export function Button({
  tone = "subtle",
  mood,
  size = "md",
  icon,
  busy = false,
  tip,
  disabled,
  className,
  children,
  ...button
}: ButtonProps) {
  return (
    <button
      type="button"
      data-tip={tip}
      aria-description={tip}
      {...button}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={classNames("btn", tone, mood, size, className)}
    >
      {busy ? <span className="btn-spin" /> : icon}
      {children}
    </button>
  );
}

interface IconButtonProps extends Omit<ButtonLook, "tone">, ComponentProps<"button"> {
  /** 화면에 글자가 없으므로 무엇을 하는 단추인지 꼭 적는다. */
  label: string;
  /** 이름보다 짧은 설명. */
  tip?: string;
}

/** 그림만 있는 단추. 올려 두면 이름이 보인다. */
export function IconButton({ label, tip = label, mood, size = "sm", className, ...button }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      data-tip={tip}
      {...button}
      className={classNames("btn ghost square", mood, size, className)}
    />
  );
}
