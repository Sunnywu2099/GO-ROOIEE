"""SQLAlchemy models. Import here so Alembic can discover the full metadata."""

from app.models.audit import AuditLog
from app.models.base import Base
from app.models.blindbox import (
    BlindboxOrder,
    BlindboxOrderStatus,
    BlindboxRarity,
    BlindboxReward,
)
from app.models.events import AnalyticsEvent
from app.models.flags import FeatureFlag
from app.models.ledger import LedgerEntry, LedgerEntryStatus, LedgerEntryType
from app.models.notification import (
    NotificationChannel,
    NotificationOutbox,
    NotificationStatus,
)
from app.models.submission import SUBMISSION_TRANSITIONS, Submission, SubmissionStatus
from app.models.task import TASK_TRANSITIONS, Task, TaskStatus
from app.models.task_participation import (
    PARTICIPATION_TRANSITIONS,
    SUBMITTABLE_STATUSES,
    ParticipationStatus,
    TaskParticipation,
)
from app.models.user import User, UserRole, UserStatus
from app.models.utm import UtmSession
from app.models.verification import ReviewDecision, Verification, VerificationDecision

__all__ = [
    "AnalyticsEvent",
    "AuditLog",
    "BlindboxOrder",
    "BlindboxOrderStatus",
    "BlindboxRarity",
    "BlindboxReward",
    "Base",
    "FeatureFlag",
    "LedgerEntry",
    "LedgerEntryStatus",
    "LedgerEntryType",
    "NotificationChannel",
    "NotificationOutbox",
    "NotificationStatus",
    "SUBMISSION_TRANSITIONS",
    "Submission",
    "SubmissionStatus",
    "TASK_TRANSITIONS",
    "Task",
    "TaskStatus",
    "PARTICIPATION_TRANSITIONS",
    "SUBMITTABLE_STATUSES",
    "ParticipationStatus",
    "TaskParticipation",
    "User",
    "UserRole",
    "UserStatus",
    "UtmSession",
    "ReviewDecision",
    "Verification",
    "VerificationDecision",
]
