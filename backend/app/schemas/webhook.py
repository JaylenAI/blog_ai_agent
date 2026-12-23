from pydantic import BaseModel, ConfigDict, Field, HttpUrl

from app.models.webhook import NAME_MAX_LENGTH, WebhookEvent


class WebhookCreate(BaseModel):
    url: HttpUrl
    events: list[WebhookEvent] = Field(default_factory=lambda: list(WebhookEvent), min_length=1)
    name: str = Field(default="", max_length=NAME_MAX_LENGTH)
    active: bool = True


class WebhookResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    url: str
    events: list[str]
    name: str
    active: bool
