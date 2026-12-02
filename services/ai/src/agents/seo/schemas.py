from uuid import UUID
from pydantic import BaseModel, ConfigDict, Field
from ...app.schemas import EvidenceRef
from ..contracts import ArtifactInput, DraftResult, MarketingContext


class SeoPayload(MarketingContext):
    research: ArtifactInput
    finding_index: int = Field(default=0, ge=0, le=2)
    cta: str = Field(min_length=1, max_length=200)
    metrics: ArtifactInput | None = None
    source_article: ArtifactInput | None = None


class SeoSection(BaseModel):
    model_config = ConfigDict(extra="forbid")
    heading: str = Field(min_length=1, max_length=90)
    body: str = Field(min_length=1, max_length=1500)


class SeoDraft(BaseModel):
    """Model-written parts; code renders the Markdown so headings always exist in the body."""
    model_config = ConfigDict(extra="forbid")
    # Above the display limits, which are applied in code: Ollama would stop the model at these while generating.
    title: str = Field(min_length=1, max_length=160)
    meta_description: str = Field(min_length=1, max_length=400)
    sections: list[SeoSection] = Field(min_length=2, max_length=5)


class SeoArticle(DraftResult):
    article_id: UUID
    title: str
    meta_description: str
    primary_keyword: str
    headings: list[str]
    body_markdown: str
    cta: str
    citations: list[EvidenceRef]
    seo_checks: dict[str, bool]


class SeoAuditIssue(BaseModel):
    model_config = ConfigDict(extra="forbid")
    code: str
    severity: str
    field: str
    message: str


class SeoAuditReport(DraftResult):
    audit_id: UUID
    primary_keyword: str
    checks: dict[str, bool]
    issues: list[SeoAuditIssue]
    recommendations: list[str]
    citations: list[EvidenceRef]


class ContentRefreshReport(DraftResult):
    refresh_id: UUID
    primary_keyword: str
    metrics_evaluated: bool
    recommendations: list[str]
    citations: list[EvidenceRef]
