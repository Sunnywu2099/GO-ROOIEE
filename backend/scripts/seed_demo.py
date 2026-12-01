#!/usr/bin/env python3
"""Populate the local preview DB with ROOIEE demo data (idempotent).

Run from anywhere:  backend/.venv/bin/python scripts/seed_demo.py

Creates two verified accounts, a set of quests, ledger history, one blindbox
order and a few audit-log rows so every W5 screen has real content. Safe to
re-run: every insert is guarded by a uniqueness check. All points movements go
through the ledger service, so reconcile() must always report difference = 0.
"""

from __future__ import annotations

import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
os.chdir(BACKEND)  # DATABASE_URL in .env is relative to the backend dir
sys.path.insert(0, str(BACKEND))

from sqlalchemy import select  # noqa: E402

from app.core.security import hash_password, verify_password  # noqa: E402
from app.db import SessionLocal  # noqa: E402
from app.models.audit import AuditLog  # noqa: E402
from app.models.blindbox import BlindboxOrder  # noqa: E402
from app.models.events import AnalyticsEvent  # noqa: E402
from app.models.ledger import LedgerEntry  # noqa: E402
from app.models.notification import (  # noqa: E402
    NotificationChannel,
    NotificationOutbox,
    NotificationStatus,
)
from app.models.task import Task, TaskStatus  # noqa: E402
from app.models.user import User, UserRole, UserStatus  # noqa: E402
from app.models.utm import UtmSession  # noqa: E402
from app.modules.blindbox.service import open_box, seed_rewards  # noqa: E402
from app.modules.ledger.service import post_entry, reconcile  # noqa: E402

DEMO_PASSWORD = "Rooiee2026!!"
ADMIN_EMAIL = "admin@rooiee.com"
DEMO_EMAIL = "demo@rooiee.com"

QUESTS: list[tuple[str, str, str, float, float, int, TaskStatus, bool, int]] = [
    (
        "Sunrise coffee crawl at the pier",
        "Catch the first light at the pier, snap a live photo of your coffee "
        "with the bay in the background, and log the cafe's name.",
        "Pier 39, San Francisco",
        37.8087,
        -122.4098,
        120,
        TaskStatus.open,
        True,
        14,
    ),
    (
        "Hidden mural hunt in the Mission",
        "Find the unmapped street mural on Balmy Alley, photograph it from "
        "across the street and tell us the year it was painted.",
        "Balmy Alley, San Francisco",
        37.7523,
        -122.4117,
        150,
        TaskStatus.open,
        True,
        21,
    ),
    (
        "Golden Gate fog checkpoint",
        "When the fog rolls in, take a live shot from the vista point with the "
        "tower barely visible. Check in within 500m.",
        "Golden Gate Vista Point",
        37.8324,
        -122.4783,
        200,
        TaskStatus.open,
        False,
        30,
    ),
    (
        "Neighborhood bakery taste test",
        "Try the seasonal pastry at a local bakery and rate the crunch. "
        "Live photo required, no screenshots.",
        "Noe Valley, San Francisco",
        37.7502,
        -122.4337,
        80,
        TaskStatus.pending_review,
        False,
        10,
    ),
    (
        "Ferry Building market walk",
        "A completed demo quest: three stalls, three live photos, one short review.",
        "Ferry Building Marketplace",
        37.7955,
        -122.3937,
        100,
        TaskStatus.completed,
        False,
        7,
    ),
    (
        "Rooftop sunset series (draft)",
        "Draft quest kept in the backlog for the admin console to publish.",
        "Downtown, San Francisco",
        37.7879,
        -122.4075,
        250,
        TaskStatus.draft,
        False,
        45,
    ),
]

# (entry_type, amount, reference_type, reference_id, idempotency_key, memo)
POSTINGS: list[tuple[str, int, str, int, str, str]] = [
    ("earn_task", 120, "submission", 9001, "demo-seed-earn-1", "Demo: sunrise coffee quest reward"),
    ("earn_task", 80, "submission", 9002, "demo-seed-earn-2", "Demo: bakery taste-test reward"),
    ("admin_adjust", 500, "admin_adjust", 1, "demo-seed-adjust-1", "Demo: welcome points grant"),
]

