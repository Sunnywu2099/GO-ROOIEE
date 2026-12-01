"""initial users + tasks (Sprint1)

Revision ID: 0001
Revises:
Create Date: 2026-12-28
"""

import sqlalchemy as sa
from alembic import op

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None

# BIGSERIAL on PostgreSQL, INTEGER on SQLite (autoincrement support).
BigIntPK = sa.BigInteger().with_variant(sa.Integer, "sqlite")
BigIntFK = sa.BigInteger().with_variant(sa.Integer, "sqlite")

USER_STATUS = sa.Enum(
    "pending_verification", "active", "suspended", "anonymized",
    native_enum=False, length=32, name="user_status",
)
USER_ROLE = sa.Enum(
    "user", "reviewer", "admin", native_enum=False, length=16, name="user_role",
)
TASK_STATUS = sa.Enum(
    "draft", "pending_review", "open", "in_progress", "completed", "rejected", "cancelled",
    native_enum=False, length=32, name="task_status",
)


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", BigIntPK, primary_key=True, autoincrement=True),
        sa.Column("email", sa.String(255), nullable=False),
        sa.Column("password_hash", sa.String(72), nullable=False),
        sa.Column("display_name", sa.String(80), nullable=True),
        sa.Column("status", USER_STATUS, nullable=False, server_default="pending_verification"),
        sa.Column("role", USER_ROLE, nullable=False, server_default="user"),
        sa.Column("email_verified_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("registration_ip", sa.String(64), nullable=True),
        sa.Column("registration_country", sa.String(2), nullable=True),
        sa.Column("last_login_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("utm_session_id", sa.String(36), nullable=True),
        sa.Column("email_verification_sent_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("version", sa.Integer, nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_users_email", "users", ["email"], unique=True)
    op.create_index("ix_users_status", "users", ["status"])
    op.create_index("ix_users_deleted_at", "users", ["deleted_at"])
    op.create_index("ix_users_utm_session_id", "users", ["utm_session_id"])

    op.create_table(
        "tasks",
        sa.Column("id", BigIntPK, primary_key=True, autoincrement=True),
        sa.Column("creator_id", BigIntFK, sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("description", sa.Text, nullable=False),
        sa.Column("location_name", sa.String(255), nullable=True),
        sa.Column("lat", sa.Float, nullable=False),
        sa.Column("lng", sa.Float, nullable=False),
        sa.Column("reward_points", sa.Integer, nullable=False),
        sa.Column("status", TASK_STATUS, nullable=False, server_default="pending_review"),
        sa.Column("deadline_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("accept_count", sa.Integer, nullable=False, server_default="0"),
        sa.Column("max_acceptants", sa.Integer, nullable=False, server_default="1"),
        sa.Column("featured", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("version", sa.Integer, nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "accept_count >= 0 AND accept_count <= max_acceptants", name="ck_tasks_accept"
        ),
    )
    op.create_index("ix_tasks_creator_id", "tasks", ["creator_id"])
    op.create_index("ix_tasks_status", "tasks", ["status"])
    op.create_index("ix_tasks_deadline_at", "tasks", ["deadline_at"])
    op.create_index("ix_tasks_deleted_at", "tasks", ["deleted_at"])


def downgrade() -> None:
    op.drop_table("tasks")
    op.drop_table("users")
