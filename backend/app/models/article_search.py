"""제목과 본문을 찾는 색인. 언제든 글에서 다시 만들 수 있는 값이라 원본이 아니다."""

from sqlalchemy import DDL, ForeignKey, String, event
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base

SEARCH_TABLE = "article_search"

# 본문은 파일에 있으므로 색인만 둔다(contentless). 지우고 고치려면 SQLite 3.43 이상이 필요하다.
CREATE_SEARCH_TABLE = (
    f"CREATE VIRTUAL TABLE {SEARCH_TABLE} USING fts5("
    "words, content='', contentless_delete=1,"
    " tokenize=\"unicode61 remove_diacritics 0 tokenchars '+#'\")"
)
DROP_SEARCH_TABLE = f"DROP TABLE IF EXISTS {SEARCH_TABLE}"


class ArticleSearchState(Base):
    """글마다 무엇을 색인했는지. 지금 글과 다르면 다시 색인한다."""

    __tablename__ = "article_search_state"

    article_id: Mapped[int] = mapped_column(
        ForeignKey("articles.id", ondelete="CASCADE"), primary_key=True
    )
    signature: Mapped[str] = mapped_column(String(120))


event.listen(ArticleSearchState.__table__, "after_create", DDL(CREATE_SEARCH_TABLE))
event.listen(ArticleSearchState.__table__, "before_drop", DDL(DROP_SEARCH_TABLE))
