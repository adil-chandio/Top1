"""V15 Gate 0.5: transform V14 director-plan into the V15 high-voltage visual-reboot plan.

Same story / VO / audio / timings (V14 lock reused) - all-new visual language.
Keeps every numeric/geometric field from V14 (linter-safe), rewrites art direction.
"""
import json
import os

V14 = "projects/dopamine-ka-jaal-v14/director-plan.json"
V15DIR = "projects/dopamine-ka-jaal-v15"
os.makedirs(V15DIR, exist_ok=True)

p = json.load(open(V14))

# ---------------------------------------------------------------- top-level
p["project_id"] = "dopamine-ka-jaal-v15"

p["producer_brief"]["one_sentence_premise"] = (
    "A high-voltage forensic reboot of the 3 AM dopamine-trap reckoning: every shot "
    "ignited by light-sweep reveals inside a Faraday darkroom, so no subject ever "
    "drowns in black again."
)
p["producer_brief"]["core_viewer_feeling_at_end"] = (
    "Electrified clarity - the viewer SEES the trap snap shut and shatter, then "
    "exhales with the dawn instead of squinting at shadows."
)
p["producer_brief"]["central_curiosity_paradox"] = (
    "If the trap glows this beautifully under the scanner, why does it still feel "
    "like drowning?"
)
p["producer_brief"]["opening_hook_grammar"] = "solid_specimen_laser_xray_slice"

p["anti_clone_declaration"] = {
    "selected_archetype_id": "W23_HIGH_VOLTAGE_FARADAY_DARKROOM",
    "staging_topology": "industrial_test_bay",
    "primary_prop_anchor": "faraday_cage_test_bay_copper_coil_array_glass_specimen_slab_ignited_dopamine_trace_skull_vault_scanner",
    "palette_family": "faraday_graphite_plasma_cyan_trial_amber",
    "dominant_sequence_pattern": "laser_ignition_hook_to_bay_reveal_to_portal_tunnel_ride_to_river_track_to_link_snap_gaps_to_forensic_card_to_flood_surge_to_frozen_vacuum_to_shard_dome_rupture_to_dawn_release",
    "hud_philosophy": "H3_FORENSIC_BLUEPRINT",
    "why_not_previous_template": (
        "V14 staged the same reckoning on a minimalist void stage (W20/H2) where "
        "macro subjects collapsed into unreadable black masses on flat grey. V15 "
        "reboots the visuals, not the story: a high-voltage Faraday darkroom "
        "(W23/H3) with a 3-point readability light law, per-shot unique camera "
        "grammar, laser light-sweep reveals, textured forensic surfaces, a frozen "
        "vacuum tableau, and a readable bullet-time shard dome - zero repeated "
        "framings, zero flat materials."
    ),
}

# ------------------------------------------------- production design reboot
p["production_design"]["color_script"] = {
    "base_hex": ["#0A0C10", "#232A33", "#E8E2D4"],
    "reserved_accent_hex": "#00E5FF",
    "accent_meaning": "Plasma cyan is the scanner's truth-light: every trap element (trace, river, links, tally, screen) must catch it on at least one rim or inlay or the shot fails readability review.",
    "motif_hex": "#FFB703",
    "motif_meaning": "Trial amber marks measured guilt: tally digits, the QEEMAT stamp, and the rupture shock-ring carry it.",
    "act_progression": "Act 1 ignites graphite dark with cyan scan-lines; Act 2 floods the bay in plasma current; Act 3 detonates into white rupture over amber; Act 4 washes graphite into bone-ivory dawn.",
    "readability_light_law": "Every shot carries key + rim + fill from three different directions; no subject may present more than 40% of its area below 8% luminance; every surface carries procedural texture (brushed metal, paper grain, etched glass) - flat grey is banned.",
}
p["production_design"]["bruce_block_visual_arc"] = {
    "contrast_arc": "From hairline cyan traces on graphite dark to full-frame white rupture, resolving into soft ivory dawn bands.",
    "affinity_arc": "Cold graphite/cyan affinity ruptured by amber trial marks, then warmed into dawn.",
    "line_motif_progression": "Ignited circuit traces harden into chain bars and dossier edges, shatter into shard vectors, then settle into horizontal dawn bands.",
    "climax_beat_id": "B7_VACUUM_RUPTURE_CLIMAX",
    "climax_visual_contrast_0_to_100": 92.0,
    "resolution_visual_affinity_0_to_100": 78.0,
    "visual_crescendo_rule": "No two consecutive shots share size+angle+move; the rupture dome is the only centered-symmetric frame in the film.",
}

