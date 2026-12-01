"""Distance helper — SKELETON PLACEHOLDER.

TODO(production): replace haversine filtering with PostGIS
`ST_DWithin(location::geography, ST_MakePoint(:lng,:lat)::geography, :radius)`
via GeoAlchemy2 + GIST index (01 §3.2 idx_tasks_location / §7 L2).
"""
import math

EARTH_RADIUS_M = 6_371_008.8

# 01 §7 L2: submission GPS must be within 500m of the task location.
DISTANCE_THRESHOLD_M = 500.0


def haversine_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Great-circle distance in meters (WGS84 approximation)."""
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lng2 - lng1)
    a = math.sin(dphi / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dlambda / 2) ** 2
    return 2 * EARTH_RADIUS_M * math.asin(min(1.0, math.sqrt(a)))


def within_distance(
    lat1: float, lng1: float, lat2: float, lng2: float, radius_m: float = DISTANCE_THRESHOLD_M
) -> bool:
    return haversine_m(lat1, lng1, lat2, lng2) <= radius_m


def parse_near(value: str | None) -> tuple[float, float, float] | None:
    """Parse `lat,lng:radius_m` (01 §2.2 near query). Raises ValueError on bad input."""
    if not value:
        return None
    point, _, radius = value.partition(":")
    lat_s, _, lng_s = point.partition(",")
    lat, lng = float(lat_s), float(lng_s)
    radius_m = float(radius) if radius else 5000.0
    if not (-90 <= lat <= 90) or not (-180 <= lng <= 180) or radius_m <= 0:
        raise ValueError("invalid near parameter")
    return lat, lng, radius_m
