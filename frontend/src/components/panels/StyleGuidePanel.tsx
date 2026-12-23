import { api } from "../../api/client";
import { useLoaded } from "../../hooks/use-loaded";
import { LoadedView } from "../common/LoadedView";

export function StyleGuidePanel() {
  return (
    <LoadedView loaded={useLoaded(api.settings.getStyleGuide)} what="글쓰기 규칙을">
      {(guide) => <pre className="sb-panel-pre">{guide}</pre>}
    </LoadedView>
  );
}
