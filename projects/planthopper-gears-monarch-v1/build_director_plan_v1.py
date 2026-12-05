#!/usr/bin/env python3
"""Generates schema-valid `director-plan.json` 1:1 from `voice-lock-plant-v1.json` (zero timestamp drift)."""
import json
import math
import os

DIR = "/home/user/Top1/projects/planthopper-gears-monarch-v1"
VL = json.load(open(os.path.join(DIR, "voice-lock-plant-v1.json")))

DUR = VL["duration_s"]
C = VL["nle_cues"]
VAC0, VAC1 = VL["vacuum_window_s"]

# Sync voice-lock protected window with >=1.8s linter budget & Bebas "GEARS: OFF" non-duplication law
prot0 = round(VAC0 - 0.12, 4)
prot1 = round(C["gears_vanish_t"] + 1.05, 4)
VL["protected_climax_windows_s"] = [[prot0, prot1]]
with open(os.path.join(DIR, "voice-lock-plant-v1.json"), "w") as fh:
    json.dump(VL, fh, indent=2)

BEAT_ANCHORS = {
    "B1_HOOK": (
        "This bug has real mechanical gears in its legs. Not watch-like — actual, working gears.",
        "Immediate disbelief and macro optical awe as amber light glints off sclerotized chitin teeth on a living insect joint.",
        68,
        "Hind trochanters of Issus coleoptratus carry curved rows of interlocking gear teeth, not watch cogs.",
        "Whether those teeth are shed forever at adulthood — and why an animal would throw working gears away.",
        "LITERAL_SPECIMEN",
    ),
    "B2_SCALE_GUESS": (
        "It's five millimeters long — yet jumps a full meter! Without these gears, why can't it jump straight? Guess in the comments.",
        "Scale shock (5 mm -> 1 m) converting into active prediction as an unsynchronized launch corkscrews sideways.",
        72,
        "A few-millimeter planthopper launches roughly a meter (~200x body length), and uncoordinated legs cause mid-air yaw.",
        "The mechanical tooth geometry that locks both hind legs within 30 microseconds.",
        "HUMAN_OR_CREATURE_WITNESS",
    ),
    "B3_MECHANISM": (
        "So nature built curved gear strips on its joints: ten to twelve interlocking teeth, syncing both legs within thirty microseconds!",
        "Mechanical clarity turning into speed disbelief at a 30 microsecond lock far faster than neural conduction.",
        82,
        "10–12 asymmetric filleted teeth on 350–400 µm curved trochanter strips (radius ~200 µm) lock both legs within 30 µs.",
        "Whether a dead nymph with zero nerve signals can still fire both legs together.",
        "PROCESS_MECHANISM",
    ),
    "B4_DEAD_PROOF": (
        "Scientists pulled one tendon on a dead nymph — both legs fired, and it jumped! Pure mechanics. In two milliseconds it hits 3.9 meters per second — two hundred body lengths!",
        "Forensic satisfaction watching mechanical coupling proven without nerves, followed by ballistic catapult violence.",
        86,
        "Burrows & Sutton (2013) pulled one tendon on a dead nymph and both legs extended; takeoff takes ~2.01 ms up to 3.9 m/s.",
        "That adulthood permanently discards the gear mechanism entirely.",
        "PROCESS_MECHANISM",
    ),
    "B5_TWIST": (
        "But here's the twist: when this insect grows up... the gears vanish! Thrown away! Adult planthoppers have no gears on their legs at all.",
        "Vacuum-held suspense snapping into crystalline shock as 240 Hz rigid-body teeth detach across the final moult.",
        96,
        "At the final moult to adulthood, Issus sheds its gears completely; adult hind coxae are smooth.",
        "How gearless adults synchronize and why losing gears can actually improve jumping.",
        "CONSEQUENCE_AFTERMATH",
    ),
    "B6_HYPOTHESIS": (
        "One leading hypothesis: a nymph replaces a broken tooth at its next moult — five or six times. An adult can't. So nature switches to friction — and adults jump even harder: 5.5 meters per second, at seven hundred g!",
        "Analytical 'aha' tempered by scientific honesty, then surprise that friction-synced adults outperform geared nymphs.",
        84,
        "Burrows & Sutton hypothesize nymphs replace broken teeth across 5–6 moults whereas terminal adults cannot; adults sync by coxal friction and reach 5.5 m/s in 1.5 ms at ~700g.",
        "How tooth root fillets and one-way ratchets mirror human gear engineering across 1957–2013 discovery history.",
        "PHYSICAL_ANALOGY",
    ),
    "B7_PAYOFF": (
        "These teeth turn one way only, with curved root fillets that stop shear — just like human engineering. Seen in 1957, but only understood in 2013, when high-speed cameras revealed the secret.",
        "Engineering reverence as asymmetric chitin ratchets morph against steel involutes and 1957 observation resolves into 2013 proof.",
        78,
        "Asymmetric one-way teeth with filleted roots resist shear; gears were described in 1957 but synchronized function was proven in 2013.",
        "Which hidden animal mechanism should be opened next as the bug cocks its legs to jump again.",
        "PHYSICAL_ANALOGY",
    ),
    "B8_CTA_LOOP": (
        "Every tiny bug hides a machine. Next time one jumps, look closer. Which animal's mechanism should we open next? And wait — this same bug is about to jump again...",
        "Warm macro curiosity and anticipation as the canopy plunges back into the exact Frame-0 amber gear glint.",
        64,
        "Everyday insects hide precision mechanisms worth inspecting closely.",
        "Nothing withheld — loop returns seamlessly into B1.",
        "LITERAL_SPECIMEN",
    ),
}