BOX_KEY = "demo-seed-box-1"


def ensure_user(db, email: str, role: UserRole, display_name: str) -> User:
    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        user = User(
            email=email,
            password_hash=hash_password(DEMO_PASSWORD),
            display_name=display_name,
            status=UserStatus.active,
            role=role,
            email_verified_at=datetime.now(timezone.utc),
            available_points=0,
            frozen_points=0,
            total_points=0,
            version=1,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        print(f"  + user  {email} ({role.value})")
    else:
        # Keep an already-seeded account usable if the demo password changes.
        if not verify_password(DEMO_PASSWORD, user.password_hash):
            user.password_hash = hash_password(DEMO_PASSWORD)
            user.version += 1
            db.commit()
            print(f"  ~ user  {email} password synced")
        else:
            print(f"  = user  {email} exists, skip")
    return user


def ensure_quests(db, admin: User) -> None:
    now = datetime.now(timezone.utc)
    for title, desc, place, lat, lng, points, status, featured, days in QUESTS:
        if db.scalar(select(Task).where(Task.title == title)) is not None:
            continue
        db.add(
            Task(
                creator_id=admin.id,
                title=title,
                description=desc,
                location_name=place,
                lat=lat,
                lng=lng,
                reward_points=points,
                status=status,
                deadline_at=now + timedelta(days=days),
                accept_count=0,
                max_acceptants=3,
                featured=featured,
                published_at=now if status in (TaskStatus.open, TaskStatus.completed) else None,
                version=1,
            )
        )
        db.commit()
        print(f"  + quest {title[:38]:<38} [{status.value}]")
    print(f"  = quests total: {len(list(db.scalars(select(Task))))}")


def ensure_points(db, demo: User) -> None:
    for kind, amount, ref_type, ref_id, key, memo in POSTINGS:
        if db.scalar(select(LedgerEntry).where(LedgerEntry.idempotency_key == key)) is not None:
            print(f"  = ledger {key} exists, skip")
            continue
        post_entry(
            db,
            user_id=demo.id,
            entry_type=kind,
            amount=amount,
            reference_type=ref_type,
            reference_id=ref_id,
            idempotency_key=key,
            memo=memo,
        )
        print(f"  + ledger {kind:<13} {amount:+5d}")


def ensure_box(db, demo: User) -> None:
    seed_rewards(db)
    if db.scalar(select(BlindboxOrder).where(BlindboxOrder.idempotency_key == BOX_KEY)) is None:
        result = open_box(db, demo, "standard", BOX_KEY)
        print(f"  + blindbox order {result['order_id']} ({result['rarity']}, -{result['cost_points']} pts)")
    else:
        print("  = blindbox demo order exists, skip")


def ensure_audit(db, admin: User) -> None:
    rows = [
        ("task.publish", "task", "1", {"status": "pending_review"}, {"status": "open"}),
        ("ledger.adjust", "user", "2", {"available_points": 200}, {"available_points": 700}),
        ("blindbox.reward.update", "blindbox_reward", "1", None, {"active": True}),
    ]
    for i, (action, rtype, rid, before, after) in enumerate(rows, start=1):
        key = f"demo-seed-audit-{i}"
        if db.scalar(select(AuditLog).where(AuditLog.request_id == key)) is not None:
            continue
        db.add(
            AuditLog(
                actor_id=admin.id,
                actor_type="admin",
                action=action,
                resource_type=rtype,
                resource_id=rid,
                ip="127.0.0.1",
                user_agent="rooiee-local-seed",
                before_state=before,
                after_state=after,
                request_id=key,
                created_at=datetime.now(timezone.utc) - timedelta(hours=len(rows) - i),
            )
        )
        db.commit()
        print(f"  + audit  {action}")


W6_SID = "a1b2c3d4-0000-4000-8000-000000000001"
W6_EVENTS: list[tuple[str, str]] = [
    ("landing_view", "seed:w6:landing_view"),
    ("landing_click", "seed:w6:landing_click"),
    ("register_completed", "seed:w6:register_completed"),
    ("task_viewed", "seed:w6:task_viewed"),
    ("submission_approved", "seed:w6:approved:1"),
    ("submission_approved", "seed:w6:approved:2"),
    ("blindbox_opened", "seed:w6:blindbox_opened"),
]
W6_OUTBOX: list[tuple[str, str]] = [
    ("email", "welcome"),
    ("email", "task_approved"),
    ("push", "blindbox_opened"),
]


def ensure_w6_demo(db, demo: User) -> None:
    """Idempotent W6 observability demo: attribution / funnel events / outbox."""
    now = datetime.now(timezone.utc)

    if not db.scalar(select(UtmSession).where(UtmSession.session_id == W6_SID)):
        db.add(
            UtmSession(
                session_id=W6_SID,
                utm_source="instagram",
                utm_medium="bio_link",
                utm_campaign="local_preview",
                landing_path="/?utm_source=instagram",
                ip="127.0.0.1",
                user_agent="rooiee-local-seed",
                consent_given=True,
                user_id=demo.id,
            )
        )
        print("  + utm    instagram / local_preview -> demo user")

    existing_events = set(
        db.scalars(
            select(AnalyticsEvent.request_id).where(
                AnalyticsEvent.request_id.like("seed:w6:%")
            )
        ).all()
    )
    for name, rid in W6_EVENTS:
        if rid in existing_events:
            continue
        props = {"source": "local_seed"}
        if name == "submission_approved":
            props["submission_id"] = rid.rsplit(":", 1)[-1]
        db.add(
            AnalyticsEvent(
                event_name=name,
                session_id=W6_SID,
                user_id=demo.id,
                properties=props,
                request_id=rid,
                created_at=now,
            )
        )
        print(f"  + event  {name}")

    existing_outbox = {
        (t, r)
        for t, r in db.execute(
            select(NotificationOutbox.template, NotificationOutbox.recipient)
        ).all()
    }
    for channel, template in W6_OUTBOX:
        if (template, DEMO_EMAIL) in existing_outbox:
            continue
        db.add(
            NotificationOutbox(
                channel=NotificationChannel(channel),
                template=template,
                recipient=DEMO_EMAIL,
                payload={"source": "local_seed"},
                status=NotificationStatus.degraded,
                provider="local",
                attempt_count=0,
                error="local provider: no third-party credentials (expected in preview)",
            )
        )
        print(f"  + outbox {template} (degraded)")
    db.commit()


def main() -> None:
    print("ROOIEE local preview — seeding demo data")
    with SessionLocal() as db:
        admin = ensure_user(db, ADMIN_EMAIL, UserRole.admin, "ROOIEE Ops")
        demo = ensure_user(db, DEMO_EMAIL, UserRole.user, "Demo Explorer")
        ensure_quests(db, admin)
        ensure_points(db, demo)
        ensure_box(db, demo)
        ensure_audit(db, admin)
        ensure_w6_demo(db, demo)

        db.refresh(demo)
        report = reconcile(db)
        print("\n--- verification ---")
        print(f"  demo balance : {demo.available_points} available / {demo.total_points} total")
        print(f"  ledger sum   : {report['ledger_sum']}")
        print(f"  materialized : {report['materialized_balance_sum']}")
        print(f"  difference   : {report['difference']}")
        if report["difference"] != 0:
            raise SystemExit("reconcile difference != 0 — demo data is inconsistent")

    print("\nDemo accounts (verified, ready to log in):")
    print(f"  admin : {ADMIN_EMAIL} / {DEMO_PASSWORD}   -> /admin/tasks")
    print(f"  user  : {DEMO_EMAIL} / {DEMO_PASSWORD}   -> /blindbox, /profile")
    print("All good — open http://localhost:3000")


if __name__ == "__main__":
    main()
