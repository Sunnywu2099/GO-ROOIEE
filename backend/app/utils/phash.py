"""Perceptual hash helpers — pure standard library (no new dependency).

The venv intentionally has no Pillow, so the *pixel-level* dHash/pHash are
implemented here from scratch (nearest-neighbour resize + DCT-II + median
quantisation). Callers that already hold a decoded grayscale buffer can use
`dhash_from_pixels` / `phash_from_pixels` directly and feed a 16-char hex into
the scorer. `phash_from_file` uses Pillow opportunistically when it exists and
returns None otherwise (skeleton path: the submission service then accepts an
injected phash from device_signals).

A-3: `hamming_distance(a, b) <= 8` over 64 bits => near-duplicate => manual
queue, never a direct rejection.
"""

from __future__ import annotations

import math
import statistics
from collections.abc import Sequence

HASH_BITS = 64
PHASH_HEX_LEN = HASH_BITS // 4  # 16
NEAR_DUPLICATE_HAMMING = 8  # A-3 frozen threshold


def _as_int(value: int | str) -> int:
    if isinstance(value, str):
        return int(value.strip(), 16)
    return int(value)


def hamming_distance(a: int | str, b: int | str) -> int:
    """Number of differing bits in two 64-bit hashes.

    Accepts either an int or a 16-char hex string (DB column `submissions.phash`).
    """
    return bin(_as_int(a) ^ _as_int(b)).count("1")


def to_hex(value: int) -> str:
    """Canonical 16-char lowercase hex, zero-padded to 64 bits."""
    return f"{_as_int(value) & ((1 << HASH_BITS) - 1):0{PHASH_HEX_LEN}x}"


def _resize(grayscale: Sequence[float], width: int, height: int, size: int) -> list[list[float]]:
    if width <= 0 or height <= 0 or len(grayscale) < width * height:
        raise ValueError("grayscale buffer smaller than width*height")
    out: list[list[float]] = []
    for y in range(size):
        sy = min(height - 1, int(y * height / size))
        row: list[float] = []
        for x in range(size):
            sx = min(width - 1, int(x * width / size))
            row.append(float(grayscale[sy * width + sx]))
        out.append(row)
    return out


def dhash_from_pixels(grayscale: Sequence[float], width: int, height: int) -> int:
    """64-bit difference hash from a grayscale buffer (9x8 neighbour compare)."""
    mat = _resize(grayscale, width, height, size=9)
    bits = 0
    idx = 0
    for y in range(8):
        for x in range(8):
            if mat[y][x] < mat[y][x + 1]:
                bits |= 1 << (HASH_BITS - 1 - idx)
            idx += 1
    return bits


def _dct_1d(values: Sequence[float]) -> list[float]:
    n = len(values)
    return [
        sum(values[k] * math.cos(math.pi * (2 * k + 1) * u / (2 * n)) for k in range(n))
        for u in range(n)
    ]


def _dct_2d(matrix: list[list[float]]) -> list[list[float]]:
    rows = [_dct_1d(row) for row in matrix]
    n = len(rows)
    out = [[0.0] * n for _ in range(n)]
    for x in range(n):
        column = _dct_1d([rows[y][x] for y in range(n)])
        for y in range(n):
            out[y][x] = column[y]
    return out


def phash_from_pixels(grayscale: Sequence[float], width: int, height: int) -> int:
    """64-bit pHash: 32x32 resize -> DCT-II -> low 8x8 -> median quantise.

    The DC coefficient (index 0) is excluded from the median but retained in the
    bit stream, matching the common 64-bit pHash convention.
    """
    dct = _dct_2d(_resize(grayscale, width, height, size=32))
    lows = [dct[y][x] for y in range(8) for x in range(8)]
    median = statistics.median(lows[1:])
    bits = 0
    for i, value in enumerate(lows):
        if value > median:
            bits |= 1 << (HASH_BITS - 1 - i)
    return bits


def phash_from_file(path: str) -> int | None:
    """Compute pHash from an image file when Pillow is available.

    Returns None in the current skeleton (no Pillow in venv, no new deps
    allowed). The submission service falls back to `device_signals["phash"]`
    so L7 is fully testable without decoding an image.
    """
    try:
        from PIL import Image  # type: ignore[import-not-found]
    except ImportError:
        return None
    with Image.open(path) as img:
        gray = img.convert("L")
        width, height = gray.size
        pixels = list(gray.getdata())
    return phash_from_pixels(pixels, width, height)


def is_near_duplicate(a: int | str, b: int | str) -> bool:
    """A-3: hamming distance <= 8/64 means near-duplicate."""
    return hamming_distance(a, b) <= NEAR_DUPLICATE_HAMMING
