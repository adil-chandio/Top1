# MONARCH SOUL ENGINE V1 — the executable autonomous director brain

**Ye body nahi, SOUL hai.** The repo already owned the muscles
(`tools/monarch-v6-imax-sdk` DSP + render), the constitution (AGENTS.md V14,
SKILL.md) and the measurement system (NEXT-LEVEL-PLAYBOOK-V3). What was
missing was the CONDUCTOR: an executable brain that takes ANY topic and
emits a complete, gate-checked production blueprint — story spine, sound
design cue sheet, camera choreography — wired to the REAL SDK functions.

## One command

```bash
python3 tools/monarch-soul-engine/director.py \
  --topic "Kaam ki asli qeemat kya hai" \
  --seconds 33 --aspect 9:16 --seed 2026 \
  --outdir projects/<slug>/soul/
```

Output (6 files): `soul-package.json`, `story.json` (extinct-studio
schema-compatible), `shot-plan.json` (schema-compatible), `sound-design.json`
(second-precise cue sheet), `differentiation.md` (Playbook V3 s5.3 policy
skeleton), `render-checklist.md` (existing-gate execution order).

```bash
python3 -m pytest tools/monarch-soul-engine/tests -q   # 26 gates, stdlib-only
```

## What the soul plans

### 1. StorySpine — retention architecture
- 12-beat spine: cold_open → setup → open loop → 3× escalation → false climax
  → doubt → **twist/WTF (anchored at 0.68 of runtime, SKILL.md climax ratio)**
  → payoff → meaning lock → loop-back ending
- Cold open is a FIXED ≤ 3.0 s decision window (TTS Vibes 2025 via Green Frog
  Labs: 71% of viewers decide within 3 s; Virvid 2025: pattern interrupts lift
  watch time up to +85%)
- Hook bake-off over the 5-type taxonomy (V3 s4.4); winner opens, runner-up
  becomes the twist framing
- Info-asymmetry mode (suspense / mystery / surprise — SKILL.md hat 2)
- Open loops planted → resolved; micro-dopamine tick every 1.0 s
- Word budget locked to 165–180 WPM (V3 measured gate: 33 s ≈ 95 words)

### 2. SoundDesigner — the missing audio conductor
- 7 layers (vo / score / sfx / ambience / sub_bass / foley / silence)
- Every cue names a REAL verified SDK function (`audio_singularity_v14`,
  `audio_eargasm_v7`, `audio_spatial_v12`, `audio_imax_dsp`): braams, vacuum
  drops, heartbeat grids, ratchets, shatter, dossier snaps, Karplus-Strong,
  marimba, cello, PhISEM brush, Strouhal whoosh
- Villeneuve vacuum: 150–230 ms −180 dBFS hard mute right before the twist
  word (via `apply_vacuum_window`); heartbeat grid auto-mutes inside it
- 55 ms look-ahead sidechain ducking map; 220 Hz–4 kHz vocal-pocket audit;
  braams < 190 Hz; binaural `pos_xyz` per foley cue; velvet-RIR acoustic space
- Mastering contract: −14.2 LUFS / ≤ −1.0 dBTP / AAC `alimiter=0.708`

### 3. CameraChoreographer — measured cadence discipline
- 33 s short → 23 shots (V3 requires 20–26); first cut 0.95 s (< 1.0 s gate)
- ASL 1.21 s in first 10 s (≤ 1.5 s), 1.44 s overall (≤ 2.2 s); CPM 41.8
- 180° axis flips only on whip / bullet-time; 30° separation enforced; motion
  blur zeroed at every cut; Vertigo dolly-zoom on the false climax; 240 Hz
  bullet-time arc on the WTF twist; loop seam mirrors shot 0

## Honesty law

Deterministic: same seed → byte-identical package. The engine PLANS; it never
claims a render happened. Execution flows through the existing gates:
Gate 0.5 (director_linter) → Gate 3.5 (biomechanics) → 2-pass preflight →
render → Gate 7 (`verify_imax_mp4`) → fingerprint registration. Claims are
invented by nobody: the planner emits structure, facts get sourced at the
research gate.

## Sources

Internal (measured): `NEXT-LEVEL-PLAYBOOK-V3.md` s4.4/s4.5/s5.3,
`tools/director-producer-os/SKILL.md` V14, `tools/monarch-v6-imax-sdk/AGENTS.md`
laws 2–5, `FORENSIC-AUDIT.md`. External (2025–2026): TTS Vibes / Virvid /
Meta via Green Frog Labs hook anatomy; agentic direction check against
HKUDS/ViMax. All synth/SDK function names verified against source on 2026-12-04.
