import { Icons } from "./Icons";

/** 끝났다는 체크. 방금 끝났으면(useJustDone) 선이 그려진다. */
export function DoneMark({ s, just }: { s: number; just: boolean }) {
  return (
    <span className="done-mark" data-just={just || undefined}>
      <Icons.Check s={s} w={2.5} />
    </span>
  );
}
