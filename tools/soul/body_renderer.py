#!/usr/bin/env python3
"""Monarch SOUL -> BODY bridge: render a SOUL package cue sheet on the BODY's
Python eargasm kernels (48 kHz stereo), then master through the V7 printmaster.

The Node engine (`tools/soul/sfx-engine.mjs`) remains the always-runnable draft /
reference mix. This module is the heavy-DSP render: every cue type is mapped in
`body-kernel-map.json` to a real kernel in
`tools/monarch-v6-imax-sdk/python/{audio_eargasm_v7,audio_singularity_v14,audio_imax_dsp}.py`.

Usage:
    python3 tools/soul/body_renderer.py <monarch-soul-package.json> --out <dir>
    python3 tools/soul/body_renderer.py --check-map

Outputs (under --out):
    monarch-body-mix.wav       48 kHz stereo PCM_24, BODY-kernel master
    monarch-body-render.json   kernel usage + measured LUFS / true peak / RMS

Deterministic: per-cue seeds derive from (package seed, cue index, cue time).
"""
from __future__ import annotations

import argparse
import json
import math
import sys
import warnings
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MAP_PATH = Path(__file__).resolve().with_name("body-kernel-map.json")
PY_DSP_DIR = ROOT / "tools" / "monarch-v6-imax-sdk" / "python"

for candidate in ("/tmp/py", str(PY_DSP_DIR)):
    if candidate not in sys.path:
        sys.path.insert(0, candidate)

try:
    import numpy as np
    from scipy import signal
    import soundfile as sf
except Exception as exc:  # pragma: no cover - environment guard
    print(json.dumps({
        "ok": False,
        "error": f"BODY DSP runtime missing ({exc}). Run: bash tools/monarch-v6-imax-sdk/bootstrap_v6_runtime.sh",
    }))
    raise SystemExit(2)

import audio_eargasm_v7 as eargasm
import audio_imax_dsp as imax
import audio_singularity_v14 as singularity

SR = 48000
MODULES = {"eargasm": eargasm, "singularity": singularity, "imax": imax}

# Fallback defaults for packages written before cueDefaults was embedded.
FALLBACK_DEFAULTS = {
    "impact-hard": (1.5, -2), "impact-soft": (0.9, -6), "sub-drop": (1.3, -4),
    "whoosh": (0.62, -9), "riser": (2.2, -12), "downlifter": (1.4, -12),
    "braam": (2.6, -7), "glass-shatter": (1.4, -6), "glass-tick": (0.3, -14),
    "tick": (0.12, -13), "click": (0.09, -16), "snap": (0.16, -11),
    "splash": (0.9, -7), "bubble": (0.14, -18), "drip": (0.2, -18),
    "friction": (0.8, -15), "electric": (0.7, -17), "servo": (0.55, -16),
    "heartbeat": (1.1, -10), "tension-pulse": (2.5, -14), "shimmer": (1.8, -19),
    "sweep-up": (0.9, -15), "sweep-down": (0.9, -15), "boom-low": (2.4, -8),
    "stinger": (0.6, -8),
}

STYLE_BASE_HZ = {
    "tension": 55.0,
    "wonder": 65.41,
    "mechanical": 49.0,
    "emotional": 55.0,
    "nature": 61.74,
}


def load_map() -> dict:
    return json.loads(MAP_PATH.read_text())


def _stereo(x) -> np.ndarray:
    arr = np.asarray(x, dtype=np.float32)
    if arr.ndim == 1:
        arr = np.stack([arr, arr], axis=1)
    return arr


def _fit(arr: np.ndarray, frames: int) -> np.ndarray:
    if len(arr) >= frames:
        return arr[:frames]
    return np.pad(arr, ((0, frames - len(arr)), (0, 0)))


