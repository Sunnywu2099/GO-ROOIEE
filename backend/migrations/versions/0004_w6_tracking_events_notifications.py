"""W6: utm attribution + analytics events + notification outbox + flags

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-02

Expand-only: four new tables, their indexes / unique constraints and the six
default feature flags. No existing table or column is altered, so W3-W5 data
and the 92 existing tests are untouched. SQLite stays portable; PostgreSQL-
specific DDL is kept as inline comments for the production migration review.
"""

import sqlalchemy as sa
from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None

BigIntPK = sa.BigInteger().with_variant(sa.Integer, "sqlite")
BigIntFK = sa.BigInteger().with_variant(sa.Integer, "sqlite")

NOTIFICATION_CHANNEL = sa.Enum(
    "email", "push", native_enum=False, length=16, name="notification_channel",
)
NOTIFICATION_STATUS = sa.Enum(
    "pending", "sent", "degraded", "failed",
    native_enum=False, length=16, name="notification_status",
)

DEFAULT_FLAGS = (
    {"key": "vision_enabled", "enabled": False, "description": "AWS Vision / Rekognition image checks"},
    {"key": "sendgrid_enabled", "enabled": False, "description": "SendGrid transactional email"},
    {"key": "s3_enabled", "enabled": False, "description": "S3 object storage and presigned uploads"},
    {"key": "maps_enabled", "enabled": False, "description": "Google Maps / geocoding"},
    {"key": "fcm_enabled", "enabled": False, "description": "Firebase Cloud Messaging push"},
    {"key": "posthog_enabled", "enabled": True, "description": "Local analytics_events sink (PostHog-compatible)"},
)


def upgrade() -> None:
    # --- utm_sessions ------------------------------------------------------
    # PostgreSQL: ip INET; partial index on user_id WHERE user_id IS NOT NULL;
    #             users.utm_session_id gets fk_users_utm_session -> session_id.
    op.create_table(
        "utm_sessions",
        sa.Column("id", BigIntPK, primary_key=True, autoincrement=True),
        sa.Column("session_id", sa.String(36), nullable=False),
        sa.Column("utm_source", sa.String(100), nullable=True),
        sa.Column("utm_medium", sa.String(100), nullable=True),
        sa.Column("utm_campaign", sa.String(150), nullable=True),
        sa.Column("utm_term", sa.String(150), nullable=True),
        sa.Column("utm_content", sa.String(150), nullable=True),
        sa.Column("landing_path", sa.String(500), nullable=True),
        sa.Column("ip", sa.String(64), nullable=True),
        sa.Column("user_agent", sa.Text, nullable=True),
        sa.Column("consent_given", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column(
            "user_id", BigIntFK,
            sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True,
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("session_id", name="uq_utm_sessions_sid"),
    )
    op.create_index("ix_utm_sessions_session_id", "utm_sessions", ["session_id"], unique=True)
    op.create_index("ix_utm_sessions_user_id", "utm_sessions", ["user_id"])
    op.create_index("ix_utm_sessions_campaign", "utm_sessions", ["utm_campaign"])
    op.create_index("ix_utm_sessions_campaign_created", "utm_sessions", ["utm_campaign", "created_at"])

    # --- analytics_events (append-only) ------------------------------------
    # PostgreSQL: properties JSONB + GIN index on properties; monthly RANGE
    #             partitions on created_at once event volume justifies it.
    op.create_table(
        "analytics_events",
        sa.Column("id", BigIntPK, primary_key=True, autoincrement=True),
        sa.Column("event_name", sa.String(64), nullable=False),
        sa.Column("session_id", sa.String(36), nullable=True),
        sa.Column("user_id", BigIntFK, nullable=True),
        sa.Column("properties", sa.JSON, nullable=True),
        sa.Column("request_id", sa.String(96), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_analytics_events_event_name", "analytics_events", ["event_name"])
    op.create_index("ix_analytics_events_session_id", "analytics_events", ["session_id"])
    op.create_index("ix_analytics_events_user_id", "analytics_events", ["user_id"])
    op.create_index("ix_analytics_events_request_id", "analytics_events", ["request_id"])
    op.create_index("ix_analytics_events_created_at", "analytics_events", ["created_at"])

    # --- notification_outbox -----------------------------------------------
    # PostgreSQL: payload JSONB; a background worker claims pending rows with
    #             FOR UPDATE SKIP LOCKED. W6 intentionally ships no worker.
    op.create_table(
        "notification_outbox",
        sa.Column("id", BigIntPK, primary_key=True, autoincrement=True),
        sa.Column("channel", NOTIFICATION_CHANNEL, nullable=False),
        sa.Column("template", sa.String(120), nullable=False),
        sa.Column("recipient", sa.String(255), nullable=False),
        sa.Column("payload", sa.JSON, nullable=True),
        sa.Column("status", NOTIFICATION_STATUS, nullable=False, server_default="pending"),
        sa.Column("provider", sa.String(32), nullable=False, server_default="local"),
        sa.Column("attempt_count", sa.Integer, nullable=False, server_default="0"),
        sa.Column("error", sa.Text, nullable=True),
        sa.Column("sent_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_notification_outbox_channel", "notification_outbox", ["channel"])
    op.create_index("ix_notification_outbox_status", "notification_outbox", ["status"])
    op.create_index("ix_notification_outbox_created_at", "notification_outbox", ["created_at"])

    # --- feature_flags + default seed --------------------------------------
    op.create_table(
        "feature_flags",
        sa.Column("id", BigIntPK, primary_key=True, autoincrement=True),
        sa.Column("key", sa.String(64), nullable=False),
        sa.Column("enabled", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column("description", sa.String(255), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("key", name="uq_feature_flags_key"),
    )
    op.create_index("ix_feature_flags_key", "feature_flags", ["key"], unique=True)
    op.create_index("ix_feature_flags_enabled", "feature_flags", ["enabled"])

    flags_table = sa.table(
        "feature_flags",
        sa.column("key", sa.String(64)),
        sa.column("enabled", sa.Boolean),
        sa.column("description", sa.String(255)),
    )
    op.bulk_insert(flags_table, [dict(row) for row in DEFAULT_FLAGS])


def downgrade() -> None:
    op.drop_table("feature_flags")
    op.drop_table("notification_outbox")
    op.drop_table("analytics_events")
    op.drop_table("utm_sessions")
