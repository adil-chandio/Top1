# Taking this reel engine to the next level

**Chhota jawab (Roman Urdu):** abhi jo bana hai woh "bohat acha handmade 2D reel" hai. Agla level
teen cheezon se aata hai — (1) **character ko physics de do** (spring, squash, anticipation, IK —
abhi limbs keyframe se chalte hain), (2) **edit ko retention ke hisaab se dobara likho** (cut
har 1–3s, "Meanwhile" par 3-frame hold, loop close), (3) **sound ko forensic banao** (abhi bed
ka 2.6–6 kHz hissa voice se upar jaata hai — usay dynamic EQ se khatam karna hai, aur SFX ko
visual se 10–20ms pehle bhejna hai).

Ye document: kya research mili, kya maine **aaj hi implement kar diya**, aur kya baqi hai —
impact ke hisaab se ranked.

---

## Aaj jo implement ho gaya (is commit mein)

| Upgrade | Kya badla | Kahan |
|---|---|---|
| **Word-level kinetic captions** | Line-level karaoke sweep → har word alag se pop hota hai, bolne se ~60ms pehle aata hai, spoken words step back karte hain, sirf ek word per line emphasise hota hai (broke / control / advice / afford / money…). Zero dependency, khud likha. | `web/main.js` → `captionLine()` |
| **Real halation** | Do-layer spectral halation: tight amber core (blur 9px) + wide crimson scatter (blur 34px), sirf highlights par gate. CONTROL hit ab film ki tarah jal uthta hai. | `web/post.js` → `halation()` |
| **Lens + dither** | Optical falloff (corners thoda blue + desaturate), warm centre bounce, aur 4×4 grain dither jo 8-bit encode ke banding ko kha jata hai. | `web/post.js` → `lensAndDither()` |
| **Gate weave** | Projector jaisa sub-pixel drift (helper ready; per-shot opt-in). | `web/post.js` → `gateWeave()` |

Teen sources se aaya: `vv-b-s/halation-studio` (dual-layer emulsion model), `eachtouch` ka
juicebox breakdown (trauma scalar, hitstop, spring), aur `vshukla7/remotion-captions-themes` +
`Alrick92/kinetic-typography-pipeline` (word-level caption grammar).

---

## Phase 1 — Character ko jaan daalo (highest impact, ~1 din)

Abhi `chars.js` limbs ko `arms: { L: [.3, -.4] }` type angles se draw karta hai — yani **pose to
pose**. Har pose frame ke andar linear/ease se interpolate hoti hai. Isi liye motion "sahi" hai
magar "zinda" nahi.

1. **Spring-driven limbs (secondary motion).** Har joint ko ek damped harmonic spring do:
   `v += ((target - v) * stiffness - v * damping) * dt`. Isse arm target tak pahunchta hai magar
   overshoot karke settle hota hai. Ek hi line se poora character bouncy ho jata hai.
   *Source:* dev.to/eachtouch "Building 2D Game Feel in Vanilla JS" — `SpringValue` class,
   stiffness 280 / damping 18 default; land par `impulse(-8)` + `scaleX = 1/scaleY`.
2. **Squash & stretch on impact.** Jab CONTROL hit hota hai ya koi girta hai, body Y mein 0.92,
   X mein 1.08 — volume preserve. 2 frames ka kaam, 10x feel.
3. **Anticipation + follow-through.** Har bari action se pehle 3–4 frame ka ulta move (pehle peeche,
   phir aage). Aur action ke baad 2–3 frame overshoot.
4. **IK ground contact.** Paon zameen se chipke rahein jab body upar-neeche ho (abhi feet
   floor se float karte hain jab figure upar jata hai). `2D-Procedural-Hyper-Motion-Controller`
   exactly yehi karta hai: collider alag, visual puppet follow karta hai.
