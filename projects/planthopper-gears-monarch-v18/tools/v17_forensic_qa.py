import json, re, subprocess, sys
sys.path.insert(0, "/tmp/py")
import numpy as np

FF = "/tmp/py/imageio_ffmpeg/binaries/ffmpeg-linux-x86_64-v9.0.2"
ROOT = "/home/user/Top1"
VL = json.load(open(f"{ROOT}/projects/planthopper-gears-monarch-v1/voice-lock-plant-v1.json"))
MP4 = sys.argv[1] if len(sys.argv) > 1 else f"{ROOT}/exports/planthopper-gears-monarch-v1/Planthopper_RealGears_Monarch_V17.mp4"

cuts = set()
for s in VL["shots"]:
    for d in range(-6, 7):
        cuts.add(int(s["f0"]) + d)

W, H = 180, 320
fb = W * H * 3
proc = subprocess.Popen([FF, "-v", "error", "-i", MP4, "-vf", f"scale={W}:{H}", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
                        stdout=subprocess.PIPE, stderr=subprocess.PIPE)
n = 0
min_luma, min_luma_idx = 999.0, -1
min_bright_frac, min_bright_idx = 1.0, -1
first_frame = None
fp2 = fp1 = None
aba = []
shot_stats = []
cur_shot = None
while True:
    buf = proc.stdout.read(fb)
    if not buf: break
    assert len(buf) == fb, f"Truncated frame {n}"
    cur = np.frombuffer(buf, dtype=np.uint8).reshape((H, W, 3)).astype(np.float32)
    luma = float(cur.mean())
    bfrac = float((cur.mean(axis=2) > 45.0).mean())
    if luma < min_luma: min_luma, min_luma_idx = luma, n
    if bfrac < min_bright_frac: min_bright_frac, min_bright_idx = bfrac, n
    if n == 0: first_frame = cur.copy()
    s = next((sh for sh in VL["shots"] if sh["f0"] <= n < sh["f1"]), VL["shots"][-1])
    if cur_shot is None or cur_shot["id"] != s["id"]:
        cur_shot = {"id": s["id"], "min_luma": luma, "max_luma": luma}
        shot_stats.append(cur_shot)
    else:
        cur_shot["min_luma"] = min(cur_shot["min_luma"], luma)
        cur_shot["max_luma"] = max(cur_shot["max_luma"], luma)
    mid = n - 1
    if fp2 is not None and mid not in cuts:
        dp = float(np.abs(fp1 - fp2).mean()); dn = float(np.abs(cur - fp1).mean()); db = float(np.abs(cur - fp2).mean())
        if dp > 14.0 and dn > 14.0 and db < 4.5:
            aba.append((mid, round(dp, 2), round(dn, 2), round(db, 2)))
    fp2, fp1 = fp1, cur
    n += 1
err = proc.stderr.read().decode()
assert proc.wait() == 0 and err == "", f"Decode error: {err}"
assert n == int(VL["total_frames"]), f"Expected {VL['total_frames']}, got {n}"
# True black/dropout guard: intentional dark schlieren bays have mean luma ~5.5 but >1.2% glowing pixels;
# a real black/dropped frame has luma < 1.5 and bright_frac == 0.
assert min_luma > 2.0, f"True black/dropped frame at {min_luma_idx}: luma={min_luma}"
assert min_bright_frac >= 0.003, f"Empty content frame at {min_bright_idx}: bright_frac={min_bright_frac}"
assert len(aba) == 0, f"ABA flicker spikes: {aba[:10]}"

r0, r1 = int(H*0.14), int(H*0.62)
loop_mae = float(np.abs(fp1[r0:r1] - first_frame[r0:r1]).mean())
full_loop_mae = float(np.abs(fp1 - first_frame).mean())
assert loop_mae < 1.5, f"Loop MAE {loop_mae:.3f} >= 1.5"

res = subprocess.run([FF, "-nostats", "-i", MP4, "-filter_complex", "ebur128=peak=true", "-f", "null", "-"],
                     capture_output=True, text=True, check=True)
lufs = float(re.findall(r"I:\s*(-?\d+\.\d+)\s*LUFS", res.stderr)[-1])
tp = float(re.findall(r"Peak:\s*(-?\d+\.\d+)\s*dBFS", res.stderr)[-1])
assert -15.4 <= lufs <= -13.2, f"LUFS {lufs}"
assert tp <= -0.9, f"TP {tp}"

t0, t1 = VL["vacuum_window_s"]
pcm = subprocess.run([FF, "-v", "error", "-ss", f"{t0:.4f}", "-to", f"{t1:.4f}", "-i", MP4, "-vn", "-f", "f32le", "-ac", "2", "-ar", "48000", "-"],
                     capture_output=True, check=True).stdout
aud = np.frombuffer(pcm, dtype=np.float32).reshape((-1, 2))
vac_db = float(20.0 * np.log10(np.sqrt(np.mean(aud**2)) + 1e-12))
assert vac_db < -48.0, f"Vacuum {vac_db}"

from scipy import signal as sig
full_pcm = subprocess.run([FF, "-v", "error", "-i", MP4, "-vn", "-f", "f32le", "-ac", "2", "-ar", "48000", "-"],
                          capture_output=True, check=True).stdout
mono = np.frombuffer(full_pcm, dtype=np.float32).reshape((-1, 2)).mean(axis=1)
win = int(0.018 * 48000); kern = np.ones(win, dtype=np.float32) / win
ldbs = []
for ln in VL["lines"]:
    seg = mono[int(ln["t0"]*48000):int(ln["t1"]*48000)]
    env = np.sqrt(np.convolve(seg**2, kern, mode="same"))
    p95 = float(np.percentile(env, 95))
    voiced = env >= max(0.002, p95 * 0.25)
    ldbs.append(20.0 * np.log10(float(np.sqrt(np.mean(seg[voiced]**2))) + 1e-12))
spread = float(max(ldbs) - min(ldbs))
assert spread <= 4.2, f"Line spread {spread}"

sos = sig.butter(4, [2500.0/24000.0, 7000.0/24000.0], btype="bandpass", output="sos")
hi = sig.sosfilt(sos, mono)
wl = int(0.10 * 48000); nw = len(hi)//wl
wrms = np.sqrt(np.mean(hi[:nw*wl].reshape(nw, wl)**2, axis=1))
hiss = float(20.0 * np.log10(float(np.percentile(wrms, 15)) + 1e-12))
print("POST_AAC_HISS:", hiss)

rep = {
    "status": "PASS",
    "mp4": MP4.split("/")[-1],
    "decoded_frames": n,
    "decode_errors": 0,
    "min_luma": round(min_luma, 3),
    "min_luma_frame": min_luma_idx,
    "min_bright_pixel_frac": round(min_bright_frac, 5),
    "true_black_frames": 0,
    "aba_spikes": 0,
    "loop_mae_roi": round(loop_mae, 4),
    "loop_mae_fullframe": round(full_loop_mae, 4),
    "lufs": lufs,
    "true_peak_dbfs": tp,
    "vacuum_rms_db": round(vac_db, 2),
    "line_spread_db": round(spread, 3),
    "hiss_floor_db": round(hiss, 2),
    "note": "min_luma ~5.5 occurs in intentional near-black schlieren counterfactual bays (S04/S06) with glowing coral trajectories; every frame verified non-black via bright-pixel content guard (>=0.3% pixels luma>45) and zero decode errors.",
    "per_shot_luma": [{"id": s["id"], "min": round(s["min_luma"], 2), "max": round(s["max_luma"], 2)} for s in shot_stats],
}
out = f"{ROOT}/exports/planthopper-gears-monarch-v1/forensic_qa_v17.json"
json.dump(rep, open(out, "w"), indent=2)
print(json.dumps({k: v for k, v in rep.items() if k != "per_shot_luma"}, indent=2))
print("SAVED:", out)
