import { useCallback } from "react";
import { reasonOf } from "../../../api/errors";
import { errorMessageOf } from "../../../api/http";
import { useToastStore } from "../../../stores/toast-store";
import type { PublishKit, PublishKitDiagram, PublishKitImage } from "../../../types/publish";
import { Button, IconButton } from "../../common/Button";
import { EmptyState } from "../../common/EmptyState";
import { Icons } from "../../common/Icons";
import type { CopyText } from "../copy-text";

type Download = (url: string, name: string) => Promise<void>;

function pngName(name: string): string {
  return `${name.replace(/\.[^.]+$/, "")}.png`;
}

export function ImagesTab({ kit, copyText }: { kit: PublishKit; copyText: CopyText }) {
  const addToast = useToastStore((s) => s.addToast);

  const download = useCallback<Download>(
    async (url, name) => {
      try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(await errorMessageOf(response));
        const link = document.createElement("a");
        link.href = URL.createObjectURL(await response.blob());
        link.download = name;
        link.click();
        URL.revokeObjectURL(link.href);
      } catch (error) {
        addToast({ type: "error", message: `${name} 파일을 내려받지 못했습니다. ${reasonOf(error)}` });
      }
    },
    [addToast],
  );

  if (kit.images.length === 0 && kit.diagrams.length === 0 && !kit.thumbnail_url) {
    return (
      <EmptyState
        icon={<Icons.Eye s={28} w={1} />}
        description="글을 만들 때 그림과 다이어그램을 함께 만듭니다."
      >
        그림이 없습니다
      </EmptyState>
    );
  }

  return (
    <div className="pk-scroll">
      {kit.thumbnail_url && (
        <>
          <div className="pk-images-section-title">썸네일</div>
          <div className="pk-thumbnail-wrap">
            <a href={kit.thumbnail_url} target="_blank" rel="noopener noreferrer">
              <img
                src={kit.thumbnail_url}
                alt="썸네일"
                className="pk-thumbnail-img"
                loading="lazy"
              />
            </a>
            <Button
              size="sm"
              icon={<Icons.ExternalLink s={13} />}
              onClick={() => download(kit.thumbnail_url!, "thumbnail.png")}
            >
              다운로드
            </Button>
          </div>
        </>
      )}

      {kit.images.length > 0 && (
        <>
          <div className="pk-images-section-title">이미지 ({kit.images.length})</div>
          <div className="pk-images-grid">
            {kit.images.map((image) => (
              <ImageCard key={image.name} image={image} download={download} />
            ))}
          </div>
        </>
      )}

      {kit.diagrams.length > 0 && (
        <>
          <div className="pk-images-section-title">다이어그램 ({kit.diagrams.length})</div>
          <div className="pk-diagrams-list">
            {kit.diagrams.map((diagram) => (
              <DiagramCard
                key={diagram.name}
                diagram={diagram}
                download={download}
                copyText={copyText}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function ImageCard({ image, download }: { image: PublishKitImage; download: Download }) {
  return (
    <div className="pk-image-card">
      <a href={image.url} target="_blank" rel="noopener noreferrer" className="pk-image-thumb">
        <img src={image.url} alt={image.name} loading="lazy" />
      </a>
      <div className="pk-image-info">
        <span className="pk-image-name" title={image.name}>
          {image.name}
        </span>
        {image.drawing_url && (
          <Button
            tone="ghost"
            size="xs"
            onClick={() => download(image.drawing_url!, pngName(image.name))}
          >
            PNG
          </Button>
        )}
        <IconButton
          size="xs"
          label={`${image.name} 다운로드`}
          title="다운로드"
          onClick={() => download(image.url, image.name)}
        >
          <Icons.ExternalLink s={12} />
        </IconButton>
      </div>
    </div>
  );
}

function DiagramCard({
  diagram,
  download,
  copyText,
}: {
  diagram: PublishKitDiagram;
  download: Download;
  copyText: CopyText;
}) {
  return (
    <div className="pk-diagram-card">
      <div className="pk-diagram-header">
        <span>{diagram.name}</span>
        {diagram.drawing_url && (
          <Button
            tone="ghost"
            size="xs"
            onClick={() => download(diagram.drawing_url!, pngName(diagram.name))}
          >
            PNG
          </Button>
        )}
        <IconButton
          size="xs"
          label={`${diagram.name} Mermaid 코드 복사`}
          title="Mermaid 코드 복사"
          onClick={() => copyText(diagram.content, diagram.name)}
        >
          <Icons.Share s={12} />
        </IconButton>
      </div>
      {diagram.drawing_url ? (
        <img
          className="pk-diagram-image"
          src={diagram.drawing_url}
          alt={diagram.name}
          loading="lazy"
        />
      ) : (
        <pre className="pk-diagram-code">{diagram.content}</pre>
      )}
    </div>
  );
}
