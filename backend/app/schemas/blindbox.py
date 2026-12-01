"""Blindbox schemas (01 §2.6)."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.models.blindbox import BlindboxRarity


class OpenBoxRequest(BaseModel):
    tier: Literal["standard", "premium"]


class RewardItem(BaseModel):
    reward_code: str
    name: str
    rarity: BlindboxRarity
    probability: float
    cost_points: int


class CatalogData(BaseModel):
    items: list[RewardItem]
    costs: dict[str, int] = Field(description="tier -> cost_points")


class ProgressData(BaseModel):
    available_points: int
    next_tier_points: int
    progress_percent: float
    monthly_opened: int


class OpenResult(BaseModel):
    order_id: int
    reward_code: str
    rarity: str
    cost_points: int
    ledger_entry_id: int


class OrderItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    tier: str
    reward_code: str
    rarity: BlindboxRarity
    cost_points: int
    ledger_entry_id: int | None = None
    status: str
    created_at: datetime


class PageMeta(BaseModel):
    page: int
    pageSize: int
    total: int
    totalPages: int


class OrdersData(BaseModel):
    items: list[OrderItem]
    pageMeta: PageMeta


class RewardConfigRequest(BaseModel):
    reward_code: str
    name: str
    rarity: Literal["common", "rare", "epic", "legendary"]
    probability: float = Field(ge=0, le=1)
    cost_points: int = Field(gt=0)
