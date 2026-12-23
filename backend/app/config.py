from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

REPOSITORY = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    backend_host: str = "127.0.0.1"
    backend_port: int = 8000
    frontend_port: int = 5173

    database_url: str = "sqlite+aiosqlite:///./data/blog.db"
    database_backups: int = 5

    claude_code_path: str = "claude"
    # 로그인이 풀렸을 때 화면이 알려 주는 명령. 컨테이너 안에서는 부르는 법이 다르다.
    claude_login_command: str = "claude auth login"
    # 글 · 자료 조사 · 그림을 모두 합쳐 한꺼번에 띄우는 CLI 수. 하나가 수백 MB 를 쓴다.
    max_claude_processes: int = 4

    tistory_blog_url: str = ""
    blog_author: str = "Jaylen H."
    blog_name: str = "AI의 정석"
    blog_timezone: str = "Asia/Seoul"

    obsidian_vault_path: str = ""

    sisyphus_dir: str = ".sisyphus"
    # 글 하나에 남겨 두는 고치기 전 본문의 수. 넘으면 오래된 것부터 지운다.
    max_article_versions: int = Field(default=10, ge=1)
    data_dir: Path = Path("data")
    style_guide_path: Path = REPOSITORY / "docs" / "style-guide" / "blog-style.md"

    log_level: str = "INFO"
    log_format: str = "text"

    stage_timeout: int = 600
    router_timeout: int = 120
    researcher_timeout: int = 300
    outliner_timeout: int = 180
    generator_timeout: int = 1800
    # 평가 한 번이 다시 묻는 것까지 이 안에 끝나야 한다.
    validator_timeout: int = 600
    publisher_timeout: int = 300

    # 한꺼번에 쓰는 글 수. 나머지는 차례를 기다린다.
    max_concurrent_runs: int = 1
    # 이 시간(초) 안에 새로 시작할 수 있는 실행 수. 잘못된 반복 호출만 막는 값이라 넉넉하다.
    start_window_seconds: int = 60
    max_starts_per_window: int = 20
    # 조용한 동안에도 연결이 살아 있음을 알리는 간격(초). 화면은 이 신호가 끊기면 다시 잇는다.
    sse_ping_seconds: int = 5
    min_references: int = 8

    oracle_threshold_chars: int = 10000
    validation_pass_score: float = 0.7
    # 통과한 항목의 비율이 이보다 낮으면 걸린 섹션을 고쳐 쓰고 다시 검증한다.
    rewrite_below_score: float = 0.95
    max_rewrites: int = 2
    slop_can_do_threshold: int = 5
    slop_emphasis_threshold: int = 3
    slop_superlatives_threshold: int = 2
    tell_word_threshold: int = 4
    sentence_length_min: int = 15
    sentence_length_max: int = 80
    keyword_density_min: float = 0.005
    keyword_density_max: float = 0.025
    burstiness_min_std: float = 8.0

    # 상태 점검이 CLI 와 블로그의 답을 기다리는 시간(초).
    health_timeout: int = 10

    webhook_timeout: int = 10
    # 같은 PC 나 사내망의 n8n 등으로 보낼 때만 켠다.
    webhook_allow_private: bool = False

    image_generation_enabled: bool = True
    image_generation_timeout: int = 120
    max_images_per_article: int = 4

    # 배경을 비우면 흰 스킨에서 글자가 보이지 않는다. 다른 그림과 같은 바탕을 깐다.
    diagram_theme: str = "dark"
    diagram_background: str = "#1a1a2e"
    diagram_width: int = 1200
    diagram_padding: int = 32
    # 본문 폭(약 760px)에서 그림 속 글자가 본문 글자와 비슷한 크기로 보이는 배율.
    diagram_max_scale: float = 1.6
    diagram_timeout: int = 30
    mermaid_cli_path: str = "mmdc"
    # 썸네일을 찍는 Chrome. 비우면 설치된 것을 찾는다.
    browser_path: str = ""
    browser_sandbox: bool = True
    browser_timeout: int = 30
    drawing_max_bytes: int = 5 * 1024 * 1024

    @property
    def sisyphus_path(self) -> Path:
        return Path(self.sisyphus_dir)


settings = Settings()
