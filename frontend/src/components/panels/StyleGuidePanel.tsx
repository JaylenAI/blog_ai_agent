import { useCallback, useEffect, useState } from "react";
import { api } from "../../api/client";
import { reasonOf } from "../../api/errors";
import { LoadingSpinner } from "../common/LoadingSpinner";
import { ErrorState } from "../common/ErrorState";

export function StyleGuidePanel() {
  const [content, setContent] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<string | null>(null);

  const fetchGuide = useCallback(() => {
    setLoading(true);
    setFailure(null);
    api.settings
      .getStyleGuide()
      .then((text) => setContent(text))
      .catch((err: unknown) => setFailure(reasonOf(err)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchGuide();
  }, [fetchGuide]);

  if (loading) return <LoadingSpinner message="스타일 가이드 불러오는 중..." />;
  if (failure) return <ErrorState message={failure} onRetry={fetchGuide} />;

  return <pre className="sb-panel-pre">{content}</pre>;
}