5. **Verlet cloth/hair.** `hairCol` ka topknot aur coat ka hem — 4–6 point Verlet chain, gravity +
   drag. Hawa se hilta hai, turn par peeche reh jata hai.
   *Source:* wahi repo (Verlet cape), aur `siliconjungle/shapeshift-labs-ink-studio` ke
   `k2-motion.js` (spines, IK, ropes, gait) — MIT, par humein sirf technique chahiye, dependency nahi.

**Effort:** 1 din. **Impact:** sab se zyada — ek hi change poore reel ko "animated" se "performed" le jata hai.

---

## Phase 2 — Edit ko retention ke liye dobara likho (~half day, sirf timing)

Research consistent hai (CapCut, OpusClip, Biolinky, veonib, sozee — sab ek hi number bolte hain):

- **Cut / visual change har 1–3 seconds.** 4 second se lamb koi bhi static stretch = retention leak.
  Abhi hamare kuch shots 4–5s ke hain (feed 6.1s, do-not-say 6.6s). Unke andar **micro-cuts**
  chahiye: 10–15% punch-in, ya prop ka reveal.
- **"Meanwhile…" par hard hold.** Har downbeat par 3 frames ka **freeze + 1 frame silence** —
  yehi "trauma + hitstop" hai jo viewer ko jhatka deta hai. Abhi flash hai magar freeze nahi.
- **Captions 60–70% log mute dekhte hain** — is liye caption pehle, voice baad mein (implemented).
- **Loop close.** Last frame ko first frame se milao: reel khatam hone par "they'll tell you…"
  wapas shuru lagay. Abhi `end 32.257` par kuch nahi hai — 3.7s khaali dum. Usme **reverse
  whoosh + first line ka echo-free whisper** dalo, ya last 1.2s ko pehle 1.2s se visually match karo.
- **Hook ka pehla 0.8s.** Abhi "Be humble." 1.14s par aata hai; 0–1.14s mein sirf ek figure hai.
  Pehle frame par **already mid-action** hona chahiye: bubble toot raha ho / figure jhuk raha ho.

**Effort:** half day (sirf `script.json` ke events + 2 naye helpers: `freeze()`, `microCut()`).
**Impact:** completion rate par seedha asar — yeh woh cheez hai jo algorithm dekhta hai.

---

## Phase 3 — Sound ko forensic banao (~half day)

Aaj ka mix −14.6 LUFS / −1.06 dBTP par hai — target ke andar. Magar do asli masle hain:

1. **Bed ka 2.6–6 kHz voice se upar.** Aaj diagnostic ne dikhaya: speech ke dauran sirf 6–9 dB upar,
   magar non-speech hits mein bed jeet jata hai. Fix: **dynamic EQ** — voice ke active hone par
   bed ko 2.6–4 kHz par −4 dB (static shelf nahi, envelope-following). Research isi ko "cut 2–4 kHz
   on the music bed to clear the intelligibility band" kehta hai.
   *Source:* audiogearhub, speakers.cloud, loopdesk — teenon ek hi baat.
2. **SFX timing.** Whoosh visual se **10–20ms pehle** shuru hona chahiye (brain audio pehle
   process karta hai), peak visual change ke frame par. Abhi hum frame-accurate hain, sample-accurate nahi.
3. **Levels table** (verified across 4 sources): voice short-term −16…−12 LUFS, music during speech
   −20…−18, SFX −18…−12, duck 6–10 dB, true peak −1 dBTP.
4. **Phone-speaker test** — mix ko laptop speaker par suno, headphones par nahi. 70%+ log wahi sunte hain.

**Effort:** half day. **Impact:** "premium" ka aadha hissa sound hai, aur yahi sab se sasta upgrade hai.

---

## Phase 4 — Look ko ek asli color pipeline do (~1 din)

Abhi post Canvas2D hai: bloom → halation → aberration → grade → dither. Ye acha hai magar
**additive-only** hai — asli film look **subtractive** bhi hota hai (highlights compress, shadows lift).

