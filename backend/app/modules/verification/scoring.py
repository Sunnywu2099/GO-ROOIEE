"""L1-L7 risk scoring — PURE FUNCTION, no DB / no I/O.

`score_submission(submission, task, user, prev_submissions) -> Verification`
reads only its four arguments and returns a fresh, unpersisted ORM instance.
All evidence is snapshotted into `flags` for reviewer appeal handling.

Frozen weights (A-4 / W4 brief), 100 points total:
    L1 mock GPS 25 | L2 distance 20 | L3 EXIF 20 | L4 IP country 10 |
    L5 time window 15 | L6 speed 10.
L7 pHash is independent of the 100 points: hamming <= 8/64 forces `manual`
and never a direct `reject` (A-3). `score_l7_phash` is a 0/1 hit flag.

Banding: <30 auto_approve / 30-70 manual / >70 reject.

Hard-reject scope (orchestrator ruling, 01 §2.3 note vs §4.6 reconciled):
ONLY text length < 10 is a hard reject in the submission service (40002).
GPS distance / EXIF / pHash are risk signals, NOT hard rejects, to avoid
false positives. Error code 40003/40006 remain defined in the catalog for
upstream/legacy callers but are not raised by this scoring path.

Orchestrator rulings on upstream deltas (2026-12-02, frozen docs win over brief typos):
  * R1: iOS degradation reason uses `ios_no_mock_signal` — aligned to 01 §7 /
    TC-ANTI-003 (the brief's `ios_no_direct_signal` was a wording slip; QA's
    case-library assert would otherwise fail).
  * R2: manual submission status uses `under_review` — aligned to 01 §3.1 DDL;
    `pending_review` is a TASK publish state and must not be reused here.
  * R3: old EXIF photo adds 20 to L3 — KEPT (brief wording). 01 §4.6 L3
    explicitly covers "拍摄时间" while L5 covers submit-time; an old photo is
    an EXIF capture-time anomaly, so L3 is semantically correct. TC-ANTI-013's
    L5+15 is logged as a case-library deviation.
  * R4: short submit interval threshold is <5s — KEPT (stricter anti-abuse).
    TC-ANTI-014's <1s is logged as a deviation; score bands use 25/30/70/75
    because all weights are multiples of 5 (a 29-point band is unreachable).
"""

from __future__ import annotations

import ipaddress
from datetime import datetime, timedelta, timezone
from typing import Any

from app.models.verification import Verification, VerificationDecision
from app.utils.geo import DISTANCE_THRESHOLD_M, haversine_m
from app.utils.phash import NEAR_DUPLICATE_HAMMING, hamming_distance

# A-4 frozen weights — do not tune without an orchestrator ruling.
W_L1_MOCK_GPS = 25
W_L2_DISTANCE = 20
W_L3_EXIF = 20
W_L4_IP_COUNTRY = 10
W_L5_TIME_WINDOW = 15
W_L6_SPEED = 10

EXIF_DISTANCE_THRESHOLD_M = 200.0
WEB_ACCURACY_THRESHOLD_M = 100.0
MIN_SUBMIT_INTERVAL_SECONDS = 5.0
MAX_SPEED_KMH = 1000.0
CLOCK_TOLERANCE_SECONDS = 5 * 60  # A-2: server-time basis, +/-5min client skew
MANUAL_SLA_HOURS = 48

# 0.1m measurement tolerance: haversine is a spherical approximation, so an
# exact 500m/200m/1000kmh boundary must not flip on sub-decimetre drift.
EDGE_DECIMALS = 1


def _get(obj: Any, name: str, default: Any = None) -> Any:
    """Read an attribute from an ORM object, dataclass, SimpleNamespace or dict."""
    if obj is None:
        return default
    if isinstance(obj, dict):
        return obj.get(name, default)
    return getattr(obj, name, default)


def _aware(value: Any) -> datetime | None:
    """Normalise aware datetime / naive datetime / ISO string to UTC-aware."""
    if value is None or value == "":
        return None
    if isinstance(value, str):
        value = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value


