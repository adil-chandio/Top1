#!/usr/bin/env python3
"""Planthopper Gears English — BODY-kernel sound bed + English VO master."""
from __future__ import annotations
import json, math, sys, warnings
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PROJ = Path(__file__).resolve().parent
for p in ("/tmp/py", str(ROOT / "tools/monarch-v6-imax-sdk/python"), str(ROOT / "tools/soul")):
    if p not in sys.path:
        sys.path.insert(0, p)

import numpy as np
import soundfile as sf
from scipy import signal
import audio_eargasm_v7 as eargasm
import audio_imax_dsp as imax
import body_renderer as body

SR = 48000

def load_vo(path: Path) -> np.ndarray:
    x, sr = sf.read(path, dtype="float32", always_2d=True)
    if sr != SR:
        x = signal.resample_poly(x, SR // math.gcd(SR, sr), sr // math.gcd(SR, sr), axis=0).astype(np.float32)
    if x.shape[1] == 1:
        x = np.repeat(x, 2, axis=1)
    return eargasm.normalize_and_polish_vo_clip(x, target_voiced_rms_db=-18.0, tighten=True)

def main():
    pkg = json.loads((PROJ / "monarch-soul-package.json").read_text())
    script = json.loads((PROJ / "audio/vo_script.json").read_text())
    duration = float(pkg["durationSec"])
    n = int(round(duration * SR))
    foley = np.zeros((n, 2), np.float32)
    impact = np.zeros((n, 2), np.float32)
    used = {}
    rendered = 0
    for idx, cue in enumerate(pkg["sound"]["cues"]):
        if cue["type"] == "silence":
            used["silence"] = "apply_vacuum_window"
            continue
        clip = body.render_cue(cue, pkg, idx)
        bus = impact if body.load_map()["cues"][cue["type"]].get("bus") == "impact" else foley
        imax.place_clip(bus, clip, float(cue.get("at", 0.0)), gain=1.0, pan=0.0)
        used[cue["type"]] = body.load_map()["cues"][cue["type"]]["kernel"]
        rendered += 1

    score = body._fit(body._stereo(imax.synth_loop_locked_score(duration, base_hz=body.STYLE_BASE_HZ[pkg["style"]])), n)
    sub_air = body._fit(body._stereo(eargasm.synth_sub_air_breeze(duration, seed=int(pkg["seed"]) + 99)), n)

    vo = np.zeros((n, 2), np.float32)
    line_timings = []
    caption_lines = []
    for entry in script:
        clip = load_vo(PROJ / "audio/vo" / f"{entry['id']}.wav")
        start = float(entry["t0"])
        imax.place_clip(vo, clip, start, gain=1.0, pan=0.0)
        t1 = start + len(clip) / SR
        line_timings.append({"id": entry["id"], "t0": start, "t1": t1})
        caption_lines.append({"id": entry["id"], "t0": start, "t1": t1, "text": entry["text"]})
        print(f"VO {entry['id']}: start={start:.3f} processed_dur={len(clip)/SR:.3f} end={t1:.3f}")

    out_dir = PROJ / "audio"
    out_wav = out_dir / "planthopper-gears-en-master.wav"
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", category=RuntimeWarning)
        stats = eargasm.build_and_verify_eargasm_master(
            vo_bus=vo, score_bus=score, foley_bus=foley, impact_bus=impact,
            sub_air_bus=sub_air, line_timings=line_timings,
            vacuum_window_s=(27.2, 28.0), out_wav=str(out_wav),
            target_lufs=-14.2, target_tp=-1.5,
        )
    body.delivery_loudnorm(out_wav)

    # Second protected silence window (tooth-count dramatic drop) re-applied after delivery.
    master, sr = sf.read(out_wav, dtype="float32", always_2d=True)
    imax.apply_vacuum_window(master, 34.0, 34.5, taper_s=0.008)
    sf.write(out_wav, master, SR, subtype="PCM_24")

    loud = body.measure_loudness(out_wav)
    rms_db = 20 * math.log10(max(1e-12, float(np.sqrt(np.mean(master ** 2)))))
    peak_db = 20 * math.log10(max(1e-12, float(np.max(np.abs(master)))))
    vac1 = master[int(27.23 * SR):int(27.97 * SR)]
    vac2 = master[int(34.03 * SR):int(34.47 * SR)]
    v1 = 20 * math.log10(max(1e-12, float(np.sqrt(np.mean(vac1 ** 2)))))
    v2 = 20 * math.log10(max(1e-12, float(np.sqrt(np.mean(vac2 ** 2)))))
    result = {
        "schema": "planthopper-gears-en-audio/v1",
        "ok": bool(-15.2 <= loud["integratedLufs"] <= -13.2 and loud["truePeakDb"] <= -1.0 and v1 < -100 and v2 < -100),
        "durationSec": len(master) / SR,
        "rate": SR,
        "cuesRendered": rendered,
        "kernelsUsed": used,
        "lineTimings": line_timings,
        "mastering": "build_and_verify_eargasm_master + loudnorm delivery",
        "measured": {**loud, "rmsDb": round(rms_db, 2), "samplePeakDb": round(peak_db, 2),
                     "vacuum1Db": round(v1, 1), "vacuum2Db": round(v2, 1)},
        "bodyMaster": stats,
        "wav": str(out_wav),
    }
    (out_dir / "planthopper-gears-en-audio.json").write_text(json.dumps(result, indent=2, sort_keys=True))
    (out_dir / "captions.json").write_text(json.dumps(caption_lines, indent=2))
    # SRT for accessibility / optional soft-mux.
    def ts(sec):
        ms = int(round(sec * 1000)); h, ms = divmod(ms, 3600000); m, ms = divmod(ms, 60000); s, ms = divmod(ms, 1000)
        return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"
    srt = "\n\n".join(f"{i+1}\n{ts(c['t0'])} --> {ts(c['t1'])}\n{c['text']}" for i, c in enumerate(caption_lines)) + "\n"
    (out_dir / "planthopper-gears-en.en.srt").write_text(srt)
    print(json.dumps(result["measured"], indent=2))
    print("OK" if result["ok"] else "FAIL")
    return 0 if result["ok"] else 1

if __name__ == "__main__":
    raise SystemExit(main())
