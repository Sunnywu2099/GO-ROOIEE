"""Ledger request/response schemas (01 §2.5)."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict

from app.models.ledger import LedgerEntryStatus, LedgerEntryType


class LedgerPostRequest(BaseModel):
    """Internal accounting payload (verification/blindbox/admin only)."""

    user_id: int
    entry_type: Literal[
        "earn_task", "spend_blindbox", "freeze", "unfreeze",
        "reverse", "admin_adjust", "gdpr_reversal",
    ]
    amount: int
    reference_type: Literal["submission", "blindbox", "gdpr", "admin", "ledger"]
    reference_id: int
    memo: str | None = None


class ReverseRequest(BaseModel):
    reason: Literal["gdpr_delete", "admin_correction"]


class LedgerEntryItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    entry_type: LedgerEntryType
    amount: int
    balance_after: int
    status: LedgerEntryStatus
    reference: str
    memo: str | None = None
    created_at: datetime


class BalanceData(BaseModel):
    available_points: int
    frozen_points: int
    total_points: int


class PageMeta(BaseModel):
    page: int
    pageSize: int
    total: int
    totalPages: int


class EntriesData(BaseModel):
    items: list[LedgerEntryItem]
    pageMeta: PageMeta


class ReconcileData(BaseModel):
    ledger_sum: int
    materialized_balance_sum: int
    difference: int
    checked_at: datetime
    available_ledger_sum: int | None = None
    available_balance_sum: int | None = None
