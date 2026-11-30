#!/usr/bin/env python3
"""Resolve the Kaggle credential from repo secrets into a working CLI session.

Top1 carries exactly one Kaggle slot: COMPALI (a KGAT_... access token used by
Monarch.Overall.Work the same way). Nothing is printed: values are masked in
CI and this script only exports them to GITHUB_ENV. A minimal JSON receipt
with names-only metadata is written for debugging.
"""
import json
import os
import pathlib
import sys

ROOT = pathlib.Path(os.environ.get("GITHUB_WORKSPACE", "."))
REPORT = pathlib.Path(os.environ.get("CRED_REPORT", ROOT / "kaggle-rvc-cred-report.json"))

def main() -> int:
    token = (os.environ.get("COMPALI") or os.environ.get("KAGGLE_API_TOKEN") or "").strip()
    report = {"slots": {s: bool((os.environ.get(s) or "").strip()) for s in ("COMPALI", "KAGGLE_API_TOKEN")}}
    if not token:
        REPORT.write_text(json.dumps(report | {"status": "no_credential"}, indent=1) + "\n")
        print("::error::No Kaggle credential present (COMPALI / KAGGLE_API_TOKEN).")
        return 1
    for line in token.splitlines():
        if line.strip():
            print(f"::add-mask::{line.strip()}")
    if not token.startswith("KGAT_"):
        print("::warning::Credential does not look like a KGAT_ access token; attempting anyway.")

    cfg = pathlib.Path.home() / ".kaggle"
    cfg.mkdir(parents=True, exist_ok=True)
    (cfg / "access_token").write_text(token + "\n")
    os.chmod(cfg / "access_token", 0o600)
    (cfg / "kaggle.json").write_text(json.dumps({"username": "placeholder", "key": token}))
    os.chmod(cfg / "kaggle.json", 0o600)
    os.environ["KAGGLE_API_TOKEN"] = token

    probe = (
        "from kaggle.api.kaggle_api_extended import KaggleApi\n"
        "a = KaggleApi(); a.authenticate()\n"
        "u = (getattr(a, 'config_values', {}) or {}).get('username') or ''\n"
        "print('HANDLE:' + u)\n"
    )
    import subprocess
    p = subprocess.run([sys.executable, "-c", probe], capture_output=True, text=True,
                       env=dict(os.environ, KAGGLE_API_TOKEN=token), timeout=120)
    handle = ""
    for line in (p.stdout or "").splitlines():
        if line.startswith("HANDLE:"):
            handle = line[7:].strip()
    if not handle:
        (cfg / "kaggle.json").write_text(json.dumps({"username": "unknown", "key": token}))
        REPORT.write_text(json.dumps(report | {"status": "authenticated_but_no_handle",
                                                  "stderr_tail": (p.stderr or "")[-400:]}, indent=1) + "\n")
        print("::error::Kaggle authenticated but no handle was returned; see report.")
        return 1

    (cfg / "kaggle.json").write_text(json.dumps({"username": handle, "key": token}))
    os.chmod(cfg / "kaggle.json", 0o600)
    gh_env = os.environ.get("GITHUB_ENV")
    if gh_env:
        with open(gh_env, "a") as fh:
            fh.write(f"KAGGLE_USERNAME={handle}\n")
            fh.write(f"KAGGLE_API_TOKEN={token}\n")
    REPORT.write_text(json.dumps(report | {"status": "authenticated", "handle": handle}, indent=1) + "\n")
    print(f"::notice::Kaggle authenticated as handle '{handle}' (masked).")
    return 0

if __name__ == "__main__":
    sys.exit(main())
