# DPOS V16.2 — Kya Kiya, Kya Hua, Aage Kya

> Sirf `tools/director-producer-os/` (DPOS) ki baat. Renderer/SDK ka zikr sirf wahan aayega jahan DPOS usse juda hua hai — ya juda nahi hua hai (woh bhi sach).

---

## 1. Ek line mein

**Pehle:** plan "legal" tha, par film mein **bolne wala koi line hi nahi tha** — 4 examples, 0 dialogue.
**Ab (V16.2):** script plan ka hissa ban gayi — har line kisi shot ki malikana, waqt mein fit, claim-class ke saath — aur plan ko **100 points par judge** kiya jaata hai, sirf check nahi.

---

## 2. Kya tha, kya nikla (probe ka sach)

| Cheez | V16.1 tak | V16.2 ke baad |
| --- | --- | --- |
| Plan legal hai? | Haan — contract + 6 sha256 receipts | Haan (wahi) |
| Plan mein script hai? | **Nahi. 4/4 examples khaali.** | Example 04 mein 10 lines, 96 words, 81% coverage |
| Line kaun si shot mein bolegi? | Kahin likha hi nahi tha | `shot_id` + `± 0.25s` fit — warna `SCRIPT-02` error |
| Line kitni tez bolegi? | Pata nahi — VO baad mein stretch hoti thi | `1.8–4.2` words/s — bahar nikli to `SCRIPT-05` fail |
| Claim sach hai ya andaaza? | Poore film par ek ledger | **Har line par** `claim_class` + `claim_note` |
| Plan accha hai ya bas valid? | Koi tool nahi tha | `dpos_score.py` — 100 points, verdict |
| Thumbnail/title plan? | Nahi | `packaging` block + `CONTRACT-10` |

---

## 3. Level ka ladder (asan alfaz)

| Level | Naam | Matlab | Proof | Aaj ki haalat |
| --- | --- | --- | --- | --- |
| **L1** | **Kaghaz** | Plan bana: duniya, camera, entropy, gates, receipts | `director_linter --require-v16` 0/0 + `gate_receipts --check` | **Ho gaya** (V16.1) |
| **L2** | **Film (script)** | Har line likhi hui, shot ki owned, waqt mein fit, imaandaar claim | `script_coverage.py` SCRIPT-00..07 saaf | **Ho gaya** (V16.2) |
| **L3** | **Studio (score)** | Plan ko judge kiya: hook, claims, stakes, visual proof, novelty, pacing, sound, rewatch, packaging | `dpos_score.py` ≥ 78 (MONARCH ≥ 88) | **Ho gaya** (V16.2) |
| **L4** | **Screen (pixels)** | Asli MP4, naapa hua (ffprobe/EBU R128/blackdetect) | workflow render + `probe_media()` | **Nahi — DPOS renderer se juda hi nahi** |

**Isliye seedha jawab:** script de dijiye to video **L3 tak** pahunchegi (plan 8/10, script 7.5/10) — **screen par 2/10**, kyunki DPOS ka plan aaj tak ek baar bhi asli render ke andar nahi gaya. Yeh kami hai, tareef nahi.

---

## 4. Naya hissa: script layer (`validators/script_coverage.py`)

Plan mein naya block:

```json
"script": {
  "language": "roman_urdu",
  "voice_direction": "Low, dry, documentary. Never excited.",
  "lines": [
    { "line_id": "L01", "t0": 0.4, "t1": 3.4,
      "text": "Yeh pul aaj bhi khara hai. Iska aik pier nahi hai.",
      "shot_id": "S01", "claim_class": "observed",
      "claim_note": "Existing bridge in frame; missing pier is a documented repair." }
  ]
}
```

| Code | Kya pakadta hai |
| --- | --- |
| `SCRIPT-00` | V16 plan hai aur script hi nahi → fail |
| `SCRIPT-01` | language/voice_direction, unique id, `t1 > t0`, duration ke andar, overlap nahi, text khaali nahi |
| `SCRIPT-02` | line ka `shot_id` mojood hai **aur** poori line us shot ke andar hai (±0.25s) |
| `SCRIPT-03` | film ka **≥ 70%** waqt bola gaya hai (khamoshi ka screensaver nahi) |
| `SCRIPT-04` | `claim_class` valid + `claim_note ≥ 12` chars (har line ka apna evidence) |
| `SCRIPT-05` | natural 1.000x: **1.8–4.2 words/s** (isse tez = bad writing chhupane ke liye speed-up) |
| `SCRIPT-06` | pehli line `hook_lands_within_s` (+0.25s) ke andar |
| `SCRIPT-07` | protected climax window mein **ek shabd bhi nahi** — vacuum asli vacuum |

Example 04 par nateeja: **10 lines, 96 words, avg 3.36 wps, coverage 81%**, claim mix 3 observed / 4 inference / 1 illustration / 2 opinion.

> Sach: isi wajah se pehle 2 errors aaye the — L06 aur L10 tez bol rahi thin (4.4 / 4.5 wps). **Text nahi badla, waqt theek kiya** (line ko 1.75s aur 2.6s diya). Yeh tool ka kaam hai: jhoot pakadna.

---

## 5. Naya hissa: creative score (`validators/dpos_score.py`)

Legal hona aadhi baat hai. Score 100 points par:

