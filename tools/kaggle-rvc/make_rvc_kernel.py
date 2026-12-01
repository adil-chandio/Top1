#!/usr/bin/env python3
"""Package rvc_train_kernel.py as a private Kaggle GPU kernel.

The voice is NOT embedded (Kaggle SaveKernel rejects large payloads with
HTTP 400). The kernel attaches a PRIVATE dataset via `dataset_sources`,
mounted at /kaggle/input at runtime. Refuses broken kernels.
"""
import argparse
import ast
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
KERNEL = ROOT / "tools/kaggle-rvc/rvc_train_kernel.py"

def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--user", required=True, help="Kaggle handle of the dataset owner")
    ap.add_argument("--slug", default="monarch-rvc-train")
    ap.add_argument("--dataset", default="monarch-voice-data", help="private voice dataset slug")
    ap.add_argument("--assets-dataset", default="monarch-rvc-assets", help="private pre-staged assets dataset slug")
    ap.add_argument("--cpu", action="store_true", help="package as CPU-only kernel (no GPU quota needed)")
    ap.add_argument("--epochs", type=int, default=60)
    ap.add_argument("--save-every", type=int, default=15)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()

    src = KERNEL.read_text()
    if args.cpu:
        src = src.replace('DEVICE       = os.environ.get("RVC_DEVICE", "cuda")',
                          'DEVICE       = "cpu"')
    src = src.replace('TOTAL_EPOCHS = int(os.environ.get("RVC_TOTAL_EPOCHS", "60"))',
                      f'TOTAL_EPOCHS = {args.epochs}')
    src = src.replace('SAVE_EVERY   = int(os.environ.get("RVC_SAVE_EVERY", "15"))',
                      f'SAVE_EVERY   = {args.save_every}')
    tree = ast.parse(src)  # refuse broken kernels
    assert '__VOICE_B64__' not in src and '__PAYLOAD__' not in src

    out = pathlib.Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    slug = re.sub(r"[^a-z0-9-]+", "-", args.slug.lower()).strip("-")[:48]
    (out / "rvc_train_kernel.py").write_text(src)
    meta = {
        "id": f"{args.user}/{slug}",
        "title": slug,
        "code_file": "rvc_train_kernel.py",
        "language": "python",
        "kernel_type": "script",
        "is_private": True,
        "enable_gpu": not args.cpu,
        "enable_internet": True,
        "dataset_sources": [f"{args.user}/{args.dataset}", f"{args.user}/{args.assets_dataset}"],
        "competition_sources": [],
        "kernel_sources": [],
    }
    (out / "kernel-metadata.json").write_text(json.dumps(meta, indent=1))
    print(json.dumps(meta, indent=1))
    return 0

if __name__ == "__main__":
    sys.exit(main())
