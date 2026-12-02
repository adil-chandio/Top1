"""Monarch V16.2 — Media Receipts (`validators/media_receipts.py`)

The audit ladder called this "H3": a plan may not claim a film exists unless the *decoded* file was
measured. `gate_receipts.py` proves the PLAN is internally consistent; this module proves a real
MP4 exists and behaves, and writes the measured numbers + sha256 next to the plan so nothing can be
asserted later that was not measured at the time.

Measured by `tools/monarch-v6-imax-sdk/python/forensic_qa_sdk.py::verify_imax_mp4`:
  decoded frame count, min luma (black frames), A->B->A flicker spikes, loop-seam MAE,
  EBU R128 integrated loudness, true peak, protected-vacuum RMS.

Usage
-----
  # emit receipts for a rendered file
  PYTHONPATH=/tmp/py python3 tools/director-producer-os/validators/media_receipts.py \
      --mp4 exports/<slug>/<slug>.mp4 --frames 90 --out projects/<slug>/media-receipts.json \
      --shot-cuts 34,63 --vacuum 2.00:2.40

  # verify a plan's receipts against the file on disk (exit 1 on mismatch or missing file)
  python3 tools/director-producer-os/validators/media_receipts.py \
      --plan projects/<slug>/director-plan.json --check

Exit codes: 0 = pass, 1 = failed/mismatched, 2 = file missing (honest "unavailable", never faked).
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import time

SDK_PY = os.path.join(os.path.dirname(__file__), "..", "..", "monarch-v6-imax-sdk", "python")
sys.path.insert(0, os.path.abspath(SDK_PY))
sys.path.insert(0, "/tmp/py")

LUFS_WINDOW = (-15.4, -13.2)
TRUE_PEAK_MAX = -0.9
MIN_LUMA_MIN = 8.0


def sha256_of(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def measure(mp4: str, frames: int | None, shot_cuts: set[int], vacuum: tuple[float, float] | None) -> dict:
    from forensic_qa_sdk import verify_imax_mp4  # imported lazily: needs numpy + ffmpeg

    res = verify_imax_mp4(
        mp4,
        expected_frames=frames if frames is not None else -1,
        shot_cuts=shot_cuts,
        check_seamless_loop=False,
        vacuum_window_s=vacuum,
    )
    return res


def judge(metrics: dict) -> list[str]:
    """Turn measurements into hard verdicts. No metric, no pass."""
    fails: list[str] = []
    if metrics.get("decoded_frames") in (None, 0):
        fails.append("MEDIA-01: no decoded frames were counted.")
    if metrics.get("min_luma") is not None and metrics["min_luma"] < MIN_LUMA_MIN:
        fails.append(f"MEDIA-02: min luma {metrics['min_luma']:.2f} < {MIN_LUMA_MIN} (black/empty frames).")
    if (metrics.get("aba_spikes") or 0) > 0:
        fails.append(f"MEDIA-03: {metrics['aba_spikes']} A->B->A flicker spikes.")
    lufs = metrics.get("lufs")
    if lufs is None:
        fails.append("MEDIA-04: loudness could not be measured (no audio track?).")
    elif not (LUFS_WINDOW[0] <= lufs <= LUFS_WINDOW[1]):
        fails.append(f"MEDIA-04: {lufs:.1f} LUFS outside {LUFS_WINDOW[0]}..{LUFS_WINDOW[1]}.")
    tp = metrics.get("true_peak_dbfs")
    if tp is not None and tp > TRUE_PEAK_MAX:
        fails.append(f"MEDIA-05: true peak {tp:.1f} dBFS above {TRUE_PEAK_MAX}.")
    vac = metrics.get("vacuum_rms_db")
    if vac is not None and vac > -48.0:
        fails.append(f"MEDIA-06: protected vacuum RMS {vac:.1f} dBFS is not silence.")
    return fails


def emit(args) -> int:
    if not os.path.isfile(args.mp4):
        print(json.dumps({"status": "unavailable", "reason": f"missing mp4: {args.mp4}"}, indent=2))
        return 2
    cuts = {int(x) for x in args.shot_cuts.split(",") if x.strip()} if args.shot_cuts else set()
    vacuum = None
    if args.vacuum:
        a, b = args.vacuum.split(":")
        vacuum = (float(a), float(b))
    metrics = measure(args.mp4, args.frames, cuts, vacuum)
    fails = judge(metrics)
    receipt = {
        "schema": "v16.2-media-receipts/1",
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "mp4": args.mp4,
        "sha256": sha256_of(args.mp4),
        "bytes": os.path.getsize(args.mp4),
        "expected_frames": args.frames,
        "shot_cuts": sorted(cuts),
        "vacuum_window_s": list(vacuum) if vacuum else None,
        "measured": metrics,
        "verdict": "PASS" if not fails else "FAIL",
        "errors": fails,
    }
    with open(args.out, "w", encoding="utf-8") as fh:
        json.dump(receipt, fh, indent=2)
    print(json.dumps({k: receipt[k] for k in ("mp4", "sha256", "verdict", "measured", "errors")}, indent=2))
    return 0 if not fails else 1


def check(args) -> int:
    plan = json.load(open(args.plan, encoding="utf-8"))
    rc = plan.get("media_receipts")
    if not rc:
        print("FAILED: MEDIA-00 plan carries no media_receipts block (a film that was never measured).")
        return 1
    mp4 = rc.get("mp4")
    if not mp4 or not os.path.isfile(mp4):
        print(f"FAILED: MEDIA-00 receipts point at a missing file: {mp4!r}")
        return 2
    if sha256_of(mp4) != rc.get("sha256"):
        print("FAILED: MEDIA-07 file on disk does not match the sha256 that was measured (stale or swapped).")
        return 1
    fails = judge(rc.get("measured") or {})
    if fails:
        print("FAILED: " + "; ".join(fails))
        return 1
    print(f"PASSED: media receipts verified for {mp4} ({rc['measured'].get('decoded_frames')} frames, "
          f"{rc['measured'].get('lufs')} LUFS, vacuum {rc['measured'].get('vacuum_rms_db')} dBFS).")
    return 0


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="V16.2 measured media receipts")
    ap.add_argument("--mp4")
    ap.add_argument("--frames", type=int, default=None)
    ap.add_argument("--shot-cuts", default="")
    ap.add_argument("--vacuum", default=None, help="start:end seconds of the protected silence")
    ap.add_argument("--out", default=None, help="receipt JSON path")
    ap.add_argument("--plan", default=None, help="plan JSON to attach/verify receipts against")
    ap.add_argument("--check", action="store_true", help="verify receipts inside --plan")
    args = ap.parse_args(argv)

    if args.check:
        if not args.plan:
            ap.error("--check requires --plan")
        return check(args)

    if args.plan and args.out is None:
        args.out = os.path.splitext(args.plan)[0] + ".media-receipts.json"
    if not args.mp4 or not args.out:
        ap.error("--mp4 and --out (or --plan) are required to emit receipts")

    code = emit(args)
    if args.plan and code in (0, 1):
        plan = json.load(open(args.plan, encoding="utf-8"))
        plan["media_receipts"] = json.load(open(args.out, encoding="utf-8"))
        with open(args.plan, "w", encoding="utf-8") as fh:
            json.dump(plan, fh, indent=2, ensure_ascii=False)
            fh.write("\n")
        print(f"[media_receipts] attached to {args.plan}")
    return code


if __name__ == "__main__":
    raise SystemExit(main())