def country_from_ip(value: Any) -> str | None:
    """Resolve an ISO-3166 alpha-2 country from an IP string.

    Production TODO: call the MaxMind GeoIP2 country DB (offline in the app
    image) and return `country.iso_code`. Private/reserved addresses and the
    current skeleton (no GeoIP data) return None so L4 never false-positives.

    The API gateway may pre-resolve and inject `device_signals.submit_country`
    (2-letter code); that value takes priority inside `_score_l4`.
    """
    if not value:
        return None
    text = str(value).strip()
    if len(text) == 2 and text.isalpha():
        return text.upper()  # gateway-injected ISO code (also keeps tests pure)
    try:
        addr = ipaddress.ip_address(text)
    except ValueError:
        return None
    if addr.is_private or addr.is_loopback or addr.is_link_local or addr.is_reserved:
        return None
    return None


def _mock_signals(signals: dict) -> tuple[bool, dict]:
    known_packages = signals.get("mock_app_packages") or []
    details = {
        "is_from_mock_provider": bool(signals.get("is_from_mock_provider")),
        "mock_app_packages": list(known_packages),
        "mock_location_enabled": bool(signals.get("mock_location_enabled")),
        "developer_options_mock": bool(signals.get("developer_options_mock")),
    }
    hit = any(
        (details["is_from_mock_provider"], bool(known_packages),
         details["mock_location_enabled"], details["developer_options_mock"])
    )
    return hit, details


def _score_l1(submission: Any, signals: dict, flags: dict) -> int:
    """A-6: Android mock signals / iOS degradation / Web accuracy + HTTPS."""
    platform = str(signals.get("platform") or "").strip().lower()

    if platform == "android":
        hit, details = _mock_signals(signals)
        flags["l1_mock_signal"] = hit
        flags["l1_signal_details"] = details
        return W_L1_MOCK_GPS if hit else 0

    if platform == "ios":
        if signals.get("mock_signal_available") is True:
            # Defensive: if a future iOS build really exposes a direct signal,
            # honour the same Android checklist instead of degrading blindly.
            hit, details = _mock_signals(signals)
            flags["l1_mock_signal"] = hit
            flags["l1_signal_details"] = details
            return W_L1_MOCK_GPS if hit else 0
        flags["l1_mock_signal"] = False
        # R1 (orchestrator): aligned to 01 §7 / TC-ANTI-003 frozen wording.
        flags["l1_degraded_reason"] = "ios_no_mock_signal"
        flags["l2_l7_executed"] = True
        return 0

    if platform == "web":
        accuracy = signals.get("accuracy")
        https = signals.get("https")
        bad_accuracy = accuracy is not None and float(accuracy) > WEB_ACCURACY_THRESHOLD_M
        bad_https = https is False
        flags["l1_mock_signal"] = bool(bad_accuracy or bad_https)
        flags["l1_accuracy_m"] = accuracy
        flags["l1_https"] = https
        return W_L1_MOCK_GPS if (bad_accuracy or bad_https) else 0

    flags["l1_mock_signal"] = False
    flags["l1_unknown_platform"] = platform or None
    return 0


def _score_l2(submission: Any, task: Any, flags: dict) -> int:
    """L2: submitted GPS vs task point > 500m -> +20 (PostGIS in production)."""
    distance_m = round(
        haversine_m(
            float(_get(task, "lat")), float(_get(task, "lng")),
            float(_get(submission, "gps_lat")), float(_get(submission, "gps_lng")),
        ),
        EDGE_DECIMALS,
    )
    flags["l2_distance_m"] = distance_m
    flags["l2_threshold_m"] = DISTANCE_THRESHOLD_M
    return W_L2_DISTANCE if distance_m > DISTANCE_THRESHOLD_M else 0