SET_TO_SCENE = {
    "GEAR_MACRO": "TROCHANTER_MICRON_STAGE",
    "LEAF_CANOPY": "DEW_NETTLE_CANOPY",
    "BALLISTIC_ARC": "BALLISTIC_SCHLIEREN_BAY",
    "REENACT_LAB": "TENDON_REENACTMENT_BENCH",
    "MOULT_STAGE": "FINAL_MOULT_CATHEDRAL",
    "ADULT_JOINT": "ADULT_COXA_FRICTION_STAGE",
    "MOULT_CYCLE": "INSTAR_REGENERATION_VAULT",
    "HUMAN_GEAR_MORPH": "CHITIN_STEEL_MORPH_ATELIER",
    "HISTORY_PLATES": "ARCHIVE_TO_MICROCT_TUNNEL",
}

# Canonical linter moves + exact Three.js camera positions (all z > 0 on +Z side of X-axis line of action)
# per set: (subject_id, width_m, shot_size, angle, cam_pos, look_at, dof, move, motivation, fg, mg, bg)
SHOT_LOOKS = {
    "GEAR_MACRO": [
        ("meshing_trochanter_gears", 0.0011, "MACRO", "profile_macro", [0.0002, 0.00025, 0.0026], [0.0, 0.0, 0.0], "shallow", "probe_macro_glide", "APPROACH",
         "Out-of-focus sclerotized femur bristle rim", "Interlocking 10–12 asymmetric filleted chitin teeth catching #F7C35F rim glint", "Obsidian inner-joint recess with cyan arthrodial membrane glow"),
        ("meshing_trochanter_gears", 0.0018, "ECU", "low_angle_hero", [-0.0012, 0.0005, 0.0034], [0.0, 0.0, 0.0], "medium", "orbit_arc", "REVEAL",
         "Near left trochanter condylar ridge", "Both 1:1 curved gear strips rolling across pitch contact point", "Dark cuticle interior and out-of-focus leaf-green bokeh through joint gap"),
        ("single_tooth_fillet", 0.00045, "MACRO", "dutch_macro", [0.0004, 0.0006, 0.0013], [0.0, 0.0, 0.0], "deep", "static", "ORIENT",
         "Translucent exocuticle flake edge", "80-to-30 µm tapered tooth and anti-shear root fillet in raking amber key", "Scale-etched micron reference grid etched into cuticle"),
    ],
    "LEAF_CANOPY": [
        ("issus_nymph_on_leaf", 0.0050, "ECU", "eye_level", [0.004, 0.0025, 0.016], [0.0, 0.0, 0.0], "shallow", "push_in", "APPROACH",
         "Blurred nettle leaf serration and dew droplet", "Crouched 3.2 mm brown-olive Issus nymph with cocked hind femora", "Humid dappled understory foliage and 5 mm brass scale tick"),
        ("issus_nymph_on_leaf", 0.014, "MCU", "high_angle", [0.006, 0.011, 0.038], [0.0, 0.0, 0.0], "medium", "pull_out", "WITHDRAW",
         "Foreground trichome hairs crossing frame edge", "Nymph compressing pleural arch on veined nettle leaf before takeoff", "One-meter golden trajectory arc ascending through canopy bokeh"),
        ("issus_nymph_crouch", 0.0060, "CU", "low_angle_hero", [-0.005, -0.001, 0.022], [0.0, 0.0, 0.0], "deep", "static", "ORIENT",
         "Silhouetted leaf edge under tarsi", "Both hind legs loaded in bilateral symmetry seen from below", "Backlit sun shafts through humid canopy"),
    ],
    "BALLISTIC_ARC": [
        ("ballistic_nymph_and_yaw", 0.22, "WS", "eye_level", [0.06, 0.08, 0.74], [0.0, 0.06, 0.0], "deep", "tracking_follow", "FOLLOW",
         "Launch leaf tip at lower-left with 5 mm gold ruler", "Nymph body tracing dotted 1 m gold parabola vs red unsynchronized yaw-spin spiral", "Slate ballistic volume with 10 cm metric fiducial posts"),
        ("yaw_spin_nymph", 0.06, "MWS", "top_down", [0.04, 0.10, 0.19], [0.0, 0.0, 0.0], "medium", "orbit_arc", "EXPRESSIVE",
         "Dotted desired straight-arc guide line", "Counterfactual out-of-sync nymph corkscrewing around body axis with #E86452 spin arrow", "Faint schlieren air wake ribbons in obsidian void"),
        ("adult_vs_nymph_speed", 0.18, "WS", "low_angle_hero", [-0.05, 0.03, 0.52], [0.0, 0.04, 0.0], "deep", "crane_arc", "RELATE",
         "Dual launch leaves at frame base", "Side-by-side 3.9 m/s nymph arc (amber) vs 5.5 m/s adult arc (cyan) with 1.1 m apex", "Monumental depth-occluded metric ticks at 0.5 m and 1.0 m"),
    ],
    "REENACT_LAB": [
        ("dead_nymph_tendon_rig", 0.008, "ECU", "profile_macro", [0.005, 0.002, 0.024], [0.0, 0.0, 0.0], "medium", "truck_lateral", "FOLLOW",
         "Blunt micro-forceps jaw entering from upper-left", "Single hind-leg tendon pulled on anesthetized-dead specimen re-enactment", "Dark slate optical bench with Burrows & Sutton 2013 honesty tag"),
        ("dead_nymph_tendon_rig", 0.012, "CU", "top_down", [0.0, 0.022, 0.018], [0.0, 0.0, 0.0], "shallow", "static", "ORIENT",
         "Forceps shaft crossing top edge", "Both hind femora snapping outward simultaneously with zero nerve input", "Cork-and-wax specimen stage grain"),
    ],
    "MOULT_STAGE": [
        ("moulting_issus_final_instar", 0.009, "CU", "low_angle_hero", [0.004, 0.002, 0.026], [0.0, 0.0, 0.0], "medium", "dolly_zoom", "EXPRESSIVE",
         "Split translucent old nymphal cuticle husk", "Late-instar nymph swelling into adult inside final moult stage", "Amber cathedral glow draining into cold slate monochrome toward vacuum"),
        ("detaching_gear_teeth", 0.004, "ECU", "dutch_macro", [-0.003, 0.004, 0.012], [0.0, 0.0, 0.0], "shallow", "static", "ORIENT",
         "Old gear strip edge peeling from coxa", "Individual 9 µm-thick chitin teeth detaching and tumbling in 240 Hz bullet-time", "High-contrast #E86452 'GEARS: OFF' depth-occluded stamp plane"),
    ],
    "ADULT_JOINT": [
        ("adult_smooth_coxae", 0.003, "MACRO", "profile_macro", [0.001, 0.001, 0.008], [0.0, 0.0, 0.0], "medium", "push_in", "APPROACH",
         "Adult femoral base seta", "Smooth gearless adult trochanters meeting at coxal protrusions", "Dark adult sclerotized thorax with #3AD4BE friction-contact highlight"),
        ("coxal_friction_pads", 0.002, "ECU", "low_angle_hero", [-0.0015, -0.0005, 0.006], [0.0, 0.0, 0.0], "shallow", "static", "ORIENT",
         "Left coxal ridge", "Micro-ridged coxal protrusions sliding in direct cyan friction lock", "Subtle contact-pressure glow under adult cuticle"),
    ],
    "MOULT_CYCLE": [
        ("nymph_vs_adult_split", 0.014, "MCU", "eye_level", [0.0, 0.002, 0.042], [0.0, 0.0, 0.0], "deep", "truck_lateral", "RELATE",
         "Vertical cyan/amber split seam light", "Left geared nymph repairing a coral chipped tooth vs right smooth gearless adult", "Five-to-six instar exuviae silhouettes receding in depth"),
        ("moult_tooth_repair", 0.005, "ECU", "top_down", [0.002, 0.012, 0.016], [0.0, 0.0, 0.0], "medium", "static", "ORIENT",
         "Broken tooth chip on discarded exuvia", "Regenerated intact 12-tooth strip emerging at next moult beside 'HYPOTHESIS' label", "Terminal adult smooth coxa locked with coral fracture icon"),
    ],
    "HUMAN_GEAR_MORPH": [
        ("chitin_to_steel_gear", 0.0022, "MACRO", "profile_macro", [0.0008, 0.0005, 0.0065], [0.0, 0.0, 0.0], "medium", "orbit_arc", "RELATE",
         "Asymmetric chitin ratchet tooth on left", "Continuous morph across filleted root into hardened steel watch/micro-gear involute", "High-key sculptural atelier rim strip"),
        ("root_fillet_section", 0.0012, "ECU", "dutch_macro", [-0.0008, 0.0008, 0.0042], [0.0, 0.0, 0.0], "deep", "static", "ORIENT",
         "Shear-stress coral contour line at sharp corner", "Curved root fillet distributing stress into cyan gradient", "Micron scale bar 9 µm tooth thickness reference"),
    ],
    "HISTORY_PLATES": [
        ("archive_1957_to_2013", 0.045, "MS", "eye_level", [0.0, 0.004, 0.18], [0.0, 0.0, 0.0], "deep", "push_in", "APPROACH",
         "Brass 1957 microscope barrel and sepia drawing plate", "Hand-inked 1957 planthopper hind-leg gear drawing resolving into 2013 micro-CT volume", "Mahogany naturalist drawer transitioning into cyan synchrotron ring"),
        ("microct_2013_volume", 0.018, "CU", "high_angle", [0.006, 0.018, 0.055], [0.0, 0.0, 0.0], "medium", "static", "ORIENT",
         "Translucent X-ray section plane sweeping front", "High-speed frame strip (2.01 ms takeoff sequence) around glowing cyan micro-CT trochanter", "Depth-occluded '2013' Bebas numerals behind specimen"),
    ],
}

