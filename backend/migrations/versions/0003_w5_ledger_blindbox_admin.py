"""W5: ledger + blindbox + admin (F-07 / F-12)

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-02

Expand-only: users gains materialized balance columns; new tables carry their
own unique constraints and indexes. SQLite stays portable for local tests;
PostgreSQL gets the append-only ledger trigger in the same upgrade.
"""

import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None

BigIntPK = sa.BigInteger().with_variant(sa.Integer, "sqlite")
BigIntFK = sa.BigInteger().with_variant(sa.Integer, "sqlite")

LEDGER_ENTRY_TYPE = sa.Enum(
    "earn_task", "spend_blindbox", "freeze", "unfreeze",
    "reverse", "admin_adjust", "gdpr_reversal",
    native_enum=False, length=32, name="ledger_entry_type",
)
ENTRY_STATUS = sa.Enum(
    "available", "frozen", "reversed", native_enum=False, length=16, name="entry_status",
)
BLINDBOX_RARITY = sa.Enum(
    "common", "rare", "epic", "legendary", native_enum=False, length=16, name="blindbox_rarity",
)
BLINDBOX_ORDER_STATUS = sa.Enum(
    "pending", "open", "fulfilled_virtual", "cancelled",
    native_enum=False, length=24, name="blindbox_order_status",
)


def upgrade() -> None:
    # --- expand users (balances default to 0, no backfill breakage) --------
    for column in ("available_points", "frozen_points", "total_points"):
        op.add_column(
            "users",
            sa.Column(column, BigIntFK, nullable=False, server_default="0"),
        )

    # --- ledger_entries (append-only) -------------------------------------
    op.create_table(
        "ledger_entries",
        sa.Column("id", BigIntPK, primary_key=True, autoincrement=True),
        sa.Column("user_id", BigIntFK, sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("entry_type", LEDGER_ENTRY_TYPE, nullable=False),
        sa.Column("amount", sa.BigInteger, nullable=False),
        sa.Column("balance_after", sa.BigInteger, nullable=False),
        sa.Column("status", ENTRY_STATUS, nullable=False, server_default="available"),
        sa.Column("reference_type", sa.String(32), nullable=False),
        sa.Column("reference_id", BigIntFK, nullable=False),
        sa.Column("idempotency_key", sa.String(64), nullable=False),
        sa.Column("reversed_by", BigIntFK, nullable=True),
        sa.Column("memo", sa.Text, nullable=True),
        sa.Column("version", sa.Integer, nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("idempotency_key", name="uq_ledger_idem"),
        sa.UniqueConstraint("reference_type", "reference_id", "entry_type", name="uq_ledger_ref"),
    )
    op.create_index("ix_ledger_entries_user_id", "ledger_entries", ["user_id"])
    op.create_index("ix_ledger_entries_entry_type", "ledger_entries", ["entry_type"])
    op.create_index("ix_ledger_entries_reference_type", "ledger_entries", ["reference_type"])
    op.create_index("ix_ledger_entries_reference_id", "ledger_entries", ["reference_id"])
    op.create_index("ix_ledger_entries_idempotency_key", "ledger_entries", ["idempotency_key"])

    # --- blindbox ----------------------------------------------------------
    op.create_table(
        "blindbox_orders",
        sa.Column("id", BigIntPK, primary_key=True, autoincrement=True),
        sa.Column("user_id", BigIntFK, sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("tier", sa.String(16), nullable=False, server_default="standard"),
        sa.Column("reward_code", sa.String(80), nullable=False),
        sa.Column("rarity", BLINDBOX_RARITY, nullable=False),
        sa.Column("cost_points", sa.Integer, nullable=False),
        sa.Column("ledger_entry_id", BigIntFK, nullable=True),
        sa.Column("status", BLINDBOX_ORDER_STATUS, nullable=False, server_default="fulfilled_virtual"),
        sa.Column("idempotency_key", sa.String(64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("idempotency_key", name="uq_blindbox_idem"),
    )
    op.create_index("ix_blindbox_orders_user_id", "blindbox_orders", ["user_id"])
    op.create_index("ix_blindbox_orders_idempotency_key", "blindbox_orders", ["idempotency_key"])

    op.create_table(
        "blindbox_rewards",
        sa.Column("id", BigIntPK, primary_key=True, autoincrement=True),
        sa.Column("reward_code", sa.String(80), nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("rarity", BLINDBOX_RARITY, nullable=False),
        sa.Column("probability", sa.Float, nullable=False),
        sa.Column("cost_points", sa.Integer, nullable=False),
        sa.Column("cost_points_premium", sa.Integer, nullable=False),
        sa.Column("active", sa.Boolean, nullable=False, server_default=sa.true()),
        sa.Column("version", sa.Integer, nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("reward_code", name="uq_blindbox_reward_code"),
    )
    op.create_index("ix_blindbox_rewards_rarity", "blindbox_rewards", ["rarity"])

    # --- audit_logs (append-only; PG production partitions by month) -------
    op.create_table(
        "audit_logs",
        sa.Column("id", BigIntPK, primary_key=True, autoincrement=True),
        sa.Column("actor_id", sa.BigInteger, nullable=True),
        sa.Column("actor_type", sa.String(32), nullable=False, server_default="user"),
        sa.Column("action", sa.String(80), nullable=False),
        sa.Column("resource_type", sa.String(64), nullable=True),
        sa.Column("resource_id", sa.String(64), nullable=True),
        sa.Column("ip", sa.String(64), nullable=True),
        sa.Column("user_agent", sa.Text, nullable=True),
        sa.Column("before_state", sa.JSON, nullable=True),
        sa.Column("after_state", sa.JSON, nullable=True),
        sa.Column("request_id", sa.String(64), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_audit_logs_actor_id", "audit_logs", ["actor_id"])
    op.create_index("ix_audit_logs_action", "audit_logs", ["action"])
    op.create_index("ix_audit_logs_request_id", "audit_logs", ["request_id"])
    op.create_index("ix_audit_logs_created_at", "audit_logs", ["created_at"])

    # --- PostgreSQL belt-and-braces ledger immutability -------------------
    # Service layer never UPDATEs/DELETEs a ledger row; this trigger rejects
    # accidental writes from a high-privilege account too. SQLite skips it.
    if op.get_bind().dialect.name != "sqlite":
        op.execute(
            """
            CREATE OR REPLACE FUNCTION fn_ledger_immutable() RETURNS TRIGGER AS $$
            BEGIN
              RAISE EXCEPTION 'ledger_entries is append-only (op=%)', TG_OP;
            END;
            $$ LANGUAGE plpgsql;
            """
        )
        op.execute(
            """
            CREATE TRIGGER trg_ledger_no_update
            BEFORE UPDATE OR DELETE ON ledger_entries
            FOR EACH ROW EXECUTE FUNCTION fn_ledger_immutable();
            """
        )
        # Production: REVOKE UPDATE, DELETE ON ledger_entries FROM app_user;
        # Production: monthly RANGE partitions + 6-month archival for audit_logs.


def downgrade() -> None:
    if op.get_bind().dialect.name != "sqlite":
        op.execute("DROP TRIGGER IF EXISTS trg_ledger_no_update ON ledger_entries")
        op.execute("DROP FUNCTION IF EXISTS fn_ledger_immutable()")
    op.drop_table("audit_logs")
    op.drop_table("blindbox_rewards")
    op.drop_table("blindbox_orders")
    op.drop_table("ledger_entries")
    for column in ("total_points", "frozen_points", "available_points"):
        op.drop_column("users", column)