def _score_l3(submission: Any, flags: dict) -> int:
    """L3: EXIF GPS missing / >200m from submitted point / old photo -> +20."""
    score = 0
    exif_lat, exif_lng = _get(submission, "exif_gps_lat"), _get(submission, "exif_gps_lng")

    if exif_lat is None or exif_lng is None:
        flags["l3_exif_missing"] = True
        score = W_L3_EXIF
    else:
        distance_m = round(
            haversine_m(
                float(_get(submission, "gps_lat")), float(_get(submission, "gps_lng")),
                float(exif_lat), float(exif_lng),
            ),
            EDGE_DECIMALS,
        )
        flags["l3_exif_distance_m"] = distance_m
        flags["l3_exif_threshold_m"] = EXIF_DISTANCE_THRESHOLD_M
        if distance_m > EXIF_DISTANCE_THRESHOLD_M:
            flags["l3_exif_mismatch"] = True
            score = W_L3_EXIF

    captured_at = _aware(_get(submission, "exif_captured_at"))
    accepted_at = _aware(_get(submission, "task_accepted_at"))
    if captured_at and accepted_at and captured_at < accepted_at:
        # W4 frozen: old photo is an L3 +20; TC-ANTI-013 filed it under L5.
        flags["l3_old_photo"] = True
        flags["l3_old_photo_reason"] = "exif_captured_at_before_task_accepted_at"
        flags["l3_old_photo_captured_at"] = captured_at.isoformat()
        flags["l3_old_photo_accepted_at"] = accepted_at.isoformat()
        score = W_L3_EXIF
    return score


def _score_l4(submission: Any, user: Any, signals: dict, flags: dict) -> int:
    """A-1: country-level only; cross-country -> +10, same country never scores."""
    submit_country = signals.get("submit_country") or country_from_ip(_get(submission, "submit_ip"))
    registration_country = _get(user, "registration_country")
    flags["l4_submit_country"] = submit_country
    flags["l4_registration_country"] = registration_country
    if (
        submit_country
        and registration_country
        and str(submit_country).upper() != str(registration_country).upper()
    ):
        flags["l4_country_mismatch"] = True
        return W_L4_IP_COUNTRY
    return 0


def _score_l5(submission: Any, task: Any, prev: list[Any], flags: dict) -> int:
    """L5: before accept / after deadline / <5s between two submissions -> +15."""
    score = 0
    reasons: list[str] = []
    client_at = _aware(_get(submission, "client_submitted_at"))
    accepted_at = _aware(_get(submission, "task_accepted_at"))
    deadline_at = _aware(_get(task, "deadline_at"))

    if client_at and accepted_at and client_at < accepted_at:
        reasons.append("submitted_before_task_accepted")
        score = W_L5_TIME_WINDOW
    if client_at and deadline_at and client_at > deadline_at:
        reasons.append("submitted_after_deadline")
        score = W_L5_TIME_WINDOW

    user_id = _get(submission, "user_id")
    mine = [p for p in prev if _get(p, "user_id") == user_id and _get(p, "client_submitted_at")]
    if mine and client_at:
        latest = max(mine, key=lambda p: _aware(_get(p, "client_submitted_at")))
        gap = (client_at - _aware(_get(latest, "client_submitted_at"))).total_seconds()
        flags["l5_submit_gap_seconds"] = round(gap, EDGE_DECIMALS)
        if gap < MIN_SUBMIT_INTERVAL_SECONDS:
            reasons.append("submit_interval_too_short")
            score = W_L5_TIME_WINDOW

    flags["l5_reasons"] = reasons
    return score