# ------------------------------------------------------- scene re-dressing
for g in p["scene_geography"]:
    g["environment_summary"] = (
        "Faraday high-voltage test bay dressed over the V14 void geography: copper "
        "coil arcs, etched-glass specimen slabs, and scanner blades replace flat "
        "grey. Same bounds and screen direction as V14; all-new surface and light "
        "treatment. (" + g["scene_id"] + ")"
    )
    g["key_light_source_and_direction"] = (
        "Cyan plasma scanner key + magenta rim kicker + cool top fill; amber trial "
        "practicals on measurement beats."
    )

# ------------------------------------------------------------- V15 shots
V15_SHOTS = {
    "S01": dict(shot_size="MACRO", camera_angle="dutch_unease", move="probe_macro_glide",
                motivation="APPROACH", dof_mode="shallow",
                subject_id="ignited_dopamine_trace_and_rim_lit_skull_vault",
                dramatic_purpose="Ignite Frame 0: a laser scan-line sweeps etched glass and ignites the dopamine trace, revealing a rim-lit skull vault - readable in one glance, impossible to scroll past.",
                start_frame_desc="ECU of dark etched glass as a cyan laser line ignites left to right, lighting copper traces like fuses.",
                end_frame_desc="Probe glides to the skull vault edge, fully rim-sculpted in cyan with magenta kicker, river glowing between bone arches.",
                layers_fg_mg_bg=["defocused glass shards catching scan light", "ignited trace lines and skull vault edge", "Faraday coil arcs flickering in graphite dark"],
                rejected_alternative="Static centered macro blob - rejected: V14 proved centered blobs read as nothing."),
    "S02": dict(shot_size="MWS", camera_angle="overhead_gods_eye", move="static",
                motivation="HOLD_STILLNESS", dof_mode="deep",
                subject_id="faraday_bay_total_with_bed_island",
                dramatic_purpose="Locked God's-eye tableau presents the trap as a laboratory exhibit: bed-island centered on glass, scan rings animating within the still frame.",
                start_frame_desc="Overhead locked on the glowing phone as the first scan ring ignites around it.",
                end_frame_desc="Same locked tableau; three rings now orbit the phone, coil towers breathing at the corners.",
                layers_fg_mg_bg=["top-frame coil arc glow", "bed-island and phone", "bay floor grid fading to graphite"],
                rejected_alternative="Eye-level wide - rejected: no vertigo, no exhibit feeling."),
    "S03": dict(shot_size="MS", camera_angle="eye_level", move="truck_lateral",
                motivation="FOLLOW", dof_mode="medium",
                subject_id="witness_profile_and_phone_glow",
                dramatic_purpose="Lateral track follows the witness profile past scanner blades; face half-lit by phone glow, half by cyan key - readable, haunted.",
                start_frame_desc="Profile enters past a scanner blade flare.",
                end_frame_desc="Profile exits past second blade; phone glow stays center as the anchor.",
                layers_fg_mg_bg=["scanner blade flares whipping past", "witness profile and phone", "coil wall bokeh"],
                rejected_alternative="Static MS - rejected: zero kinetic energy against the VO accusation."),
    "S04": dict(shot_size="MS", camera_angle="pov_first_person", move="push_in",
                motivation="SUBJECTIVE", dof_mode="medium",
                subject_id="socket_portal_tunnel_rings",
                dramatic_purpose="First-person portal ride: concentric copper rings rush past the lens and burst into the river chamber - motion you feel in your chest.",
                start_frame_desc="Dark socket mouth with one ignited ring approaching fast.",
                end_frame_desc="Ring streaks smear past as cyan flood whites out the exit - hard cut into the river.",
                layers_fg_mg_bg=["near ring streaks", "tunnel ring succession", "exit flood glow"],
                rejected_alternative="Static portal closeup - rejected: V14's static blob had zero velocity readability."),
    "S05": dict(shot_size="MWS", camera_angle="low_angle_hero", move="tracking_follow",
                motivation="FOLLOW", dof_mode="deep",
                subject_id="dopamine_river_tracking_run",
                dramatic_purpose="Low heroic track races the dopamine river as filaments arc overhead like a living cathedral nave.",
                start_frame_desc="River surface rushing under a low lens, first filament arch ahead.",
                end_frame_desc="Third arch passes; ribbon hero prop gleams mid-river catching all three lights.",
                layers_fg_mg_bg=["spray and near-current streaks", "river body and ribbon prop", "filament arches receding"],
                rejected_alternative="Top-down river - rejected: hides scale, kills heroism."),
    "S06": dict(shot_size="BCU", camera_angle="eye_level", move="static",
                motivation="HOLD_STILLNESS", dof_mode="shallow",
                subject_id="chain_link_snap_gap",
                dramatic_purpose="Held macro on one link as it SNAPS: a visible gap tears open, spark burst and shock-ring fire on the exact snap frame.",
                start_frame_desc="Link straining, stress inlay glowing amber along the fracture line.",
                end_frame_desc="Gap open, sparks frozen mid-burst, shock-ring expanding past frame edge.",
                layers_fg_mg_bg=["out-of-focus second link", "snapping link and gap", "dark bay with single shaft"],
                rejected_alternative="Cutaway on the snap - rejected: the money moment must play in one held frame."),
    "S07": dict(shot_size="WS", camera_angle="high_angle_vulnerable", move="crane_arc",
                motivation="REVEAL", dof_mode="deep",
                subject_id="chain_span_tally_ignition",
                dramatic_purpose="Crane arc reveals the full chain span as amber tally digits ignite link by link with each VO count.",
                start_frame_desc="High on the span's start, first tally digit igniting.",
                end_frame_desc="Arc completes over the span; three digits burning, fourth link straining.",
                layers_fg_mg_bg=["crane-passing coil arm", "chain span and tallies", "bay depth with river glow"],
                rejected_alternative="Flat side view - rejected: tallies need depth to read as accumulation."),
    "S08": dict(shot_size="MS", camera_angle="ots_relational", move="orbit_arc",
                motivation="RELATE", dof_mode="medium",
                subject_id="dossier_ring_orbit",
                dramatic_purpose="Over-shoulder orbit relates the witness to the evidence ring as paper snaps freeze mid-air around them.",
                start_frame_desc="OTS on witness shoulder, ringossier ring entering.",
                end_frame_desc="Orbit lands facing the ring; two paper snaps suspended, verdict beam on.",
                layers_fg_mg_bg=["witness shoulder", "evidence ring and papers", "amber verdict beam haze"],
                rejected_alternative="Flat dossier insert - rejected: evidence must confront the witness spatially."),
    "S09": dict(shot_size="CU", camera_angle="dutch_unease", move="static",
                motivation="EXPRESSIVE", dof_mode="shallow",
                subject_id="textured_verdict_card",
                dramatic_purpose="Locked-off CU on the verdict card - paper grain, tally columns, QEEMAT stamp - with an in-shot focus rack from tally to stamp as the price is read.",
                start_frame_desc="CU on tally column, fibers and ink bleed visible, stamp soft behind.",
                end_frame_desc="Same locked frame; focus now bites the QEEMAT stamp as the projected beam flares the card edge.",
                layers_fg_mg_bg=["paper edge curl", "card face with tally and stamp", "beam haze and ring bokeh"],
                rejected_alternative="Flat grey card - rejected: V14's untextured card was the weakest frame of the film."),
    "S10": dict(shot_size="MWS", camera_angle="ground_worm_level", move="static",
                motivation="HOLD_STILLNESS", dof_mode="medium",
                subject_id="flood_surge_worm_angle",
                dramatic_purpose="Locked worm-level frame as the dopamine flood surges over the lens - the viewer drowns looking up while the camera refuses to flinch.",
                start_frame_desc="Locked low frame; flood wall rising at frame top, floor grid below.",
                end_frame_desc="Flood swallows the lens; cut on white-cyan吞没 to vertigo.",
                layers_fg_mg_bg=["floor grid rushing", "flood wall and spray", "coil silhouettes above"],
                rejected_alternative="High-angle flood - rejected: looking down at water feels safe."),
    "S11": dict(shot_size="MS", camera_angle="eye_level", move="dolly_zoom",
                motivation="EXPRESSIVE", dof_mode="medium",
                subject_id="vertigo_stretch_witness",
                dramatic_purpose="The vertigo stretch: background warps while the witness holds center, breath-synced grade pulsing with the heartbeat grid.",
                start_frame_desc="MS witness, bay stable behind.",
                end_frame_desc="Full dolly-zoom stretch, background smeared, witness sharp - dread peak.",
                layers_fg_mg_bg=["breath-fogged near air", "witness", "warping bay depth"],
                rejected_alternative="Static dread hold - rejected: pressure must be optical, not just acted."),
    "S12": dict(shot_size="ECU", camera_angle="low_angle_hero", move="static",
                motivation="HOLD_STILLNESS", dof_mode="shallow",
                subject_id="frozen_vacuum_tableau",
                dramatic_purpose="Vacuum as frozen time: a link, three droplets, and dust halt mid-air in a single cold shaft - silence you can see.",
                start_frame_desc="ECU tableau, motion already dead, dust sharp as stars.",
                end_frame_desc="Same held frame; one droplet trembles - the vacuum is about to break.",
                layers_fg_mg_bg=["nearest droplet bokeh", "link and suspended droplets", "single shaft in black"],
                rejected_alternative="Abstract blur wash - rejected: V14's smear had no anchor and read as a focus error."),
    "S13": dict(shot_size="WS", camera_angle="low_angle_hero", move="static",
                motivation="EXPRESSIVE", dof_mode="deep",
                subject_id="rupture_shard_dome_and_ruko",
                dramatic_purpose="Bullet-time shard dome: all 24 shards frozen in a readable hemisphere over the slab, shock-ring expanding, one monumental RUKO.",
                start_frame_desc="White-cyan flash decays; shard dome emerging in frozen array, RUKO igniting center.",
                end_frame_desc="Dome fully readable, shock-ring past frame, RUKO holds alone - then release.",
                layers_fg_mg_bg=["floor-level spark sheet", "shard dome and shock-ring", "bay in flash falloff"],
                rejected_alternative="Chaotic shard spray - rejected: chaos is unreadable; the dome makes rupture legible and iconic."),
    "S14": dict(shot_size="MWS", camera_angle="eye_level", move="crane_arc",
                motivation="ORIENT", dof_mode="deep",
                subject_id="dawn_crane_release",
                dramatic_purpose="Crane rises as warm dawn washes the bay; witness in wide silhouette sets the phone down - release, not acting.",
                start_frame_desc="Low on the slab, first warm band cutting the cyan.",
                end_frame_desc="Crane high; witness small, free, walking out of the cage line.",
                layers_fg_mg_bg=["cooling coil steam", "witness and slab", "dawn bands widening"],
                rejected_alternative="Mannequin closeup - rejected: V14's plastic figure broke believability; wide silhouette keeps dignity."),
    "S15": dict(shot_size="WS", camera_angle="high_angle_vulnerable", move="crane_arc",
                motivation="RHYTHM", dof_mode="deep",
                subject_id="loop_return_glass_descent",
                dramatic_purpose="Rhythmic crane descent spirals back onto the etched glass where S01's first trace ignites - the loop closes as a match-cut.",
                start_frame_desc="High over the dawn bay, glass slab glinting below.",
                end_frame_desc="Glass fills frame edge to edge; first trace spark fires - frame 1140 kisses frame 0.",
                layers_fg_mg_bg=["dawn haze", "bay and slab", "glass micro-texture"],
                rejected_alternative="Fade to black - rejected: loops must cut on motion, never fade."),
}