1. **WebGL2 post pass** (5 shaders, ek hi `renderFrame` ke andar):
   - **Filmic tonemap** (ACES ya Hable) — highlights roll off, koi clipped white nahi.
   - **Split-tone** — shadows teal, highlights amber (abhi sirf vignette hai).
   - **Lens blur / DoF** — 3 depth layers (foreground bokeh, subject sharp, background mush).
   - **Chromatic aberration** — sirf frame edges par, centre par zero (abhi poore frame par hai).
   - **Grain** — 35mm, luminance-dependent (shadows mein zyada).
   *Source:* `vv-b-s/halation-studio` — poora multi-pass WebGL pipeline, MIT, zero build step.
   Iska engine copy karke `post.js` ke upar laga sakte hain.
2. **GPU transitions** — `gl-transitions` (MIT, 339 shaders, 61 authors) se 4–6 chunno:
   `CrossZoom`, `FilmBurn`, `DreamyZoom`, `Ripple`, `BloomDissolve`, `SmoothLeft`.
   Lockstep-studio ne 223 vendored kiye aur measure kiya: light shader ~0.1s/frame, heavy ~0.5s/frame
   software WebGL mein. Matlab 36s reel par ~25 frames × 6 transitions = 150 frames = ~1–2 min extra.
   *Source:* `gl-transitions/gl-transitions` + `Raul8900/lockstep-studio` PR #8 (deterministic,
   byte-identical across workers — reproducibility ka proof).
3. **Ek "look file"** — palette, grain, halation, tonemap curve sab ek JSON mein. Phir har naya reel
   sirf look badal kar nikal jaye.

**Effort:** 1 din. **Impact:** "premium 3D-feel" ka baqi hissa.

---

## Phase 5 — Environment ko procedural karo (~1–2 din)

Abhi har prop haath se draw hui hai (`phoneShell`, `wallet`, `treadmill`, `boxStack`). Ye theek hai
magar scale nahi karta. Research se do raste:

1. **Scene graph + parallax rig** — har scene ko layers mein todo (sky / far / mid / subject / near),
   aur ek hi `CAM` unhe alag depth par move kare. Turant asli parallax, asli DoF, asli "camera".
2. **Node-based procedural props** — `shapeshift-labs-ink-studio` ka approach: rig + IK + springs +
   deform maps (body squash/stretch, noodles, folds, smears, line boil). Line boil khaas taur par —
   2D animation ki jaan hai (har frame par lines 1–2px hilti hain).
3. **Crowd / environment fill** — silhouette crowds, city light, dust — sab `rng(seed)` se
   deterministic, taake render reproducible rahe.

**Effort:** 1–2 din. **Impact:** medium abhi, magar agle 10 reels ke liye infra.

---

## Phase 6 — Engine ka "operating system" (~2 din)

Abhi har reel ek naya folder + copy-paste hai. Next level ka matlab: **ek reel = ek JSON**.

```
reel.json  → { script, look, cast, shots[], sfx{}, music{}, render{} }
```

- **Beat grid**: 84 BPM hai to har event ko beat par snap karo (`beat = 60/84 = 0.714s`).
  Cut to the beat = "deliberate" feel. Research: "match BPM to the cut."
- **Shot library**: 20 reusable shot types (`sayReveal`, `feedScroll`, `pile`, `treadmill`,
  `marionette`, `splitDoSay`) — naya reel 80% library se, 20% naya.
- **Auto-QA gate**: har render ke baad 12 frames nikaal kar check karo ke (a) caption kabhi face
  par nahi, (b) koi bubble caption zone mein nahi, (c) koi frame 70% se zyada khaali nahi,
  (d) LUFS/true-peak target ke andar. Aaj jo bugs mile (face dhakna, bubble overlap, white-out)
  woh sab is gate se pakde jaate.
- **Deterministic render**: same frame, same bytes — do workers par bhi. (Lockstep ne yeh prove kiya.)

**Effort:** 2 din. **Impact:** agla reel 3 din ke bajaye 3 ghante mein.

---

## Ranked (impact ÷ effort)

