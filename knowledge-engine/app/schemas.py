"""请求体校验。字段名用 camelCase，与 Next.js 侧 _shared/types.ts 对齐。"""

from typing import Literal

from pydantic import BaseModel, Field, model_validator

MAX_TITLE_CHARS = 120
MAX_CONTENT_CHARS = 200_000
MAX_ASSETS = 20


class SourceIn(BaseModel):
    url: str = Field(min_length=1, max_length=2000)
    title: str = Field(default="", max_length=500)


class AssetIn(BaseModel):
    kind: Literal["image", "document"]
    fileName: str = Field(min_length=1, max_length=200)
    mediaType: str = Field(min_length=1, max_length=100)
    description: str = Field(default="", max_length=4000)


class EntryIn(BaseModel):
    title: str = Field(min_length=1, max_length=MAX_TITLE_CHARS)
    content: str = Field(default="", max_length=MAX_CONTENT_CHARS)
    question: str = Field(default="", max_length=MAX_CONTENT_CHARS)
    sources: list[SourceIn] = Field(default_factory=list, max_length=100)
    chatId: str = Field(min_length=1, max_length=100, pattern=r"^[A-Za-z0-9_-]+$")
    messageId: str = Field(min_length=1, max_length=100)
    assets: list[AssetIn] = Field(default_factory=list, max_length=MAX_ASSETS)
    # 条目在知识库里改过时，必须显式确认才覆盖
    overwrite: bool = False


class EntryPatchIn(BaseModel):
    """修改条目：标题和正文至少给一个；正文可以为空字符串，是否允许由条目有没有附件决定。"""

    title: str | None = Field(default=None, min_length=1, max_length=MAX_TITLE_CHARS)
    content: str | None = Field(default=None, max_length=MAX_CONTENT_CHARS)

    @model_validator(mode="after")
    def _require_field(self) -> "EntryPatchIn":
        if self.title is None and self.content is None:
            raise ValueError("title 和 content 至少给一个")
        return self


class SearchIn(BaseModel):
    query: str = Field(min_length=1, max_length=500)
    topK: int = Field(default=20, ge=1, le=50)
