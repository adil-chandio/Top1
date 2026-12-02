#!/usr/bin/env python3
"""
Top1 V16.1 gate receipts (`gate_receipts.py`) — evidence that cannot be invented.

Forensic finding (2026-12-02): V16.0 "Invincible" gates were free-text. A plan could write
`"evidence": "trust me, physics is fine"` and still pass V16-06. That is exactly the hole V16
claimed to close, so V16.1 replaces prose with **machine receipts**:

  * `compute_plan_metrics(plan)`  — recomputes the physics/optics/composition metrics from the plan.
  * `build_receipt(...)`          — wraps one measurement in a deterministic, sha256-digested record.
  * `verify_receipt(...)`         — recomputes the digest AND the metric; a tampered or stale
                                    receipt fails with the exact reason.
  * `verify_gate_receipts(plan)`  — every machine-computable gate class MUST be `verification:
                                    "machine"` with a receipt that matches the recomputed value.
  * `probe_media(path)`           — honest media probe (ffprobe/ffmpeg). Reports `unavailable`
                                    with a reason instead of pretending.

Usage:
  python3 tools/director-producer-os/validators/gate_receipts.py <plan.json> [--emit out.json]
  python3 tools/director-producer-os/validators/gate_receipts.py <plan.json> --check
  python3 tools/director-producer-os/validators/gate_receipts.py <plan.json> --media film.mp4
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import shutil
import subprocess
import sys
from typing import Any

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

from v16_chaos_engine import (  # noqa: E402
    V16_ENGINE_ID,
    V16_MIN_ENTROPY_PEAK,
    V16_MAX_SILENCE_ENTROPY,
    V16_MIN_FRAGMENTS,
    compute_negx_composition,
    tabahai_impulse,
)

CINEMA_GATES_MM = {"9:16_short": (20.25, 36.00), "16:9_long": (36.00, 20.25)}
# Gate classes whose metric is derivable from the plan alone. Claiming "attested" for these is a lie.
MACHINE_COMPUTABLE = ("optical_framing", "negx_composition", "chaos_seed", "tabahi_physics")
MIN_MACHINE_GATES = 4
EPS = 1e-6


# --------------------------------------------------------------------------------------------
# 1. Metrics — recomputed from the plan, never read from the plan's prose
# --------------------------------------------------------------------------------------------

def compute_plan_metrics(plan: dict[str, Any]) -> dict[str, float]:
    fmt = plan.get("format", "9:16_short")
    shots = plan.get("shots", []) or []
    cfg = plan.get("v16_chaos_engine", {}) or {}
    metrics: dict[str, float] = {}

    # Optical: worst visible-width margin across the framings where clipping is possible.
    worst_margin = float("inf")
    for s in shots:
        if s.get("shot_size") not in ("EWS", "WS", "MWS", "MS"):
            continue
        cam, look = s["camera_pos_xyz"], s["look_at_xyz"]
        dist = math.sqrt(sum((cam[i] - look[i]) ** 2 for i in range(3)))
        sensor_w = CINEMA_GATES_MM.get(fmt, CINEMA_GATES_MM["9:16_short"])[0]
        vis_w = (2.0 * dist * (sensor_w * 0.5)) / float(s["lens_mm_equiv"])
        worst_margin = min(worst_margin, vis_w / (1.18 * float(s["subject_width_m"])))
    metrics["optical_min_margin_ratio"] = round(0.0 if worst_margin == float("inf") else worst_margin, 4)

    # NegX: worst rest channel + how many enforced shots are inside the hero band.
    negx = cfg.get("negx") or {}
    band = negx.get("subject_band_pct") or [54, 78]
    band_frac = (float(band[0]) / 100.0, float(band[1]) / 100.0)
    min_rest = float(negx.get("min_rest_channel_pct", 24.0))
    exempt = set(negx.get("exempt_shot_ids") or [])
    worst_rest = float("inf")
    checked = 0
    out_of_band = 0
    if negx.get("enabled") is not False and fmt == "9:16_short":
        for s in shots:
            if s.get("id") in exempt:
                continue
            anchor = s.get("subject_anchor_xyz") or s["look_at_xyz"]
            comp = compute_negx_composition(
                s["camera_pos_xyz"], s["look_at_xyz"], anchor, float(s["subject_width_m"]),
                float(s["lens_mm_equiv"]), fmt, band_frac, min_rest,
            )
            checked += 1
            worst_rest = min(worst_rest, comp["restChannelPct"])
            if not comp["inBand"]:
                out_of_band += 1
    metrics["negx_shots_checked"] = checked
    metrics["negx_worst_rest_pct"] = round(0.0 if worst_rest == float("inf") else worst_rest, 4)
    metrics["negx_out_of_band_shots"] = out_of_band

    # Chaos: peak entropy on the curve + worst entropy inside a protected window.
    curve = {e.get("beat_id"): float(e.get("entropy_0_to_1", 0.0)) for e in (cfg.get("entropy_curve") or [])}
    metrics["entropy_peak"] = round(max(curve.values()), 4) if curve else 0.0
    beats = {b.get("beat_id"): b for b in ((plan.get("dramaturgy") or {}).get("beats") or [])}
    windows = ((plan.get("sound_dramaturgy") or {}).get("protected_hud_free_climax_windows_s") or [])
    vacuum = 0.0
    for w in windows:
        for bid, e in curve.items():
            b = beats.get(bid)
            if not b:
                continue
            overlap = min(float(b["t1"]), float(w[1])) - max(float(b["t0"]), float(w[0]))
            if overlap > 1e-4:
                vacuum = max(vacuum, e)
    metrics["vacuum_max_entropy"] = round(vacuum, 4)

    # Tabahi: analytic energy / impulse / fragment count from the declared event.
    tab = cfg.get("tabahai_event") or {}
    if tab:
        imp = tabahai_impulse(
            float(tab.get("mass_kg", 0)), float(tab.get("impact_speed_mps", 0)),
            float(tab.get("restitution", 0)), int(tab.get("fragment_count", 0)),
        )
        metrics["tabahi_energy_j"] = imp["kineticEnergyJ"]
        metrics["tabahi_impulse_ns"] = imp["impulseNs"]
        metrics["tabahi_fragments"] = float(imp["fragmentCount"])
    return metrics


# --------------------------------------------------------------------------------------------
# 2. Receipts — deterministic, digest-bound measurements
# --------------------------------------------------------------------------------------------

def _digest(receipt: dict[str, Any]) -> str:
    body = {k: v for k, v in receipt.items() if k != "digest"}
    blob = json.dumps(body, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    return "sha256:" + hashlib.sha256(blob).hexdigest()


def build_receipt(
    receipt_id: str,
    metric: str,
    value: float,
    comparator: str,
    threshold: float,
    unit: str,
    source: str = "plan:compute_plan_metrics",
) -> dict[str, Any]:
    receipt = {
        "receipt_id": receipt_id,
        "metric": metric,
        "value": round(float(value), 4),
        "unit": unit,
        "comparator": comparator,
        "threshold": float(threshold),
        "source": source,
        "engine": V16_ENGINE_ID,
    }
    receipt["digest"] = _digest(receipt)
    return receipt


def verify_receipt(receipt: dict[str, Any], metrics: dict[str, float] | None = None) -> list[str]:
    errors: list[str] = []
    rid = receipt.get("receipt_id", "<missing>")
    if "digest" not in receipt:
        return [f"receipt '{rid}' has no digest (unsigned receipts are not receipts)."]
    if _digest(receipt) != receipt["digest"]:
        errors.append(f"receipt '{rid}' digest mismatch — the record was edited after it was measured.")
    value = receipt.get("value")
    threshold = receipt.get("threshold")
    comparator = receipt.get("comparator")
    if not isinstance(value, (int, float)) or not isinstance(threshold, (int, float)):
        errors.append(f"receipt '{rid}' needs numeric 'value' and 'threshold'.")
        return errors
    if comparator == "gte" and not float(value) >= float(threshold) - EPS:
        errors.append(f"receipt '{rid}' fails its own gate: {value} is not >= {threshold}.")
    elif comparator == "lte" and not float(value) <= float(threshold) + EPS:
        errors.append(f"receipt '{rid}' fails its own gate: {value} is not <= {threshold}.")
    elif comparator not in ("gte", "lte"):
        errors.append(f"receipt '{rid}' has unknown comparator '{comparator}' (use gte/lte).")
    if metrics is not None:
        metric = receipt.get("metric")
        if metric not in metrics:
            errors.append(f"receipt '{rid}' cites metric '{metric}' that cannot be recomputed from this plan.")
        elif abs(float(metrics[metric]) - float(value)) > 1e-3:
            errors.append(
                f"receipt '{rid}' is stale: it recorded {metric}={value} but the plan now computes "
                f"{metrics[metric]}. Re-emit the receipts."
            )
    return errors


def build_plan_receipts(plan: dict[str, Any], metrics: dict[str, float] | None = None) -> list[dict[str, Any]]:
    """The four receipts every V16 plan can prove without a single render."""
    m = metrics if metrics is not None else compute_plan_metrics(plan)
    cfg = plan.get("v16_chaos_engine", {}) or {}
    negx = cfg.get("negx") or {}
    min_rest = float(negx.get("min_rest_channel_pct", 24.0))
    receipts = [
        build_receipt("rcpt-optical-framing", "optical_min_margin_ratio", m.get("optical_min_margin_ratio", 0.0), "gte", 1.0, "ratio"),
        build_receipt("rcpt-negx-composition", "negx_worst_rest_pct", m.get("negx_worst_rest_pct", 0.0), "gte", min_rest, "percent"),
        build_receipt("rcpt-chaos-peak", "entropy_peak", m.get("entropy_peak", 0.0), "gte", V16_MIN_ENTROPY_PEAK, "entropy"),
        build_receipt("rcpt-chaos-vacuum", "vacuum_max_entropy", m.get("vacuum_max_entropy", 0.0), "lte", V16_MAX_SILENCE_ENTROPY, "entropy"),
        build_receipt("rcpt-tabahi-energy", "tabahi_energy_j", m.get("tabahi_energy_j", 0.0), "gte", 1.0, "joule"),
        build_receipt("rcpt-tabahi-fragments", "tabahi_fragments", m.get("tabahi_fragments", 0.0), "gte", V16_MIN_FRAGMENTS, "count"),
    ]
    return receipts


# --------------------------------------------------------------------------------------------
# 3. Gate verification
# --------------------------------------------------------------------------------------------

def verify_gate_receipts(plan: dict[str, Any], metrics: dict[str, float] | None = None) -> tuple[list[str], dict[str, Any]]:
    cfg = plan.get("v16_chaos_engine")
    if not isinstance(cfg, dict):
        return [], {"active": False}
    m = metrics if metrics is not None else compute_plan_metrics(plan)
    receipts_list = cfg.get("receipts") or []
    receipts: dict[str, dict[str, Any]] = {}
    errors: list[str] = []
    for r in receipts_list:
        rid = r.get("receipt_id")
        if not rid:
            errors.append("V16-06: every receipt needs a receipt_id.")
            continue
        if rid in receipts:
            errors.append(f"V16-06: duplicate receipt id '{rid}'.")
        receipts[rid] = r
        for e in verify_receipt(r, m):
            errors.append(f"V16-06: {e}")

    gates = cfg.get("invincible_gates") or []
    machine = 0
    used: set[str] = set()
    for gate in gates:
        cls = gate.get("gate_class")
        verification = gate.get("verification")
        if verification not in ("machine", "attested"):
            errors.append(
                f"V16-06: gate '{cls}' must declare verification: 'machine' or 'attested' "
                "(silence is how invented evidence used to pass)."
            )
            continue
        if cls in MACHINE_COMPUTABLE and verification != "machine":
            errors.append(
                f"V16-06: gate '{cls}' is machine-computable, so 'attested' is not allowed — "
                "attach the receipt instead of a sentence."
            )
        if verification == "machine":
            rid = gate.get("receipt_id")
            if not rid:
                errors.append(f"V16-06: gate '{cls}' claims machine verification without a receipt_id.")
                continue
            if rid not in receipts:
                errors.append(f"V16-06: gate '{cls}' cites missing receipt '{rid}'.")
                continue
            used.add(rid)
            for extra in gate.get("supporting_receipt_ids") or []:
                if extra not in receipts:
                    errors.append(f"V16-06: gate '{cls}' cites missing supporting receipt '{extra}'.")
                else:
                    used.add(extra)
            machine += 1

    unattached = sorted(set(receipts) - used)
    if unattached:
        errors.append(f"V16-06: receipts not attached to any gate: {unattached}.")
    if machine < MIN_MACHINE_GATES:
        errors.append(
            f"V16-06: only {machine} gate(s) are machine-verified — V16.1 requires at least "
            f"{MIN_MACHINE_GATES} (optical_framing, negx_composition, chaos_seed, tabahi_physics)."
        )
    report = {
        "active": True,
        "machine_gates": machine,
        "attested_gates": len(gates) - machine,
        "receipts": len(receipts),
        "receipt_ids": sorted(receipts),
        "metrics": m,
    }
    return errors, report


# --------------------------------------------------------------------------------------------
# 4. Honest media probe (never invents a measurement)
# --------------------------------------------------------------------------------------------

def _run(cmd: list[str]) -> str:
    proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    if proc.returncode != 0:
        raise RuntimeError((proc.stderr or proc.stdout or "probe failed").strip().splitlines()[-1])
    return proc.stdout


def probe_media(path: str) -> dict[str, Any]:
    """Measure a delivered file. Returns status 'unavailable' + reason when tools are missing."""
    ffprobe = shutil.which("ffprobe")
    ffmpeg = shutil.which("ffmpeg")
    if not ffprobe or not ffmpeg:
        return {
            "status": "unavailable",
            "reason": "ffprobe/ffmpeg not found on PATH — no media claim is made.",
            "path": path,
        }
    if not os.path.isfile(path):
        return {"status": "unavailable", "reason": f"file not found: {path}", "path": path}
    out = _run([ffprobe, "-v", "error", "-select_streams", "v:0", "-count_frames",
                "-show_entries", "stream=width,height,r_frame_rate,nb_read_frames", "-of", "json", path])
    stream = (json.loads(out).get("streams") or [{}])[0]
    num, _, den = str(stream.get("r_frame_rate", "0/1")).partition("/")
    fps = float(num) / float(den or 1) if float(den or 1) else 0.0
    loud = _run([ffmpeg, "-hide_banner", "-nostats", "-i", path, "-map", "0:a:0",
                 "-af", "loudnorm=print_format=json", "-f", "null", "-"])
    start = loud.rfind("{")
    measured = json.loads(loud[start:]) if start >= 0 else {}
    return {
        "status": "measured",
        "path": path,
        "width": stream.get("width"),
        "height": stream.get("height"),
        "fps": round(fps, 4),
        "frames": int(stream.get("nb_read_frames") or 0),
        "lufs": float(measured.get("input_i", float("nan"))),
        "true_peak_dbtp": float(measured.get("input_tp", float("nan"))),
    }


# --------------------------------------------------------------------------------------------
# CLI
# --------------------------------------------------------------------------------------------

def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="V16.1 machine receipts for Top1 director plans")
    ap.add_argument("plan_json")
    ap.add_argument("--emit", help="write the computed receipt list to this JSON path")
    ap.add_argument("--check", action="store_true", help="verify the receipts already inside the plan")
    ap.add_argument("--media", help="probe a delivered media file (honest: reports unavailable)")
    args = ap.parse_args(argv)

    plan = json.load(open(args.plan_json, "r", encoding="utf-8"))
    metrics = compute_plan_metrics(plan)

    if args.emit:
        receipts = build_plan_receipts(plan, metrics)
        with open(args.emit, "w", encoding="utf-8") as fh:
            json.dump({"project_id": plan.get("project_id"), "receipts": receipts, "metrics": metrics}, fh, indent=2)
            fh.write("\n")
        print(f"emitted {len(receipts)} receipts -> {args.emit}")

    if args.media:
        print(json.dumps(probe_media(args.media), indent=2))

    errors, report = verify_gate_receipts(plan, metrics)
    for e in errors:
        print(f"[ERROR] {e}")
    if not args.emit:
        print(json.dumps(report, indent=2, sort_keys=True))
    if args.check:
        print("PASSED: receipts verified." if not errors else f"FAILED: {len(errors)} receipt problem(s).")
        return 1 if errors else 0
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
