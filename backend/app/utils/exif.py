"""EXIF parsing hook (skeleton placeholder).

TODO(production): decode the original object from S3 with Pillow/Google Cloud
Vision and return:
    {"gps": (lat, lng), "captured_at": <aware datetime>}
for `DateTimeOriginal` + GPSLatitude/GPSLongitude/GPSLatitudeRef/GPSLongitudeRef.

The W4 scorer is deliberately independent of I/O: `parse_exif` returns empty
values here, and `submission.service` allows the gateway to inject verified
EXIF facts via `device_signals` so L3 (200m / old-photo) stays unit-testable.
"""

from datetime import datetime


def parse_exif(object_key: str) -> dict:
    """Return {"gps": tuple[float, float] | None, "captured_at": datetime | None}."""
    return {"gps": None, "captured_at": None}
