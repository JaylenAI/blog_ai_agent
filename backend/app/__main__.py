"""uv run python -m app 으로 서버를 띄운다."""

import argparse

from app.server import serve


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m app", description="Blog AI Agent 서버")
    parser.add_argument(
        "--reload", action="store_true", help="코드를 고치면 다시 띄운다. 도는 실행은 멈춘다"
    )
    serve(reload=parser.parse_args().reload)


if __name__ == "__main__":
    main()