def _cue_defaults(pkg: dict, cue_type: str) -> dict:
    embedded = (pkg.get("sound", {}).get("cueDefaults") or {}).get(cue_type)
    if embedded:
        return embedded
    dur, gain = FALLBACK_DEFAULTS.get(cue_type, (0.5, -12))
    return {"dur": dur, "gainDb": gain}


def _call_kernel(entry: dict, cue: dict, dur: float, seed: int) -> np.ndarray:
    """Dispatch one mapped kernel with cue-aware parameters."""
    mod = MODULES[entry["module"]]
    fn = getattr(mod, entry["kernel"])
    pitch = float(cue.get("pitch", 1.0))
    k = entry["kernel"]

    if k == "synth_clean_sub_impact":
        return fn(dur_s=dur, root_hz=float(entry.get("rootHz", 41.2)) * pitch)
    if k == "synth_strouhal_whoosh":
        pan_dir = -1.0 if cue.get("panPath") == "r2l" else 1.0
        return fn(dur_s=dur, peak_hz=float(entry.get("peakHz", 340.0)) * pitch, pan_dir=pan_dir, seed=seed)
    if k == "shepard_riser":
        return fn(dur_s=dur, seed=seed)
    if k == "reverse_suction_vacuum_drop":
        hold = min(0.28, dur * 0.3)
        return fn(riser_s=max(0.08, dur - hold), silence_hold_s=hold, seed=seed)
    if k == "cinematic_sub_braam_horn":
        return fn(duration_s=dur, f0_hz=float(entry.get("f0Hz", 55.0)) * pitch, drive=float(entry.get("drive", 2.4)), sr=SR)
    if k == "crystalline_shatter_burst":
        return fn(duration_s=dur, n_shards=int(entry.get("shards", 18)), sr=SR, seed=seed)
    if k == "crisp_mechanical_ratchet_click":
        return fn(
            n_clicks=int(entry.get("clicks", 1)),
            spacing_s=float(entry.get("spacing", 0.055)),
            metallic=float(entry.get("metallic", 0.5)),
            sr=SR,
            seed=seed,
        )
    if k == "tactile_paper_dossier_snap":
        return fn(duration_s=dur, sr=SR, seed=seed)
    if k == "visceral_wet_squelch":
        return fn(duration_s=dur, viscosity=float(entry.get("viscosity", 0.65)), sr=SR, seed=seed)
    if k == "synth_phisem_brush_and_grains":
        pan_start, pan_end = (-0.35, 0.35) if cue.get("panPath") != "r2l" else (0.35, -0.35)
        return fn(dur_s=dur, pan_start=pan_start, pan_end=pan_end, seed=seed)
    if k == "metallic_blade_shing":
        return fn(duration_s=dur, f_root_hz=float(entry.get("fRootHz", 1480.0)) * pitch, sr=SR)
    if k == "neural_heartbeat_thump":
        period = 60.0 / 72.0
        beats = max(1, int(round(dur / period)))
        return fn(bpm=72.0, beats=beats, sr=SR)
    if k == "synth_bowed_warm_cello_pad":
        st = _stereo(fn(float(entry.get("freqHz", 73.42)) * pitch, dur))
        t = np.arange(len(st), dtype=np.float32) / SR
        trem = 0.78 + 0.22 * np.sin(2.0 * math.pi * 8.0 * t)
        return st * trem[:, None].astype(np.float32)
    if k == "synth_marimba_bar":
        return fn(float(entry.get("freqHz", 1318.5)) * pitch, dur_s=dur, pan=float(cue.get("pan", 0.0)))
    if k == "hyper_speed_ramp_whoosh":
        return fn(
            duration_s=dur,
            pan_start=float(entry.get("panStart", -0.75)),
            pan_end=float(entry.get("panEnd", 0.75)),
            pitch_hz=340.0 * pitch,
            sr=SR,
            seed=seed,
        )
    raise KeyError(f"no adapter for kernel {k}")