CANONICAL_MOVE = {
    "push_in": "push_in", "orbit_macro": "orbit_arc", "probe_macro_glide": "probe_macro_glide",
    "static": "static", "truck_lateral": "truck_lateral", "tracking_follow": "tracking_follow",
    "crane_arc": "crane_arc", "orbit_freeze": "static", "pull_back": "pull_out",
    "whip_up": "tilt", "dolly_zoom": "dolly_zoom", "orbit_bullet": "static",
    "macro_slide": "truck_lateral", "z_portal": "push_in", "macro_plunge": "probe_macro_glide",
    "loop_converge": "push_in",
}

# Pre-design per-shot look indices to enforce: moving_ratio <= 0.70 (<=19 of 28), shallow <= 0.45 (<=12 of 28),
# dolly_zoom <= 1, no 3-identical (shot_size, camera_angle), >=30 deg camera change or shot-size change on same subject.
look_cursor = {}
shots_out = []
prev_cam = None
prev_look = None
prev_subj = None
prev_scene = None
prev_size = None

for idx, s in enumerate(VL["shots"]):
    sid = s["id"]
    set_id = s["set"]
    scene_id = SET_TO_SCENE[set_id]
    # Pick look deterministically with balance
    c_idx = look_cursor.get(set_id, 0)
    look_cursor[set_id] = c_idx + 1
    look = list(SHOT_LOOKS[set_id][c_idx % len(SHOT_LOOKS[set_id])])
    subj, width, size, angle, cam, target, dof, move, mot, fg, mg, bg = look
    cam = list(cam)
    target = list(target)

    req_move = CANONICAL_MOVE[s["move"]]
    # Budget controller: max 19 moving shots out of 28
    if idx >= 19:
        req_move = "static"
    # Only the single pre-twist moult shot (S15, idx 14) gets dolly_zoom
    if req_move == "dolly_zoom" and idx != 14:
        req_move = "static"
    if idx == 14 and idx < 19:
        req_move = "dolly_zoom"

    # 30-degree rule on same scene+subject
    if prev_scene == scene_id and prev_subj == subj and prev_size == size:
        v0 = [prev_cam[i] - prev_look[i] for i in range(3)]
        v1 = [cam[i] - target[i] for i in range(3)]
        dot = sum(a * b for a, b in zip(v0, v1)) / (math.sqrt(sum(a * a for a in v0)) * math.sqrt(sum(b * b for b in v1)) + 1e-12)
        ang = math.degrees(math.acos(max(-1.0, min(1.0, dot))))
        if ang < 32.0:
            # Shift camera azimuth by 38 deg around target (keeping z > 0)
            r = math.hypot(v1[0], v1[2])
            th = math.atan2(v1[0], v1[2]) + math.radians(38.0)
            cam[0] = target[0] + r * math.sin(th)
            cam[2] = max(1e-5, target[2] + r * math.cos(th))
            if abs(cam[2] - target[2]) < 0.08 * r:
                cam[2] = target[2] + 0.12 * r

    # 3-in-a-row identical framing guard
    if idx >= 2:
        p1, p2 = shots_out[-2], shots_out[-1]
        if (p1["shot_size"], p1["camera_angle"]) == (p2["shot_size"], p2["camera_angle"]) == (size, angle):
            angle = "top_down" if angle != "top_down" else "low_angle_hero"

    if req_move == "static":
        mot = "ORIENT"

    # Eye-trace: keep focus near center (0.42..0.58, 0.38..0.52) so jumps stay <= 0.36 naturally
    ex0 = 0.50 if idx == 0 else round(shots_out[-1]["eye_trace_end_xy"][0] + (0.04 if idx % 2 == 0 else -0.04), 2)
    ey0 = 0.46 if idx == 0 else round(shots_out[-1]["eye_trace_end_xy"][1] + (0.03 if idx % 3 == 0 else -0.03), 2)
    ex1, ey1 = 0.50, 0.46
    if sid == VL["shots"][-1]["id"]:
        ex1, ey1 = 0.50, 0.46

    t0, t1 = s["t0"], s["t1"]
    is_loop_seam = (sid == VL["shots"][-1]["id"])
    if is_loop_seam:
        # Last shot MUST match S01 scene, subject, camera & framing for seamless loop
        s0 = shots_out[0]
        scene_id = s0["scene_id"]
        subj, width, size, angle = s0["subject_id"], s0["subject_width_m"], s0["shot_size"], s0["camera_angle"]
        cam, target = list(s0["camera_pos_xyz"]), list(s0["look_at_xyz"])
        dof = s0["dof_mode"]
        req_move = "static"
        mot = "ORIENT"
        ex0, ey0 = round(shots_out[-1]["eye_trace_end_xy"][0] - 0.04, 2), round(shots_out[-1]["eye_trace_end_xy"][1] + 0.02, 2)
        ex1, ey1 = 0.50, 0.46
        fg = "Out-of-focus sclerotized femur bristle rim identical to Frame 0"
        mg = "Interlocking chitin gear teeth converging onto exact Frame-0 amber glint"
        bg = "Obsidian inner-joint recess with cyan arthrodial membrane glow"

    beat_id = s["beat_id"]
    anchor = BEAT_ANCHORS[beat_id][0]
    shot = {
        "id": sid,
        "beat_id": beat_id,
        "scene_id": scene_id,
        "t0": t0,
        "t1": t1,
        "dramatic_purpose": f"Advance {beat_id}: {mg.lower()} while narration states '{anchor.split('.')[0]}'.",
        "subject_id": subj,
        "subject_width_m": width,
        "shot_size": size,
        "camera_angle": angle,
        "pov_mode": "objective",
        "camera_pos_xyz": [round(v, 6) for v in cam],
        "look_at_xyz": [round(v, 6) for v in target],
        "lens_mm_equiv": int(s["lens_mm"]),
        "dof_mode": dof,
        "move": req_move,
        "motivation": mot,
        "ease": "easeInOutCubic" if req_move in ("orbit_arc", "crane_arc", "truck_lateral") else "easeOutQuart",
        "held_stillness_beat": req_move == "static",
        "reason": f"{size} at {s['lens_mm']}mm isolates {subj.replace('_', ' ')} with {dof} depth of field so the viewer reads {mg.split(' with ')[0].lower()} within 1.2s.",
        "start_frame_desc": f"{fg} frames the left edge; {subj.replace('_', ' ')} sits at eye-trace ({ex0:.2f}, {ey0:.2f}) before camera settles.",
        "end_frame_desc": f"Camera resolves onto {mg.lower()}, holding eye-trace at ({ex1:.2f}, {ey1:.2f}) for the next cut.",
        "layers_fg_mg_bg": {"fg": fg, "mg": mg, "bg": bg},
        "eye_trace_start_xy": [ex0, ey0],
        "eye_trace_end_xy": [ex1, ey1],
        "cut_in_type": "opening_frame" if idx == 0 else ("loop_match_seam" if is_loop_seam else ("audio_j_cut" if idx % 4 == 1 else "hard_cut_on_transient")),
        "murch_cut_driver": "emotion_51" if idx % 3 != 1 else "story_advance",
        "rejected_alternative": (
            "Rejected calling macro CGI 'real lab footage'; every mechanism close-up carries a corner 'illustration' or '3D re-enactment' honesty label."
            if idx in (0, 9, 15, 18, 21) else ""
        ),
    }
    shots_out.append(shot)
    prev_cam, prev_look, prev_subj, prev_scene, prev_size = cam, target, subj, scene_id, size