def _score_l6(submission: Any, prev: list[Any], flags: dict) -> int:
    """A-2: two submissions > 1000km/h -> +10, server time is the basis.

    Client clock skew within +/-5min is tolerated and NEVER scored on its own;
    speed always uses `server_received_at` differences.
    """
    client_at = _aware(_get(submission, "client_submitted_at"))
    server_at = _aware(_get(submission, "server_received_at"))
    skew = abs((client_at - server_at).total_seconds()) if client_at and server_at else 0.0
    flags["l6_time_basis"] = "server_received_at"
    flags["l6_client_clock_skew_seconds"] = round(skew, EDGE_DECIMALS)
    if skew > CLOCK_TOLERANCE_SECONDS:
        flags["l6_clock_skew_exceeds_tolerance"] = True

    user_id = _get(submission, "user_id")
    mine = [
        p for p in prev
        if _get(p, "user_id") == user_id
        and _get(p, "server_received_at")
        and _get(p, "gps_lat") is not None
        and _get(p, "gps_lng") is not None
    ]
    if not mine or not server_at:
        return 0

    latest = max(mine, key=lambda p: _aware(_get(p, "server_received_at")))
    dt = (server_at - _aware(_get(latest, "server_received_at"))).total_seconds()
    if dt <= 0:
        flags["l6_non_positive_dt"] = True
        return 0

    distance_m = haversine_m(
        float(_get(latest, "gps_lat")), float(_get(latest, "gps_lng")),
        float(_get(submission, "gps_lat")), float(_get(submission, "gps_lng")),
    )
    speed_kmh = distance_m * 3.6 / dt  # metres/second -> km/hour
    flags["l6_distance_m"] = round(distance_m, EDGE_DECIMALS)
    flags["l6_dt_seconds"] = round(dt, 3)
    flags["l6_speed_kmh"] = round(speed_kmh, 3)
    if round(speed_kmh, EDGE_DECIMALS) > MAX_SPEED_KMH:
        flags["l6_speed_exceeded"] = True
        return W_L6_SPEED
    return 0


def _score_l7(submission: Any, prev: list[Any], flags: dict) -> int:
    """A-3: hamming <= 8/64 -> near-duplicate -> FORCE manual (never reject)."""
    phash = _get(submission, "phash")
    hits = [str(_get(p, "phash")) for p in prev if _get(p, "phash")]
    if not phash or not hits:
        flags["phash_near_duplicate"] = False
        return 0
    min_hamming = min(hamming_distance(str(phash), other) for other in hits)
    flags["phash_min_hamming"] = min_hamming
    flags["phash_threshold"] = NEAR_DUPLICATE_HAMMING
    hit = min_hamming <= NEAR_DUPLICATE_HAMMING
    flags["phash_near_duplicate"] = hit
    return 1 if hit else 0  # independent hit flag, not part of the 100 points


def _decide(total: int, phash_hit: bool) -> VerificationDecision:
    if phash_hit:
        # A-3 overrides even a >70 score: a near-duplicate goes to a human.
        return VerificationDecision.manual
    if total < 30:
        return VerificationDecision.auto_approve
    if total <= 70:
        return VerificationDecision.manual
    return VerificationDecision.reject


def score_submission(
    submission: Any,
    task: Any,
    user: Any,
    prev_submissions: list[Any],
) -> Verification:
    """Run L1-L7 over the given snapshot and return an unpersisted Verification.

    Pure: no session, no clock reads except `sla_due_at` (derived from now),
    no mutation of `submission` / `task` / `user` / `prev_submissions`.
    """
    signals = _get(submission, "device_signals") or {}
    flags: dict[str, Any] = {}

    l1 = _score_l1(submission, signals, flags)
    l2 = _score_l2(submission, task, flags)
    l3 = _score_l3(submission, flags)
    l4 = _score_l4(submission, user, signals, flags)
    l5 = _score_l5(submission, task, prev_submissions, flags)
    l6 = _score_l6(submission, prev_submissions, flags)
    l7 = _score_l7(submission, prev_submissions, flags)

    total = l1 + l2 + l3 + l4 + l5 + l6  # L7 deliberately excluded
    decision = _decide(total, bool(l7))
    now = datetime.now(timezone.utc)

    return Verification(
        submission_id=_get(submission, "id"),
        score_l1_mock_gps=l1,
        score_l2_distance=l2,
        score_l3_exif=l3,
        score_l4_ip_country=l4,
        score_l5_time_window=l5,
        score_l6_speed=l6,
        score_l7_phash=l7,
        total_score=total,
        decision=decision,
        flags=flags,
        sla_due_at=now + timedelta(hours=MANUAL_SLA_HOURS),
        version=1,
    )