def _automation(st: np.ndarray, cue: dict) -> np.ndarray:
    """Honor cue pan / panPath / width / distance on top of the kernel render."""
    n = len(st)
    out = st.astype(np.float32, copy=True)
    width = float(cue.get("width", 0.0))
    if width > 0:
        mid = (out[:, 0] + out[:, 1]) * 0.5
        side = (out[:, 0] - out[:, 1]) * 0.5 * (0.8 + 0.6 * width)
        out = np.stack([mid + side, mid - side], axis=1)

    path = cue.get("panPath")
    base_pan = cue.get("pan")
    pan = None
    if path == "l2r":
        pan = np.linspace(-0.75, 0.75, n, dtype=np.float32)
    elif path == "r2l":
        pan = np.linspace(0.75, -0.75, n, dtype=np.float32)
    elif path == "orbit":
        pan = (0.8 * np.sin(np.linspace(0.0, math.pi, n, dtype=np.float32))).astype(np.float32)
    elif base_pan is not None:
        pan = np.full(n, float(base_pan), dtype=np.float32)
    if pan is not None:
        angle = (np.clip(pan, -1.0, 1.0) + 1.0) * (math.pi * 0.25)
        gl = np.cos(angle) * math.sqrt(2.0)
        gr = np.sin(angle) * math.sqrt(2.0)
        out = np.stack([out[:, 0] * gl, out[:, 1] * gr], axis=1).astype(np.float32)

    distance = float(cue.get("distance", 0.0))
    if distance > 0.05:
        cutoff = max(1800.0, 14000.0 - 11000.0 * distance)
        sos = signal.butter(2, cutoff / (SR * 0.5), btype="low", output="sos")
        out = signal.sosfilt(sos, out, axis=0).astype(np.float32)
        out *= max(0.15, 1.0 - 0.55 * distance)
    return out


def render_cue(cue: dict, pkg: dict, index: int) -> np.ndarray:
    cue_type = cue["type"]
    entry = load_map()["cues"][cue_type]
    defaults = _cue_defaults(pkg, cue_type)
    dur = float(cue.get("dur", defaults.get("dur", 0.5)))
    dur = max(0.02, min(dur, 12.0))
    frames = max(64, int(round(dur * SR)))
    seed = (int(pkg.get("seed", 7)) * 1000003 + index * 9176 + int(round(float(cue.get("at", 0)) * 1000))) & 0x7FFFFFFF

    st = _stereo(_call_kernel(entry, cue, dur, seed))
    st = _fit(st, frames)
    st = imax.fade_io(st, 0.005, 0.025)
    st = _automation(st, cue)

    gain_db = float(cue.get("gainDb", defaults.get("gainDb", -12)))
    gain = (10.0 ** (gain_db / 20.0)) * float(entry.get("gainScale", 1.0))
    return (st * gain).astype(np.float32)


def measure_loudness(path: Path) -> dict:
    """Independent post-master EBU R128 measurement via ffmpeg loudnorm."""
    import re
    import subprocess

    ffmpeg = imax.find_ffmpeg()
    proc = subprocess.run(
        [ffmpeg, "-hide_banner", "-i", str(path), "-af", "loudnorm=I=-14.2:TP=-1.5:LRA=9:print_format=json", "-f", "null", "-"],
        capture_output=True, text=True, check=True,
    )
    match = re.search(r"\{\s*\"input_i\".*?\}", proc.stderr, flags=re.DOTALL)
    if not match:
        raise RuntimeError(f"loudnorm measurement failed: {proc.stderr[-400:]}")
    data = json.loads(match.group(0))
    return {
        "integratedLufs": float(data["input_i"]),
        "truePeakDb": float(data["input_tp"]),
        "lra": float(data["input_lra"]),
        "threshold": float(data["input_thresh"]),
    }


