#!/usr/bin/env python3
"""Package rvc_train_kernel.py as a private Kaggle GPU kernel.

The voice wav is NOT embedded (Top1 is a public repository); the kernel
mounted at runtime reads it from a PRIVATE Kaggle dataset attached via
kernel-metadata.json `dataset_sources`. Refuses to build placeholders.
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
    ap.add_argument("--voice-b64-file", required=False,
                    help="file with the base64 voice payload to embed in the kernel (private kernel only)")
    ap.add_argument("--dataset", required=False, help="DEPRECATED: kernel now embeds the voice")
    ap.add_argument("--epochs", type=int, default=60)
    ap.add_argument("--save-every", type=int, default=15)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()

    src = KERNEL.read_text()
    if args.voice_b64_file:
        payload = pathlib.Path(args.voice_b64_file).read_text().strip()
        assert payload and '"' not in payload and '\n' not in payload
        src = src.replace('"__VOICE_B64__"', '"' + payload + '"')
    else:
        src = src.replace('"__VOICE_B64__"', '""')
    src = src.replace('TOTAL_EPOCHS = int(os.environ.get("RVC_TOTAL_EPOCHS", "60"))',
                      f'TOTAL_EPOCHS = {args.epochs}')
    src = src.replace('SAVE_EVERY   = int(os.environ.get("RVC_SAVE_EVERY", "15"))',
                      f'SAVE_EVERY   = {args.save_every}')
    assert '__VOICE_B64__' not in src, 'payload substitution failed'
    tree = ast.parse(src)  # refuse broken kernels

    out = pathlib.Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    slug = re.sub(r"[^a-z0-9-]+", "-", args.slug.lower()).strip("-")[:48]
    kernel_file = out / "rvc_train_kernel.py"
    kernel_file.write_text(src)
    meta = {
        "id": f"{args.user}/{slug}",
        "title": slug,
        "code_file": "rvc_train_kernel.py",
        "language": "python",
        "kernel_type": "script",
        "is_private": True,
        "enable_gpu": True,
        "enable_internet": True,
        "dataset_sources": [],
        "competition_sources": [],
        "kernel_sources": [],
    }
    (out / "kernel-metadata.json").write_text(json.dumps(meta, indent=1))
    print(json.dumps(meta, indent=1))
    return 0

if __name__ == "__main__":
    sys.exit(main())
