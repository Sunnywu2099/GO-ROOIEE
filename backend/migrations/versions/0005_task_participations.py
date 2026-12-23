"""Phase 1: per-user task participations

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-23

Expand-only migration: ONE new table plus its FK / unique / index constraints.
No existing table is altered, renamed, dropped or cleared;历史 submissions and
tasks rows are left byte-for-byte intact.

Backfill policy (deliberately conservative):
  一个 (task_id, user_id) 只有在 submissions 表里存在真实提交记录时，
  才被视为「可可靠确认的参与关系」。没有任何提交记录的用户不会被猜测为参与过。
  回填用 NOT EXISTS 做幂等保护，可重复验证（upgrade -> downgrade -> upgrade）。
"""

import sqlalchemy as sa
from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None

BigIntPK = sa.BigInteger().with_variant(sa.Integer, "sqlite")
BigIntFK = sa.BigInteger().with_variant(sa.Integer, "sqlite")

PARTICIPATION_STATUS = sa.Enum(
    "accepted", "in_progress", "submitted", "completed", "rejected", "cancelled",
    native_enum=False, length=32, name="participation_status",
)

INSERT_SQL = sa.text(
    """
    INSERT INTO task_participations
        (task_id, user_id, status, accepted_at, completed_at, cancelled_at, version)
    SELECT :task_id, :user_id, :status, :accepted_at, :completed_at, NULL, 1
    WHERE NOT EXISTS (
        SELECT 1 FROM task_participations
        WHERE task_id = :task_id AND user_id = :user_id
    )
    """
)


def _status_for(statuses: set[str]) -> str:
    """Map observed submission states to a conservative participation state."""
    if "approved" in statuses:
        return "completed"
    if "rejected" in statuses:
        return "rejected"
    # Any other submission state proves the user participated and handed in proof.
    return "submitted"


def _backfill(conn) -> None:
    """Idempotent backfill from submissions; prints before/after row counts."""
    submissions = conn.execute(
        sa.text(
            """
            SELECT task_id, user_id, status, task_accepted_at, server_received_at
            FROM submissions
            ORDER BY task_id, user_id, server_received_at
            """
        )
    ).fetchall()

    grouped: dict[tuple[int, int], list] = {}
    for row in submissions:
        grouped.setdefault((row.task_id, row.user_id), []).append(row)

    before = conn.execute(
        sa.text("SELECT COUNT(*) FROM task_participations")
    ).scalar_one()
    print(
        f"[0005] before: submissions={len(submissions)} "
        f"distinct_participation_pairs={len(grouped)} task_participations={before}"
    )

    inserted = 0
    for (task_id, user_id), rows in grouped.items():
        statuses = {str(r.status) for r in rows}
        # Real acceptance time when recorded; otherwise the earliest hand-in is
        # a conservative lower bound. Never invent a time for a user with no proof.
        accepted_candidates = [r.task_accepted_at for r in rows if r.task_accepted_at]
        accepted_at = min(accepted_candidates) if accepted_candidates else rows[0].server_received_at
        approved_times = [
            r.server_received_at for r in rows if str(r.status) == "approved"
        ]
        completed_at = max(approved_times) if approved_times else None

        result = conn.execute(
            INSERT_SQL,
            {
                "task_id": task_id,
                "user_id": user_id,
                "status": _status_for(statuses),
                "accepted_at": accepted_at,
                "completed_at": completed_at,
            },
        )
        inserted += result.rowcount if result.rowcount and result.rowcount > 0 else 0

    after = conn.execute(
        sa.text("SELECT COUNT(*) FROM task_participations")
    ).scalar_one()
    print(
        f"[0005] after : task_participations={after} inserted={inserted} "
        f"submissions_unchanged={len(submissions)}"
    )


def upgrade() -> None:
    op.create_table(
        "task_participations",
        sa.Column("id", BigIntPK, primary_key=True, autoincrement=True),
        sa.Column(
            "task_id", BigIntFK,
            sa.ForeignKey("tasks.id", ondelete="RESTRICT"), nullable=False,
        ),
        sa.Column(
            "user_id", BigIntFK,
            sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False,
        ),
        sa.Column("status", PARTICIPATION_STATUS, nullable=False, server_default="accepted"),
        sa.Column("accepted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("version", sa.Integer, nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        # SAEnum(native_enum=False) emits the VARCHAR + CHECK constraint itself,
        # exactly like 0001's TASK_STATUS / 0004's NOTIFICATION_STATUS.
        sa.UniqueConstraint("task_id", "user_id", name="uq_task_participations_task_user"),
    )
    op.create_index("ix_task_participations_task_id", "task_participations", ["task_id"])
    op.create_index("ix_task_participations_user_id", "task_participations", ["user_id"])
    op.create_index("ix_task_participations_status", "task_participations", ["status"])

    # Data backfill runs on the same connection / transaction as the DDL.
    _backfill(op.get_bind())


def downgrade() -> None:
    # Reverse order of upgrade; indexes are dropped with the table on both
    # SQLite and PostgreSQL, matching the 0001-0004 downgrade convention.
    op.drop_table("task_participations")
