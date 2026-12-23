import { useState } from "react";
import { api } from "../../api/client";

const IMAGE_FOLDER = "images/";

interface MarkdownImageProps {
  src: string;
  alt: string;
  articleId?: number;
}

function resolve(src: string, articleId?: number): string {
  if (!articleId || !src.startsWith(IMAGE_FOLDER)) return src;
  return api.articles.imageUrl(articleId, src.slice(IMAGE_FOLDER.length));
}

/** 본문 속 그림. 파일이 없으면 깨진 그림 대신 무엇이 빠졌는지 적는다. */
export function MarkdownImage({ src, alt, articleId }: MarkdownImageProps) {
  const [missing, setMissing] = useState<string | null>(null);
  if (missing === src) {
    return (
      <span className="md-missing" role="note">
        그림을 불러오지 못했습니다 · {alt || src}
      </span>
    );
  }
  return (
    <img
      className="md-image"
      src={resolve(src, articleId)}
      alt={alt}
      loading="lazy"
      onError={() => setMissing(src)}
    />
  );
}
