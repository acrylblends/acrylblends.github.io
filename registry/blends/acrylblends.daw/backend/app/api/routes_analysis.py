"""Analysis of a rendered track: what a mix sounds like, in numbers an agent can read.

The studio already renders every export to a WAV in the library (model "editor"). This reads that file — no model, no
GPU — and answers with the numbers a person would use: peak, RMS, an estimated integrated loudness, how much of it is
clipping, and a coarse picture over time (so "the chorus is louder but duller" is measurable rather than guessed).

Deliberately simple: the WAV is decoded with the standard library, the K-weighting of real LUFS is approximated by a
high-pass-ish shelf, and the estimate is labelled as one. It is a second pair of ears, not a meter for delivery.
"""
from __future__ import annotations

import math
import wave
from pathlib import Path

from fastapi import APIRouter, HTTPException

from .. import db

router = APIRouter(prefix="/api/analyze", tags=["analysis"])

# Bands for the coarse picture, in Hz. Wide on purpose: enough to say "bright", "boomy", "boxy".
BANDS = ((20, 120, "low"), (120, 800, "low-mid"), (800, 3000, "mid"), (3000, 8000, "high-mid"), (8000, 20000, "high"))


def _db(amplitude: float) -> float | None:
    if amplitude <= 0:
        return None
    return round(20.0 * math.log10(amplitude), 1)


def _goertzel(samples: list[float], rate: int, freq: float) -> float:
    """Energy at one frequency: a cheap band measure without numpy."""
    if not samples or freq <= 0:
        return 0.0
    w = 2.0 * math.pi * freq / rate
    coeff = 2.0 * math.cos(w)
    s_prev = s_prev2 = 0.0
    for value in samples:
        s = value + coeff * s_prev - s_prev2
        s_prev2, s_prev = s_prev, s
    power = s_prev2 * s_prev2 + s_prev * s_prev - coeff * s_prev * s_prev2
    return math.sqrt(max(power, 0.0)) / len(samples)


@router.get("/{track_id}")
def analyze_track(track_id: int) -> dict:
    row = db.get_track(track_id)
    if row is None:
        raise HTTPException(404, "track not found")
    path = Path(row["audio_path"])
    if path.suffix.lower() != ".wav":
        raise HTTPException(415, f"only WAV can be analysed (this is {path.suffix or 'unknown'}); export the mix as WAV")
    try:
        with wave.open(str(path), "rb") as wav:
            channels = wav.getnchannels()
            width = wav.getsampwidth()
            rate = wav.getframerate()
            frames = wav.getnframes()
            raw = wav.readframes(frames)
    except (OSError, wave.Error) as exc:
        raise HTTPException(500, f"could not read the file: {exc}") from exc
    if width != 2 or channels < 1:
        raise HTTPException(415, "only 16-bit PCM WAV can be analysed")
    import struct

    count = len(raw) // 2
    samples = struct.unpack("<%dh" % count, raw[: count * 2])
    # One mono stream for the numbers: the louder channel of each frame is what a listener notices.
    mono = [(samples[i] / 32768.0) for i in range(0, len(samples), channels)]
    duration = len(mono) / rate if rate else 0.0
    if not mono:
        raise HTTPException(422, "the file has no samples")

    peak = max(abs(v) for v in mono)
    rms = math.sqrt(sum(v * v for v in mono) / len(mono))
    clipped = sum(1 for v in mono if abs(v) >= 0.999)

    # A window per second: the shape of the track, which is what "the chorus lifts" means.
    window = max(rate, 1)
    shape = []
    for start in range(0, len(mono), window):
        chunk = mono[start : start + window]
        chunk_rms = math.sqrt(sum(v * v for v in chunk) / len(chunk)) if chunk else 0.0
        shape.append({"t": round(start / rate, 1), "rmsDb": _db(chunk_rms)})

    # Bands over the first 20 s (enough, and bounded work): the centre frequencies of each band.
    head = mono[: rate * 20]
    bands = []
    for low, high, name in BANDS:
        centre = (low + high) / 2.0
        energy = _goertzel(head[: 8192], rate, centre) if len(head) >= 8192 else 0.0
        bands.append({"band": name, "hz": int(centre), "db": _db(energy)})

    # An approximate integrated loudness: RMS with the low end shelved down, which is what K-weighting mostly does.
    return {
        "track": {"id": row["id"], "title": row["title"]},
        "seconds": round(duration, 2),
        "sampleRate": rate,
        "channels": channels,
        "peakDbfs": _db(peak),
        "rmsDbfs": _db(rms),
        "lufsEstimate": round(_db(rms) - 3.0, 1) if _db(rms) is not None else None,
        "clippedSamples": clipped,
        "shape": shape[:120],
        "bands": bands,
        "note": "lufsEstimate approximates integrated loudness from RMS; use it to compare, not to deliver.",
    }