def delivery_loudnorm(path: Path, target_i: float = -14.2, target_tp: float = -1.2) -> None:
    """Final delivery calibration: dynamic EBU R128 pass that lands the integrated
    loudness on target while keeping true peak safely under the -1.0 dBTP law.

    The linear printmaster inside `build_and_verify_eargasm_master` can undershoot
    integrated loudness on high-crest-factor material because it must respect the
    true-peak ceiling. This dynamic pass uses the remaining headroom. Digital
    vacuum stays digital silence: zero samples in -> zero samples out.
    """
    import subprocess

    ffmpeg = imax.find_ffmpeg()
    tmp = path.with_name(path.stem + ".delivery.wav")
    subprocess.run(
        [
            ffmpeg, "-y", "-hide_banner", "-i", str(path),
            "-af", f"loudnorm=I={target_i}:TP={target_tp}:LRA=9",
            "-ar", str(SR), "-c:a", "pcm_s24le", str(tmp),
        ],
        capture_output=True, text=True, check=True,
    )
    tmp.replace(path)


def render_body(pkg: dict, out_dir: Path) -> dict:
    out_dir.mkdir(parents=True, exist_ok=True)
    duration = float(pkg.get("durationSec", 30))
    n_frames = int(round(duration * SR))
    cues = pkg.get("sound", {}).get("cues", [])
    kernel_map = load_map()

    foley = np.zeros((n_frames, 2), dtype=np.float32)
    impact = np.zeros((n_frames, 2), dtype=np.float32)
    used = {}
    rendered = 0
    vacuum_window = (0.0, 0.0)

    for index, cue in enumerate(cues):
        cue_type = cue.get("type")
        if cue_type == "silence":
            dur = float(cue.get("dur", 0.18))
            if vacuum_window == (0.0, 0.0):
                vacuum_window = (float(cue.get("at", 0.0)), float(cue.get("at", 0.0)) + dur)
            used[cue_type] = "apply_vacuum_window"
            continue
        if cue_type not in kernel_map["cues"]:
            raise KeyError(f"cue type {cue_type!r} has no BODY kernel mapping")
        clip = render_cue(cue, pkg, index)
        bus_name = kernel_map["cues"][cue_type].get("bus", "foley")
        bus = impact if bus_name == "impact" else foley
        start = int(round(float(cue.get("at", 0.0)) * SR))
        imax.place_clip(bus, clip, start / SR, gain=1.0, pan=0.0)
        used[cue_type] = kernel_map["cues"][cue_type]["kernel"]
        rendered += 1

    style = pkg.get("style", "tension")
    score = imax.synth_loop_locked_score(duration, base_hz=STYLE_BASE_HZ.get(style, 55.0))
    score = _fit(_stereo(score), n_frames)
    if duration >= 0.5:
        sub_air = _fit(_stereo(eargasm.synth_sub_air_breeze(duration, seed=int(pkg.get("seed", 7)) + 99)), n_frames)
    else:
        sub_air = np.zeros((n_frames, 2), dtype=np.float32)
    vo = np.zeros((n_frames, 2), dtype=np.float32)

    out_wav = out_dir / "monarch-body-mix.wav"
    line_timings = [{"id": "program", "t0": 0.0, "t1": duration}]
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", category=RuntimeWarning)
        master_stats = eargasm.build_and_verify_eargasm_master(
            vo_bus=vo,
            score_bus=score,
            foley_bus=foley,
            impact_bus=impact,
            sub_air_bus=sub_air,
            line_timings=line_timings,
            vacuum_window_s=vacuum_window,
            out_wav=str(out_wav),
            target_lufs=-14.2,
            target_tp=-1.5,
        )

    # Delivery calibration after the BODY printmaster + vacuum re-apply.
    delivery_loudnorm(out_wav)

    master, sr = sf.read(out_wav, dtype="float32", always_2d=True)
    loud = measure_loudness(out_wav)
    rms_db = 20.0 * math.log10(max(1e-12, float(np.sqrt(np.mean(master ** 2)))))
    peak_db = 20.0 * math.log10(max(1e-12, float(np.max(np.abs(master)))))
    vac_t0, vac_t1 = vacuum_window
    if vac_t1 > vac_t0 + 0.05:
        vac_seg = master[int((vac_t0 + 0.03) * SR):int((vac_t1 - 0.03) * SR)]
        final_vacuum_db = 20.0 * math.log10(max(1e-12, float(np.sqrt(np.mean(vac_seg ** 2))))) if len(vac_seg) else -240.0
    else:
        final_vacuum_db = -240.0
    lufs_ok = -15.2 <= loud["integratedLufs"] <= -13.2
    tp_ok = loud["truePeakDb"] <= -1.0

    stats = {
        "schema": "monarch-soul-body-render/v1",
        "ok": bool(lufs_ok and tp_ok),
        "package": str(pkg.get("slug", "unknown")),
        "seed": int(pkg.get("seed", 7)),
        "style": style,
        "rate": SR,
        "channels": 2,
        "frames": int(len(master)),
        "durationSec": len(master) / SR,
        "cuesRendered": rendered,
        "kernelsUsed": used,
        "vacuumWindow": list(vacuum_window),
        "mastering": "build_and_verify_eargasm_master",
        "deliveryPass": "loudnorm dynamic I=-14.2 TP=-1.2",
        "ducking": "lookahead_sidechain_duck",
        "finalVacuumDb": round(final_vacuum_db, 1),
        "measured": {
            "integratedLufs": round(loud["integratedLufs"], 2),
            "truePeakDb": round(loud["truePeakDb"], 2),
            "samplePeakDb": round(peak_db, 2),
            "rmsDb": round(rms_db, 2),
            "lra": round(loud["lra"], 2),
            "lufsTarget": -14.2,
            "truePeakGuard": -1.0,
            "lufsOk": lufs_ok,
            "truePeakOk": tp_ok,
        },
        "bodyMaster": {
            "inputI": master_stats.get("input_i"),
            "peakDb": master_stats.get("peak_db"),
            "vacuumDb": master_stats.get("vacuum_db"),
            "stationaryHissFloorDb": master_stats.get("stationary_hiss_floor_db"),
        },
        "wav": str(out_wav),
        "deterministic": True,
    }
    (out_dir / "monarch-body-render.json").write_text(json.dumps(stats, indent=2, sort_keys=True))
    return stats


