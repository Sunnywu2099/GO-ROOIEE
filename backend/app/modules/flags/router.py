"""Routes: /api/v1/admin/feature-flags* and public /health/dependencies."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.errors import ok
from app.db import get_db
from app.models.user import User
from app.modules.admin.router import require_admin
from app.modules.flags import service
from app.schemas.flags import FeatureFlagPatchRequest

router = APIRouter(tags=["flags"])
health_router = APIRouter(tags=["ops"])


@router.get("/admin/feature-flags")
def admin_feature_flags(
    actor: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    return ok({"items": [service.to_item(row) for row in service.list_flags(db)]})


@router.patch("/admin/feature-flags/{key}")
def admin_patch_feature_flag(
    key: str,
    payload: FeatureFlagPatchRequest,
    actor: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    return ok(service.to_item(service.set_flag(db, key, payload.enabled)), "updated")


@health_router.get("/health/dependencies")
def health_dependencies(db: Session = Depends(get_db)) -> dict:
    """Public: third-party readiness without leaking credentials."""
    return ok(service.dependencies(db))