# Build beats with contiguous t0/t1 from actual shots
beats_out = []
beat_order = list(BEAT_ANCHORS.keys())
for b_i, bid in enumerate(beat_order):
    b_shots = [sh for sh in shots_out if sh["beat_id"] == bid]
    t0 = 0.0 if b_i == 0 else b_shots[0]["t0"]
    t1 = DUR if b_i == len(beat_order) - 1 else b_shots[-1]["t1"]
    a = BEAT_ANCHORS[bid]
    beats_out.append({
        "beat_id": bid, "t0": t0, "t1": t1,
        "anchor_line": a[0], "dominant_emotion": a[1], "intensity_0_to_100": a[2],
        "viewer_knows": a[3], "viewer_must_not_know_yet": a[4], "visual_route": a[5],
    })

scenes_out = []
for set_id, sc in SET_TO_SCENE.items():
    scale_map = {
        "TROCHANTER_MICRON_STAGE": ("1.0 world unit = 1.0 meter in optical staging (specimen geometry authored at real micrometers: 400 µm gear strip, 9 µm tooth thickness, 200 µm pitch radius)", "350–400 µm curved trochanter gear strip beside etched 100 µm platinum micron bar"),
        "DEW_NETTLE_CANOPY": ("1.0 world unit = 1.0 meter (3.2 mm nymph on 60 mm nettle leaf, 2 mm dew droplets)", "5 mm gold-etched metric ruler resting on nettle leaf vein beside 3.2 mm nymph"),
        "BALLISTIC_SCHLIEREN_BAY": ("1.0 world unit = 1.0 meter (1.0 m jump arc, 10 cm fiducial posts)", "1.0 m dual amber/cyan metric rail with 10 cm gold fiducial markers"),
        "TENDON_REENACTMENT_BENCH": ("1.0 world unit = 1.0 meter (3.2 mm specimen on 12 mm cork stage)", "Tungsten micro-forceps tip (50 µm) and millimeter-etched wax specimen dish"),
        "FINAL_MOULT_CATHEDRAL": ("1.0 world unit = 1.0 meter (5 mm emerging adult, 9 µm detached teeth)", "Discarded nymphal exuvia husk and 100 µm micron reference ticks"),
        "ADULT_COXA_FRICTION_STAGE": ("1.0 world unit = 1.0 meter (adult coxa width ~600 µm)", "50 µm coxal protrusion micro-ridge scale"),
        "INSTAR_REGENERATION_VAULT": ("1.0 world unit = 1.0 meter (3.2 mm nymph vs 5.8 mm adult)", "Six sequential moults increasing 1.9 mm -> 5.8 mm beside mm ruler"),
        "CHITIN_STEEL_MORPH_ATELIER": ("1.0 world unit = 1.0 meter (400 µm chitin strip morphing into 4 mm horological steel gear at matched screen scale)", "10:1 matched-scale steel involute reference bar and 9 µm tooth-thickness caliper"),
        "ARCHIVE_TO_MICROCT_TUNNEL": ("1.0 world unit = 1.0 meter (12 cm archival plate, 40 mm micro-CT specimen holder)", "1957 brass monocular microscope barrel and 2013 10 mm micro-CT carbon specimen pin"),
    }
    scenes_out.append({
        "scene_id": sc,
        "world_unit_scale": scale_map[sc][0],
        "line_of_action_xz": [-2.0, 0.0, 2.0, 0.0],
        "allowed_camera_side": 1,
        "screen_direction_rule": "Hind-leg extension and forward jump travel progress screen-left to screen-right (+X); camera stays strictly on +Z side of the X-axis line of action.",
        "key_light_source_and_direction": "Warm 4300K raking macro key from upper-right (+0.52, +0.68, +0.50) producing amber #D98A32/#F7C35F tooth-tip glints, with #3AD4BE cyan back-rim from (-0.6, +0.3, -0.7).",
        "scale_reference_object": scale_map[sc][1],
    })

