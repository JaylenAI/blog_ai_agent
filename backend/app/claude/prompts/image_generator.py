from app.claude.prompts.base import PromptTemplate

SVG_ONLY = """- 스크립트, 외부 이미지, 외부 폰트, 애니메이션을 쓰지 마세요
- 글자의 <, >, & 는 &lt;, &gt;, &amp; 로 적으세요
- 설명 없이 <svg 로 시작해 </svg> 로 끝나는 코드만 출력하세요"""
# 고칠 것이 없는 그림이라는 답
FIGURE_FITS = "UNCHANGED"


class ImageGeneratorPrompt(PromptTemplate):
    def render(self, *, image_type: str, description: str, topic: str) -> str:
        return f"""[CONTEXT]
당신은 기술 블로그 이미지 생성 에이전트입니다.
아래 설명에 맞는 그림 한 장을 SVG 코드로 그려 응답으로 보내세요.

[IMAGE SPEC]
타입: {image_type}
설명: {description}
블로그 주제: {topic}

[STYLE GUIDE — 모든 타입 공통]
- 다크 테마: 첫 요소로 viewBox 전체를 덮는 배경 사각형 (#1a1a2e)
- 포인트 색상: #3b82f6 (파랑), #10b981 (녹색), #f59e0b (노랑), #ef4444 (빨강)
- 텍스트: 한국어 허용, 간결하게, 밝은 색(#e5e7eb), 가장 작은 글자도 14 이상
- 전문적이고 깔끔한 디자인, 글자가 상자나 다른 글자와 겹치지 않게 여백 확보
- xmlns="http://www.w3.org/2000/svg" 와 viewBox 필수 (너비 800 이상)
- 폰트: font-family="'Pretendard', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif"

[TYPE-SPECIFIC RULES]

## svg 타입
- 둥근 모서리, 부드러운 그라디언트 활용
- 화살표, 박스, 아이콘을 조합한 인포그래픽 스타일

## chart 타입
- 막대, 선, 점 그래프를 SVG 로 직접 그림
- 축, 눈금, 단위, 범례, 값 표시를 빠뜨리지 않음
- 막대 길이와 점의 위치는 값에 정확히 비례

## terminal 타입
- 배경: #1e1e1e (둥근 모서리 rx=10)
- 상단 트래픽 라이트: 빨강 #ff5f57, 노랑 #febc2e, 초록 #28c840
- 텍스트: font-family="'SF Mono', 'Fira Code', 'Courier New', monospace"
- 프롬프트: 녹색 $ 기호
- 출력: 흰색 또는 회색 텍스트
- font-size: 14px, line-height: 22px

[IMPORTANT]
{SVG_ONLY}"""


class FigureUpdatePrompt(PromptTemplate):
    """글을 고친 뒤 그 섹션의 그림이 글과 어긋나면 고치게 한다."""

    def render(self, *, svg: str, section: str, request: str) -> str:
        return f"""[CONTEXT]
당신은 기술 블로그의 그림 편집 에이전트입니다.
글을 검수한 사람의 요청으로 섹션 하나를 고쳤습니다. 그 섹션에 든 그림을 고친 글에 맞춥니다.

[CHANGE REQUEST]
{request}

[SECTION (고친 뒤)]
{section}

[FIGURE]
{svg}

[REQUEST]
그림의 이름, 버전, 수치, 순서가 [SECTION] 과 같은지 하나씩 대조하세요.
- 모두 같고 요청이 이 그림을 말하지 않으면 {FIGURE_FITS} 한 단어만 출력하세요
- 어긋난 곳이 있거나 요청이 이 그림을 말하면 그 부분만 고친 그림을 출력하세요
- 나머지 도형, 색, 자리는 그대로 두세요
- [SECTION] 과 요청에 없는 수치를 지어내지 마세요
- 글자가 상자나 다른 글자와 겹치지 않게 하세요

[IMPORTANT]
{SVG_ONLY}"""