| # | Upgrade | Effort | Impact | Score |
|---|---|---|---|---|
| 1 | Spring limbs + squash + anticipation | 1d | ★★★★★ | **25** |
| 2 | Retention re-cut (holds, micro-cuts, loop) | .5d | ★★★★★ | **20** |
| 3 | Dynamic EQ + sample-accurate SFX | .5d | ★★★★☆ | **16** |
| 4 | WebGL film pipeline | 1d | ★★★★☆ | **16** |
| 5 | Auto-QA gate | .5d | ★★★★☆ | **16** |
| 6 | GPU transitions (gl-transitions) | .5d | ★★★☆☆ | **12** |
| 7 | Scene graph + parallax + line boil | 1.5d | ★★★☆☆ | **10** |
| 8 | reel.json + shot library | 2d | ★★★☆☆ | **8** |

---

## Ek aur cheez: content strategy (jo reel se bhi zyada matter karti hai)

Ye reel **theek** hai magar viral nahi, kyunki yeh "samajhdaari" bechti hai, "mirror" nahi dikhati.
Jo format abhi chal raha hai:

- **Pehla frame ek accusation ho, sermon nahi.** "Be humble" nahi — **"Woh tumhe control kar rahe
  hain, advice nahi de rahe."** Viewer ko pehle 1 second mein apna chehra dikhna chahiye.
- **Ek hi line repeatable ho.** Reel ka kaam ek **sentence** chhodna hai jo comment mein repeat ho:
  *"Log advice nahi dete. Woh control dete hain."* — isay **pehle 3 second** aur **last 3 second**
  dono mein bolo. Baqi reel us sentence ka proof hai.
- **Series banao.** 6 reels, same grammar: *"They say X. Watch what they do."* — alag alag
  subjects (rishta, dost, boss, family, money, deen). Ek chal gaya to baqi paanch chalenge.
- **Loop + replay ka incentive.** Last frame par woh sentence adhoora chhodo jo pehle frame
  poora karta hai — viewer dobara dekhta hai, aur replay algorithm ka sab se bara signal hai.

---

## Sources

Retention / edit grammar
- CapCut — *Pattern Interrupt Technique for Short-Form Video*
- Biolinky — *Retention Editing: How to Edit Short-Form Video*
- veonib — *Cracking the 2026 Short-Form Video Algorithm*
- sozee — *How To Edit TikTok Trend Videos For Retention*
- OpusClip — *TikTok Hook Formulas / Ideal TikTok Length*
- Terra Market Group — *Short Form Video Retention Hooks 2026*
- jmltechstudios — *Video Hooks: The First 3 Seconds Framework*

Character / game feel
- dev.to/eachtouch — *Building 2D Game Feel in Vanilla JS* (trauma scalar, hitstop, springs, squash)
- `cristhiandrm/2D-Procedural-Hyper-Motion-Controller` — procedural walk, IK, Verlet cloth
- `siliconjungle/shapeshift-labs-ink-studio` — rigs, IK, springs, deform maps, line boil
- `pablostanley/typexperiments` + `matinmonshizadeh/animation-handbook` — kinetic type techniques

Look / post
- `vv-b-s/halation-studio` — dual-layer spectral halation, point-source micro boost, grain
- `gl-transitions/gl-transitions` — 339 MIT shaders
- `Raul8900/lockstep-studio` PR #8 — 223 vendored, determinism + cost measured
- `2boysfromtown/hyperframes-motion` — 1080×1920 GSAP templates, 10 kinetic-type helpers

Captions
- `vshukla7/remotion-captions-themes` — word-level themes, relation layout engine
- `Alrick92/kinetic-typography-pipeline` — transcript → schedule → render
- `remotion-dev/remotion` (licence: free ≤3 employees) — reference only, humein need nahi

Audio
- audiogearhub — *How to Mix Audio for TikTok, YouTube, and Reels*
- speakers.cloud — *Vertical Video Sound Design*
- cutscore — *Loudness for Instagram Reels* / *Good Audio Level for Voice*
- loopdesk — *What Is LUFS?*
- lunabloomai — *Video Sound Effects: The Complete Guide*