| Axis | Max | Kya chahiye |
| --- | --- | --- |
| Hook | 15 | hook ≤1.8s, hook grammar, pehli line observed/inference |
| Claims | 15 | claim mix phaila hua, notes lambi, opinion kam |
| Stakes | 15 | end feeling + producer_brief mein stakes |
| Visual proof | 15 | cross-section / scan wave / evidence dossier beats shots se jude |
| Novelty | 10 | anti-clone divergence (≥65 legal, ≥80 full) |
| Pacing | 10 | median shot ≥2.0s, koi shot >6.5s nahi, escalation ≤2.5s |
| Sound | 10 | binaural/foley + vacuum window + LUFS target |
| Rewatch | 5 | `rewatch_gain ≥ 2` + loop/payoff |
| Packaging | 5 | title 12–70 chars, thumbnail prompt, first-frame promise |

**Verdict:** MONARCH ≥88, PRODUCTION_CANDIDATE ≥78, DRAFT_PLUS ≥65, uske neeche DRAFT.
`repair_order` batata hai pehle kya theek karna hai — taste se nahi, number se.

Ab gate bhi ban gaya: `director_linter.py <plan> --require-v16 --min-score 78`.

| Plan | Score | Verdict |
| --- | --- | --- |
| **04 tabahi pier collapse** | **96.0** | **MONARCH** |
| 01 sunlit kitchen (V12 legacy) | 50.0 | DRAFT — script hi nahi |
| 02 cordyceps canopy (legacy) | 51.0 | DRAFT |
| 03 cretaceous antarctic (legacy) | 51.0 | DRAFT + purana anti-clone error (pre-existing) |

Legacy plans par script report-only hai — error nahi, par sach chhupata bhi nahi. Woh V12 teaching plans hain, producible film nahi.

---

## 6. Script se plan kaise banta hai (6 qadam, wahi order)

1. **Deconstruction:** script ko line-by-line todna — emotional DNA, paradox, stakes, kya *dikh* sakta hai. (ref 10 + 01)
2. **Claim ledger:** har line par `observed / inference / illustration / opinion / fiction / myth_rupture` — jo dikhaya nahi ja sakta, woh illustration ya opinion bolega, sach ka dawa nahi.
3. **Shots:** `scene_geography` (line of action, camera side, motivated key light) → time-coded shot list.
4. **Lines fit:** har line ko uske shot ke andar `t0/t1` — 1.8–4.2 wps par. Fit na ho to line chhoti karo ya shot bada — speed-up nahi.
5. **Score + receipts:** `dpos_score.py` → `repair_order` → phir `gate_receipts.py --emit` → `--check`.
6. **Voiceover:** ab `audio_spatial_v12.py` ko exact timestamps milte hain, stretch ki zaroorat nahi.

Commands:

```bash
python3 tools/director-producer-os/validators/script_coverage.py projects/<slug>/director-plan.json
python3 tools/director-producer-os/validators/dpos_score.py     projects/<slug>/director-plan.json
python3 tools/director-producer-os/validators/director_linter.py projects/<slug>/director-plan.json --require-v16 --min-score 78
python3 tools/director-producer-os/validators/gate_receipts.py  projects/<slug>/director-plan.json --check
```

---

## 7. Jo theek bhi kiya (chhupa hua contract bug)

Schema `scene_geography` mein `world_unit_scale`, `screen_direction_rule`, `key_light_source_and_direction` maangta tha — **kisi bhi asli plan mein ye teen keys kabhi nahi thin** (plans `bounds_xyz_m` / `key_light_direction_xyz` use karte hain). Yani schema 6 mahine se jhoot bol raha tha.

- Schema repair: required ab `scene_id / line_of_action_xz / allowed_camera_side / scale_reference_object`; dono naming styles allowed.
- Naya `CONTRACT-09`: line of action 4 numbers, camera side, scale reference, aur **kisi bhi shakal mein motivated key light** (vector ya prose) — bina motive ka light guess hai.
- Naya `CONTRACT-10`: packaging publishable ho.

8 plans par check kiya: **CONTRACT-09/10 se koi naya error nahi aaya** — matlab repair ne kisi ko toda nahi.

---

## 8. Kamiyan (jo abhi bhi hain)

1. **Render binding nahi (L4):** score 96 ka plan bhi khud ko pixels mein nahi badal sakta. Sandbox mein ffmpeg/chromium/node_modules nahi — asli render sirf `.github/workflows/render-v6-imax.yml` par.
2. **Measured media receipts nahi:** `probe_media()` `unavailable` hi rehta hai. Jab tak MP4 na naapo, "measured" nahi keh sakte.
3. **Legacy plans ~50 score:** unhe producible kehna jhoot hoga.
4. **Pre-existing toote:** example 03 (anti-clone extinct-channel), `npm test` ke 5 tests — mere kaam se nahi aaye, waise hi hain.
5. **Score heuristics hain, truth nahi:** number 96 ka matlab "sab axes bhare hue hain", "video hit hogi" nahi.

---

## 9. Aage kya (audit ladder se)

| Step | Kaam | Level jo khulega |
| --- | --- | --- |
| **H2** | Plan → renderer binding: prompt/seed/asset manifest se render manifest, same sha256 | L3 → **L4 ka darwaza** |
| **H3** | Media receipts: ffprobe/EBU R128/blackdetect numbers plan ke andar likhna, `unavailable` ko fail karna | L4 asli |
| **H4** | Critic loop: score ke `repair_order` par auto-repair, iteration cap | quality stability |
| **H5** | Delivery: packaging A/B, retention hooks, publish gate | studio-grade |

**Aaj ka imaandaar level: 7/10 DPOS** (L1+L2+L3 band, L4 khaali). Video banane ka wada tab tak nahi jab tak H2+H3 nahi hote.
