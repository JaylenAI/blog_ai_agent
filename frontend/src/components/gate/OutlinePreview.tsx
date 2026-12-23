import { outlineOf } from "../../services/pipeline/run-state";
import { useActiveRun } from "../../stores/pipeline-store";
import { Badge } from "../common/Badge";
import { EmptyState } from "../common/EmptyState";
import { Stat, StatGrid } from "../common/Stat";

export function OutlinePreview() {
  const data = outlineOf(useActiveRun());
  const outline = data?.sections ?? [];

  if (outline.length === 0) return <EmptyState>아웃라인 데이터가 없습니다</EmptyState>;

  return (
    <>
      <StatGrid>
        <Stat label="섹션" value={`${outline.length}개`} />
        <Stat label="예상 분량" value={`${(data?.totalWords ?? 0).toLocaleString()}자`} />
      </StatGrid>

      <div className="outline-list">
        {outline.map((s) => (
          <div key={s.section_number} className="outline-item">
            <div className="outline-num">{s.section_number}.</div>
            <div>
              <div className="outline-h2">{s.heading}</div>
              {s.key_points.length > 0 && (
                <div className="outline-key">
                  {s.key_points.length <= 3
                    ? s.key_points.join(" · ")
                    : `${s.key_points.slice(0, 3).join(" · ")} 외 ${s.key_points.length - 3}건`}
                </div>
              )}
            </div>
            <div className="outline-tags">
              {s.images?.map((img, j) => (
                <Badge key={`img-${j}`} tone={img.type === "mmd" ? "accent" : "neutral"}>
                  {img.type.toUpperCase()}
                </Badge>
              ))}
              {s.estimated_words !== undefined && (
                <Badge>{s.estimated_words.toLocaleString()}자</Badge>
              )}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
