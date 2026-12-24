# 저장소 맨 위에서 짓는다: docker build -f backend/Dockerfile .
# 양식 문서(docs/style-guide)를 찾을 수 있게 저장소와 같은 모양으로 담는다.

FROM node:22-slim AS tools
# 판을 올릴 때는 여기만 고친다. CLI 는 --safe-mode 를 아는 판이어야 한다.
ARG CLAUDE_CODE_VERSION=2.1.357
# 화면 미리보기의 mermaid(frontend/package.json)와 큰 판을 맞춰야 그림 모양이 같다.
ARG MERMAID_CLI_VERSION=11.17.1
# 브라우저는 아래에서 설치하는 Chromium 하나를 함께 쓴다.
ENV PUPPETEER_SKIP_DOWNLOAD=true
RUN npm install --global --prefix /opt/tools --no-fund --no-audit \
    "@anthropic-ai/claude-code@${CLAUDE_CODE_VERSION}" \
    "@mermaid-js/mermaid-cli@${MERMAID_CLI_VERSION}"

FROM python:3.13-slim AS dependencies
COPY --from=ghcr.io/astral-sh/uv:0.11 /uv /usr/local/bin/uv
WORKDIR /blog/backend
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project --compile-bytecode

FROM python:3.13-slim
RUN apt-get update \
    && apt-get install -y --no-install-recommends chromium fonts-noto-cjk \
    && rm -rf /var/lib/apt/lists/*

COPY --from=tools /usr/local/bin/node /usr/local/bin/node
COPY --from=tools /opt/tools /opt/tools

RUN useradd --create-home blog
WORKDIR /blog/backend
RUN mkdir -p data .sisyphus /home/blog/.claude \
    && chown blog:blog data .sisyphus /home/blog/.claude

COPY --from=dependencies /blog/backend/.venv .venv
COPY docs/style-guide /blog/docs/style-guide
COPY backend/pyproject.toml backend/alembic.ini ./
COPY backend/alembic alembic
COPY backend/app app

USER blog
ENV PATH=/blog/backend/.venv/bin:/opt/tools/bin:$PATH \
    PYTHONUNBUFFERED=1 \
    BACKEND_HOST=0.0.0.0 \
    BROWSER_SANDBOX=false \
    CLAUDE_CONFIG_DIR=/home/blog/.claude \
    DISABLE_AUTOUPDATER=1

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --start-interval=1s \
    CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/v1/health', timeout=5)"]

# DB 스키마는 앱이 뜰 때 올린다(app/db/migrate.py).
CMD ["python", "-m", "app"]
