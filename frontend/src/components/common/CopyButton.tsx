import { useState } from "react";
import { useCopied } from "../../hooks/use-copied";
import { Button, IconButton } from "./Button";
import { DoneMark } from "./DoneMark";
import { Icons } from "./Icons";

interface CopyButtonProps {
  /** 복사할 글. 비어 있으면 누를 수 없다. */
  text: string;
  /** 무엇을 복사하는지. 「HTML」 처럼 짧은 이름. */
  name: string;
  /** 단추에 적는 글자. 없으면 그림만 있는 단추가 된다. */
  children?: string;
}

/** 복사하고 그 자리에서 결과를 알린다. */
export function CopyButton({ text, name, children }: CopyButtonProps) {
  const { copied, copy } = useCopied(text, name);
  // 글자가 짧아져도 단추가 줄지 않게 누를 때의 폭을 지킨다.
  const [minWidth, setMinWidth] = useState(0);
  const icon = copied ? <DoneMark s={13} just /> : <Icons.Copy s={13} />;

  return (
    <>
      {children ? (
        <Button
          size="sm"
          icon={icon}
          disabled={!text}
          style={copied ? { minWidth } : undefined}
          onClick={(e) => {
            if (!copied) setMinWidth(e.currentTarget.offsetWidth);
            void copy();
          }}
        >
          {copied ? "복사했습니다" : children}
        </Button>
      ) : (
        <IconButton
          size="xs"
          label={`${name} 복사`}
          tip={copied ? "복사했습니다" : "복사"}
          disabled={!text}
          onClick={() => void copy()}
        >
          {icon}
        </IconButton>
      )}
      <span className="sr-only" role="status">
        {copied && `${name} 복사했습니다`}
      </span>
    </>
  );
}
