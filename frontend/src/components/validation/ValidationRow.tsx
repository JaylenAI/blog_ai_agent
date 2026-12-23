import type { ValidationItem } from "../../types/pipeline";
import { Icons } from "../common/Icons";
import { SectionLinks } from "./SectionLinks";

interface ValidationRowProps {
  item: ValidationItem;
  onSection?: (section: number) => void;
}

/** 검증 항목 한 줄. 통과하지 못한 항목은 무엇이 문제이고 어디인지 함께 보여 준다. */
export function ValidationRow({ item, onSection }: ValidationRowProps) {
  return (
    <div className={`vl-row ${item.passed ? "pass" : "warn"}`}>
      <span className="vl-ico" role="img" aria-label={item.passed ? "통과" : "확인 필요"}>
        {item.passed ? <Icons.Check s={9} w={2.5} /> : "!"}
      </span>
      <span className="vl-name" data-tip={item.item}>
        {item.item}
        {!item.passed && item.message && <span className="vl-msg">{item.message}</span>}
        {!item.passed && <SectionLinks sections={item.sections} onSelect={onSection} />}
      </span>
      <span className="vl-num">{Math.round(item.score * 100)}%</span>
    </div>
  );
}