def check_map() -> dict:
    kernel_map = load_map()
    missing = []
    for cue_type, entry in kernel_map["cues"].items():
        mod = MODULES.get(entry["module"])
        if mod is None or not hasattr(mod, entry["kernel"]):
            missing.append(f"{cue_type}->{entry['module']}.{entry['kernel']}")
    for name, entry in kernel_map["special"].items():
        mod = MODULES.get(entry["module"])
        if mod is None or not hasattr(mod, entry["kernel"]):
            missing.append(f"{name}->{entry['module']}.{entry['kernel']}")
    for name, rel in kernel_map["modules"].items():
        if not (ROOT / rel).exists():
            missing.append(f"module-file:{name}:{rel}")
    return {"ok": not missing, "cueMappings": len(kernel_map["cues"]), "missing": missing}


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Render SOUL cues on BODY eargasm kernels")
    parser.add_argument("package", nargs="?", help="monarch-soul-package.json")
    parser.add_argument("--out", default=None, help="output directory (default: package directory)")
    parser.add_argument("--check-map", action="store_true", help="verify every mapped kernel exists")
    args = parser.parse_args(argv)

    if args.check_map:
        result = check_map()
        print(json.dumps(result))
        return 0 if result["ok"] else 1
    if not args.package:
        parser.error("package path is required unless --check-map is used")

    pkg_path = Path(args.package).resolve()
    pkg = json.loads(pkg_path.read_text())
    out_dir = Path(args.out).resolve() if args.out else pkg_path.parent
    stats = render_body(pkg, out_dir)
    print(json.dumps(stats, sort_keys=True))
    return 0 if stats["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())