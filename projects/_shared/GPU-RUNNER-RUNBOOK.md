# GPU runner runbook — end the SwiftShader era

Date: 1 Dec 2026 · Sources graded like every tabhai pass (vendor pages = C,
corroborated claims = B). Numbers below were read live on 2026-12-01.

## The problem it solves

Our render workflows (`render-v6-imax.yml`) run on 2-vCPU GitHub runners with
SwiftShader (CPU rasterization) — a 9,008-frame master takes hours and every
GPU shader is software-emulated. ML passes (whisperX alignment, CLIP scoring,
click-model training) are simply not viable there.

## The options, verified

| Option | GPU | $/min | Grade | Note |
|---|---|---:|---|---|
| GitHub GPU larger runner | 1× T4 16 GB | $0.052 | B | Team/Enterprise Cloud plans only |
| **RunsOn** (`runs-on/runs-on`, 1,435★, MIT) | T4 spot $0.0048 · A10 $0.013 · up to H100 | AWS spot at cost + flat license | B | **free for non-commercial/education/OSS**; else ~$350/yr starter |
| Kaggle Notebooks (current RVC path) | T4 ×2, 30 h/wk | free | B | manual/queued; fine for voice training, not for CI renders |

Independent corroboration (devtoollab, Sep 2026): GitHub 2-core $0.006/min vs
RunsOn-style AWS spot $0.0009/min, and T4 at $0.0038–0.0052/min. Vendor pages
and the independent review agree on the model (ephemeral EC2 per job, spot at
cost); treat exact prices as moving.

## Setup (RunsOn, one CloudFormation stack)

1. Trial key at runs-on.com (15 days, card asked not charged).
2. `git clone https://github.com/runs-on/runs-on` → deploy
   `infrastructure/cloudformation/runner.yaml` into **our own AWS account**.
3. Labels appear as normal self-hosted labels. Workflow change is one line:

```yaml
jobs:
  render:
    runs-on:
      - runs-on=${{ github.run_id }}
      - family=g4dn          # g4dn.xlarge = T4 spot ~$0.0048/min
      - cpu=4
      - image=ubuntu24-gpu-x64
    steps:
      - uses: actions/checkout@v4
      - run: nvidia-smi   # smoke gate: fail fast if the GPU is absent
      # ... existing render-v6-imax steps unchanged
```

4. Keep the existing SwiftShader workflow as the fallback path. Never delete
   the only runner that works before the GPU run has shipped one master.

## What it unlocks (in priority order)

1. `render-v6-imax` at real GPU speed (9,008 frames in render time, not all night).
2. `whisperx_align.py` in CI — word-level timestamps on every VO batch.
3. Click-model v2 (CLIP embeddings + LightGBM) trained nightly on the growing cohort.
4. LTX-2.5 / Wan 2.2 reconstruction inserts (disclosure doctrine unchanged).

## Checklist before money moves

- [ ] one smoke render proves the label works (nvidia-smi + one frame)
- [ ] cost alert on the AWS account (spot is cheap, forgotten volumes are not)
- [ ] the trial produced a real speed multiple vs SwiftShader — numbers, not vibes
- [ ] the boundary test still passes on the GPU workflow (no shared secrets with sovereign)