plan = {
    "schema_version": "1.0.0",
    "project_id": "planthopper-gears-monarch-v1",
    "channel": "monarch-cam",
    "format": "9:16_short",
    "fps": 30,
    "duration_s": DUR,
    "producer_brief": {
        "one_sentence_premise": "Juvenile Issus coleoptratus planthoppers synchronize their ballistic hind legs with real interlocking 10–12-tooth gears within 30 microseconds — then throw those gears away forever at adulthood and jump even harder using friction.",
        "target_audience_persona": "English-speaking mobile science & engineering Shorts viewers who love real biomechanics, precision mechanisms, and honest counter-intuitive twists.",
        "core_viewer_feeling_at_end": "Awe that evolution prototypes disposable ratchet gears in a millimeter-scale bug and upgrades past them, making every garden insect look like hidden machinery.",
        "central_curiosity_paradox": "Why would an insect evolve working mechanical gears to jump straight — and then permanently shed them right when it becomes a stronger adult?",
        "opening_hook_grammar": "in_medias_res_action",
        "hook_lands_within_s": 1.5,
        "seamless_loop": True,
        "epistemic_ledger": {
            "observed_evidence": [
                "Burrows & Sutton (Science 2013, 341:1254–1256) demonstrated functional 1:1 interlocking gears on the hind trochanters of Issus coleoptratus nymphs.",
                "Each curved strip (350–400 µm long, ~200 µm radius) carries 10–12 asymmetric filleted teeth tapering from 80 µm at base to 30 µm at tip, ~9 µm thick.",
                "Gear engagement synchronizes both hind legs within ~30 µs; nymph takeoff lasts ~2.01 ms reaching up to 3.9 m/s (~400g) across ~1 m (~200x body length).",
                "Pulling one leg's tendon on a dead nymph moved both hind legs simultaneously and produced a jump, proving mechanical coupling without neural commands.",
                "Gears are lost at the final moult; adults synchronize via coxal friction/protrusions and jump faster (up to 5.5 m/s in ~1.5 ms, ~700g, up to 1.1 m).",
                "Planthopper hind-leg gears were anatomically described in 1957; their propulsive synchronization function was proven in 2013 with high-speed video.",
            ],
            "scientific_inferences": [
                "Burrows & Sutton's leading hypothesis: nymphs replace broken gear teeth across 5–6 moults, whereas terminal adults cannot repair a broken tooth — favoring friction coupling in larger, stronger adults. Explicitly labeled 'hypothesis (Burrows & Sutton)' on screen and spoken as 'One leading hypothesis' in VO.",
            ],
            "illustrative_abstractions": [
                "Macro 3D gear engagement, counterfactual unsynchronized yaw-spin trajectories, dead-nymph single-tendon pull re-enactment, 240 Hz cannon-es rigid-body tooth detachment, matched-scale chitin-to-steel morph, and 1957->2013 micro-CT portal are pure-code 3D illustrations/re-enactments labeled on screen — never presented as real lab footage.",
            ],
        },
    },
    "anti_clone_declaration": {
        "selected_archetype_id": "W11_CELLULAR_INNER_CATHEDRAL",
        "staging_topology": "micron_scale_orthogonal_conjugate_curved_gear_strips_and_canopy_ballistic_bay",
        "primary_prop_anchor": "paired_1_to_1_asymmetric_filleted_400um_chitin_gear_strips_with_9um_teeth_and_1m_gold_ballistic_rail",
        "palette_family": "monarch_cam_obsidian_slate_chitin_amber_arthrodial_cyan_spine_gold_limit_coral",
        "dominant_sequence_pattern": "in_medias_res_gear_glint_to_canopy_ballistics_to_30us_mesh_to_dead_tendon_proof_to_moult_shedding_twist_to_friction_upgrade_to_1957_2013_archive",
        "hud_philosophy": "H5_EDITORIAL_CHAPTER_CARDS_ZERO_BOX",
        "why_not_previous_template": "Zero reuse of prior sets, props, or metaphors: unlike V7's warm timber hen-egg oviduct, V8's cryo-permafrost wolf pup, or V16's abyssal Dunkleosteus ocean, this film stages a 9:16 micrometer orthographic-conjugate twin-gear cathedral on an Issus hind coxa, a humid nettle-canopy 1 m ballistic bay, a final-moult 240 Hz shed-tooth spectacle, and a 1957 mahogany-to-2013 micro-CT portal — with 100% original SDF chitin meshes, hex-tiled reaction-diffusion cuticle shaders, and OpenPBR thin-film chitin glints.",
    },
    "dramaturgy": {
        "narrative_mode": "investigative_proof",
        "beats": beats_out,
        "see_hide_pairs": [
            {
                "hidden_element": "Curved 10–12-tooth trochanter gear strips hidden behind the opaque hind femora during normal crouch",
                "hide_shot_id": shots_out[2]["id"],
                "hide_method": "opaque_exterior_before_cutaway",
                "reveal_shot_id": shots_out[6]["id"],
                "reveal_method": "sagittal_or_xray_section",
            },
            {
                "hidden_element": "Gearless smooth adult coxa concealed inside the final-instar nymphal exuvia",
                "hide_shot_id": shots_out[14]["id"],
                "hide_method": "opaque_exuvia_before_moult_split",
                "reveal_shot_id": shots_out[16]["id"],
                "reveal_method": "moult_cutaway_to_smooth_adult_coxa",
            },
        ],
        "motifs": [
            {
                "motif_name": "Amber #F7C35F raking glint rolling across asymmetric chitin gear teeth above cyan arthrodial membrane",
                "planted_shot_id": shots_out[0]["id"],
                "callback_shot_id": shots_out[-1]["id"],
                "meaning_shift": "Opens as an impossible 'watch inside a bug' glint; returns at the loop seam as a temporary nymphal tool that evolution itself discards.",
            },
            {
                "motif_name": "Twin bilateral hind-leg arcs (amber nymph gears vs cyan adult friction)",
                "planted_shot_id": shots_out[3]["id"],
                "callback_shot_id": shots_out[20]["id"],
                "meaning_shift": "Starts as an unsynchronized red corkscrew failure; resolves as a gearless 5.5 m/s adult arc outjumping the geared 3.9 m/s nymph.",
            },
        ],
    },
    "production_design": {
        "color_script": {
            "base_hex": ["#0D121A", "#141D2B", "#D98A32", "#3AD4BE", "#EEF3FA"],
            "reserved_accent_hex": "#E86452",
            "accent_meaning": "Limit Coral #E86452 is reserved strictly for failure/loss states: out-of-sync yaw spin, broken unrepairable adult tooth, and the 'GEARS: OFF' moult climax.",
            "motif_hex": "#F7C35F",
            "act_progression": "Act 1 obsidian + chitin amber #D98A32 glints -> Act 2 humid canopy olive with #F7C35F 1 m ballistic gold -> Act 3 cyan/amber 30 µs mesh -> Act 4 slate lab re-enactment -> Act 5 amber draining to cold slate monochrome + #E86452 'GEARS: OFF' -> Act 6 cyan adult friction vs amber nymph -> Act 7 sepia 1957 resolving into cyan 2013 micro-CT -> Act 8 warm amber loop return.",
        },
        "bruce_block_visual_arc": {
            "space_progression": "Extreme 400 µm macro intimacy -> deep 1 m canopy ballistic space -> locked orthographic gear mesh -> clinical lab bench -> cavernous final-moult tooth-shedding bullet-time -> split compare vault -> mahogany-to-synchrotron tunnel -> Frame-0 macro intimacy.",
            "line_motif_progression": "Curved conjugate gear arcs -> dotted parabolas and red corkscrew spirals -> straight 30 µs lock lines -> vertical tendon pull vector -> radial falling tooth trajectories -> vertical split bar chart -> involute curves -> loop arc.",
            "shape_silhouette_code": "Stocky compact Issus nymph with sail-like hind femora contrasted against sharp asymmetric 80->30 µm ratchet teeth and smooth adult coxal domes.",
            "tone_contrast_progression": "6:1 raking macro chiaroscuro -> 3:1 dappled humid canopy -> 5:1 clinical re-enactment -> 14:1 slate/coral monochrome climax at final moult -> 4:1 warm amber loop affinity.",
            "climax_beat_id": "B5_TWIST",
            "climax_visual_contrast_0_to_100": 95,
            "resolution_visual_affinity_0_to_100": 82,
        },
    },
    "scene_geography": scenes_out,
    "shots": shots_out,
    "sound_dramaturgy": {
        "acoustic_world_signature": "Geometry-solved 3D chitin-tooth cotangent-Laplacian eigenmode clicks (1.25–9.5 kHz, zero samples), 2 ms pleural-arch catapult thwips, 12-tooth sequential ratchet foley, 26-body crystalline exuviae detach shower, Karplus-Strong D-minor clockwork ostinato + <245 Hz bowed cello bed, Shepard suction choked into a -240 dBFS vacuum, and pure-linear EBU R128 + 5 ms lookahead 4x true-peak limiter (no dynamic loudnorm pumping).",
        "pre_twist_silence_window_s": [VAC0, VAC1],
        "protected_hud_free_climax_windows_s": [[prot0, prot1]],
        "ticking_clock_or_pulse": "12 sequential tooth-mesh eigenmode clicks across S07–S09, 2 ms dead-nymph catapult zip in S11, and Karplus-Strong 8-bar loop-locked clockwork plucks.",
        "j_l_cut_bridges": [
            f"Shepard suction rises across 'when this insect grows up...' and chokes at {VAC0:.3f}s into {round((VAC1-VAC0)*1000):.0f} ms of digital vacuum before 'the gears vanish!'.",
            "Crystalline gear-detach tail L-cuts over the smooth adult coxa reveal before cyan friction micro-ridge clicks answer.",
            "Final loop line 'this same bug is about to jump again...' carries a soft amber glint click converging into Frame 0.",
        ],
    },
}

out_path = os.path.join(DIR, "director-plan.json")
with open(out_path, "w") as fh:
    json.dump(plan, fh, indent=2)
print(f"Wrote {out_path}: {len(shots_out)} shots, {len(beats_out)} beats, {DUR:.3f}s")
