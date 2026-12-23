import { deleteArticle } from "../../services/article-actions";
import { articleTitle } from "../../stores/article-store";
import type { Article } from "../../types/article";
import { ConfirmModal } from "./ConfirmModal";
import { Presence } from "./Presence";

/** 글을 지우기 전에 묻는다. 지울 글이 없으면(null) 나오지 않는다. */
export function DeleteArticleDialog({ article, onClose }: { article: Article | null; onClose: () => void }) {
  return (
    <Presence>
      {article && (
        <ConfirmModal
          title="글 삭제"
          message={`「${articleTitle(article)}」 글을 삭제하시겠습니까? 생성된 콘텐츠와 이미지가 모두 삭제됩니다.`}
          confirmLabel="삭제"
          variant="danger"
          onConfirm={() => {
            void deleteArticle(article);
            onClose();
          }}
          onCancel={onClose}
        />
      )}
    </Presence>
  );
}
