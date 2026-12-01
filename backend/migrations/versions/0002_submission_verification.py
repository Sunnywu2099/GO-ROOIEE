"""submissions + verifications (W4 anti-fraud)

Revision ID: 0002
Revises: 0001
Create Date: 2027-01-06

Maps 01 §3.2 DDL. PostgreSQL production replaces gps_lat/lng and
exif_gps_lat/lng with geography(Point,4326) + GIST (see geo.py TODO / TD-5);
this revision stays portable so SQLite smoke tests share the same schema.
"""

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None

BigIntPK = sa.BigInteger().with_variant(sa.Integer, "sqlite")
BigIntFK = sa.BigInteger().with_variant(sa.Integer, "sqlite")

SUBMISSION_STATUS = sa.Enum(
    "uploading", "submitted", "verifying", "pending_review", "under_review",
    "approved", "rejected", "resubmit_allowed",
    native_enum=False, length=32, name="submission_status",
)
VERIFICATION_DECISION = sa.Enum(
    "auto_approve", "manual", "reject",
    native_enum=False, length=32, name="verification_decision",
)
REVIEW_DECISION = sa.Enum(
    "approve", "reject", native_enum=False, length=16, name="review_decision",
)


def upgrade() -> None:
    op.create_table(
        "submissions",
        sa.Column("id", BigIntPK, primary_key=True, autoincrement=True),
        sa.Column("task_id", BigIntFK, sa.ForeignKey("tasks.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("user_id", BigIntFK, sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("attempt", sa.Integer, nullable=False, server_default="1"),
        sa.Column("object_key", sa.String(512), nullable=False),
        sa.Column("gps_lat", sa.Float, nullable=False),
        sa.Column("gps_lng", sa.Float, nullable=False),
        sa.Column("gps_accuracy", sa.Float, nullable=True),
        sa.Column("text_content", sa.Text, nullable=False),
        sa.Column("client_submitted_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("server_received_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("task_accepted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("submit_ip", sa.String(64), nullable=True),
        sa.Column("device_signals", sa.JSON, nullable=False, server_default="{}"),
        sa.Column("exif_gps_lat", sa.Float, nullable=True),
        sa.Column("exif_gps_lng", sa.Float, nullable=True),
        sa.Column("exif_captured_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("phash", sa.String(16), nullable=True),
        sa.Column("status", SUBMISSION_STATUS, nullable=False, server_default="verifying"),
        sa.Column("version", sa.Integer, nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("attempt BETWEEN 1 AND 2", name="ck_submission_attempt"),
        sa.UniqueConstraint("task_id", "user_id", "attempt", name="uq_submission_attempt"),
    )
    op.create_index("ix_submissions_task_id", "submissions", ["task_id"])
    op.create_index("ix_submissions_user_id", "submissions", ["user_id"])
    op.create_index("ix_submissions_phash", "submissions", ["phash"])
    op.create_index("ix_submissions_status", "submissions", ["status"])
    op.create_index("ix_submissions_deleted_at", "submissions", ["deleted_at"])

    op.create_table(
        "verifications",
        sa.Column("id", BigIntPK, primary_key=True, autoincrement=True),
        sa.Column("submission_id", BigIntFK, sa.ForeignKey("submissions.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("score_l1_mock_gps", sa.SmallInteger, nullable=False, server_default="0"),
        sa.Column("score_l2_distance", sa.SmallInteger, nullable=False, server_default="0"),
        sa.Column("score_l3_exif", sa.SmallInteger, nullable=False, server_default="0"),
        sa.Column("score_l4_ip_country", sa.SmallInteger, nullable=False, server_default="0"),
        sa.Column("score_l5_time_window", sa.SmallInteger, nullable=False, server_default="0"),
        sa.Column("score_l6_speed", sa.SmallInteger, nullable=False, server_default="0"),
        sa.Column("score_l7_phash", sa.SmallInteger, nullable=False, server_default="0"),
        sa.Column("total_score", sa.SmallInteger, nullable=False, server_default="0"),
        sa.Column("decision", VERIFICATION_DECISION, nullable=False),
        sa.Column("flags", sa.JSON, nullable=False, server_default="{}"),
        sa.Column("reviewer_id", BigIntFK, sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("review_decision", REVIEW_DECISION, nullable=True),
        sa.Column("review_note", sa.Text, nullable=True),
        sa.Column("reject_reason", sa.String(80), nullable=True),
        sa.Column("claimed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("sla_due_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("version", sa.Integer, nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("submission_id", name="uq_verification_submission"),
    )
    op.create_index("ix_verifications_submission_id", "verifications", ["submission_id"])
    op.create_index("ix_verifications_decision", "verifications", ["decision"])
    op.create_index("ix_verifications_total_score", "verifications", ["total_score"])
    op.create_index("ix_verifications_sla_due_at", "verifications", ["sla_due_at"])
    op.create_index("ix_verifications_reviewer_id", "verifications", ["reviewer_id"])


def downgrade() -> None:
    op.drop_table("verifications")
    op.drop_table("submissions")
