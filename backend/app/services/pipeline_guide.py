"""글이 어떤 자료와 기준으로 만들어지는지. 실제로 쓰는 목록을 그대로 모아 화면에 알린다."""

from app.claude.prompts.validator import CLAUDE_VALIDATION_ITEMS
from app.config import settings
from app.formats import get_format_registry
from app.formats.registry import DEFAULT_FORMAT
from app.models.validation import ValidationCategory
from app.pipeline.gates.publish_checklist import PUBLISH_CHECKLIST
from app.pipeline.rules import rule_items
from app.pipeline.sources import RESEARCH_SOURCES
from app.schemas.pipeline import CheckItem, PipelineGuide, PublishCheckItem, ResearchSourceInfo


def pipeline_guide() -> PipelineGuide:
    spec = get_format_registry().get(DEFAULT_FORMAT)
    rules = rule_items(spec, spec.plan())
    return PipelineGuide(
        sources=[ResearchSourceInfo.model_validate(source) for source in RESEARCH_SOURCES],
        min_references=settings.min_references,
        checks=[
            *(
                CheckItem(category=ValidationCategory(category), item=item, by="rule")
                for category, item in rules
            ),
            *(
                CheckItem(category=ValidationCategory(category), item=item, by="model")
                for category, item in CLAUDE_VALIDATION_ITEMS
            ),
        ],
        publish_checklist=[PublishCheckItem.model_validate(check) for check in PUBLISH_CHECKLIST],
    )