# fix accidental non-ascii in S10 (keep file pure ascii for safety)
V15_SHOTS["S10"]["end_frame_desc"] = "Flood swallows the lens; cut on white-cyan wash to vertigo."

EASE = {"S01": "easeOutQuart", "S03": "easeInOutCubic", "S04": "easeInOutCubic",
        "S05": "easeInOutSine", "S07": "easeInOutSine", "S08": "easeInOutCubic",
        "S11": "easeInQuad", "S14": "easeInOutSine",
        "S15": "easeInOutSine"}
for sh in p["shots"]:
    ov = V15_SHOTS[sh["id"]]
    for k, v in ov.items():
        if k == "layers_fg_mg_bg":
            v = {"fg": v[0], "mg": v[1], "bg": v[2]}
        sh[k] = v
    if sh["move"] == "static":
        sh.pop("ease", None)
    else:
        sh["ease"] = EASE[sh["id"]]
    if sh["id"] == "S05":
        sh["subject_width_m"] = 0.44  # 9:16 clipping guard for the low river track
    if sh["id"] == "S10":
        sh["subject_width_m"] = min(sh["subject_width_m"], 0.44)

# ------------------------------------------------- beat routes: rotate 5/5
ROUTES = ["LITERAL_SPECIMEN", "PROCESS_MECHANISM", "PHYSICAL_ANALOGY",
          "CONSEQUENCE_AFTERMATH", "HUMAN_OR_CREATURE_WITNESS"]
used = []
for b in p["dramaturgy"]["beats"]:
    r = b.get("visual_route")
    if r not in used:
        used.append(r)
print("V14 beat routes:", used)
rot = {r: ROUTES[(ROUTES.index(r) + 2) % len(ROUTES)] for r in used}
for b in p["dramaturgy"]["beats"]:
    b["visual_route"] = rot[b["visual_route"]]
print("V15 beat routes:", sorted({b['visual_route'] for b in p['dramaturgy']['beats']}))

json.dump(p, open(f"{V15DIR}/director-plan.json", "w"), indent=2, ensure_ascii=True)
print("WROTE", f"{V15DIR}/director-plan.json")
