import json

F = 1 / 30
def t(fr: int) -> float:
    return round(fr * F, 6)

DUR = round(596 * F, 6)  # 19.866667s @ 30fps (596 frames)

def shot(sid, beat, scene, fr0, fr1, subject, subj_w, size, angle, pos, look, lens,
         dof, move, ease, motiv, hold_still, purpose, reason, fg, mg, bg, sfd, efd,
         ex0, ey0, ex1, ey1, cut_in, murch, rejected=None):
    return {
        "id": sid,
        "beat_id": beat,
        "scene_id": scene,
        "t0": t(fr0),
        "t1": t(fr1),
        "subject_id": subject,
        "subject_width_m": subj_w,
        "shot_size": size,
        "camera_angle": angle,
        "camera_pos_xyz": pos,
        "look_at_xyz": look,
        "lens_mm_equiv": lens,
        "dof_mode": dof,
        "move": move,
        "ease": ease,
        "motivation": motiv,
        "held_stillness_beat": hold_still,
        "dramatic_purpose": purpose,
        "reason": reason,
        "layers_fg_mg_bg": {"fg": fg, "mg": mg, "bg": bg},
        "start_frame_desc": sfd,
        "end_frame_desc": efd,
        "eye_trace_start_xy": [ex0, ey0],
        "eye_trace_end_xy": [ex1, ey1],
        "cut_in_type": cut_in,
        "murch_cut_driver": murch,
        **({"rejected_alternative": rejected} if rejected else {}),
    }

plan = {
    "schema_version": "1.0.0",
    "project_id": "the-quiet-fix-original-v1",
    "channel": "monarch-edits",
    "format": "9:16_short",
    "fps": 30,
    "duration_s": DUR,
    "producer_brief": {
        "topic_summary": (
            "An original 20-second wordless 3D motivational short: a lone black stick-figure "
            "climber crosses a fog chasm by hammering his own spear rungs into a sheer cliff face "
            "(WORK, LEARN, BUILD, GROW, SUCCESS summit + golden trophy), while a follow-the-leader "
            "crowd watches from the opposite ledge until a single golden beam answers them."
        ),
        "core_dramatic_question": "Who actually reaches the summit — the one who builds his own rungs, or the crowd that only watches him do it?",
        "target_emotion_arc": "Hushed curiosity at the still crowd -> kinetic suspense on each rung strike -> triumphant stillness at the summit -> cold shock as the beam answers the spectators.",
        "audience_takeaway": "Effort compounds in silence; spectacle without work is an audience, not an ascent.",
        "target_audience_persona": "Young builders and strivers (16-30) scrolling motivational cinema; creators studying wordless visual storytelling and percussion-locked animation.",
        "core_viewer_feeling_at_end": "Quiet resolve — I should build my own rungs instead of watching the climb.",
        "central_curiosity_paradox": "A silent hero out-climbs a whole gripping crowd using only self-forged iron and gravity — strength appears in the climber who carries nothing.",
        "opening_hook_grammar": "COLD_OPEN_CONSEQUENCE_FIRST",
        "hook_lands_within_s": 1.2,
        "seamless_loop": False,
        "epistemic_ledger": {
            "observed_evidence": [
                "Internally analyzed 19.87s reference specimen (HEVC 720x1280@30fps, 0 voiceover, one hard cut at 12.6s, dip-to-black 15.5s, vacuum-then-stinger logo ignition 16.2s); beat map and frame inventory documented in docs/reference-forensics/the-quiet-fix-reel-forensic-2026-11-30.md.",
                "All actions in the reference are locked to percussion strikes; silence used only at the 0.45s pre-ignition vacuum.",
            ],
            "scientific_inferences": [
                "Kinetic percussion synchronization (action on kick/snare) measurably raises perceived impact of each strike; verified via 10ms RMS burst alignment in the reference analysis.",
            ],
            "illustrative_abstractions": [
                "Stick-figure chasm ascent is a pure illustrative metaphor for self-forged progress; no real-world measurement is claimed. The golden beam is a symbolic judgment/selection motif, not a physical phenomenon.",
            ],
        },
    },
    "anti_clone_declaration": {
        "selected_archetype_id": "W20_STARK_CHIAROSCURO_VOID_SPOTLIGHT",
        "staging_topology": "minimalist_sculptural_stage",
        "primary_prop_anchor": "self_hammered_spear_rung_ladder_into_summit_chasm_cliff",
        "palette_family": "obsidian_charcoal_slate_bone_ivory_and_single_gold_reserve",
        "dominant_sequence_pattern": "ascending_montage_rhyme_return_beam_jawab",
        "hud_philosophy": "H0_PURE_CINEMA",
        "why_not_previous_template": (
            "Unlike every prior Top1 film (obsidian/teal/amber lab turntables, Karoo ochre field digs, "
            "glacial permafrost whites, surgical coop theaters), this is a zero-HUD mono-void chiaroscuro "
            "diorama: black capsule-limb figures edged by a single cool Fresnel rim, one reserved gold accent "
            "for the trophy/beam mechanism, horizontal rungs driven into a sheer cliff — no lab props, no UI, "
            "no pedestals, no teal, and the only camera grammar is locked stillness versus one tilt-follow."
        ),
        "user_explicit_template_override": False,
    },
    "dramaturgy": {
        "dominant_mode": "SUSPENSE",
        "narrative_mode": "SUSPENSE",
        "beats": [
            {
                "beat_id": "B1_CROWD_ORDINARY_WORLD",
                "t0": t(0), "t1": t(60),
                "narrative_claim": "A spear-gripping crowd of black stick-figures stands rigid on the near ledge, eyes dead-white, watching the empty chasm; a lone figure detaches from the edge and climbs down toward his own jump.",
                "audience_emotion": "Hushed unease — the followers are asleep; the odd one out is awake.",
                "intensity_0_to_100": 58,
                "visual_route": "LITERAL_SPECIMEN",
                "audience_knows_vs_hidden": "Viewer sees the whole crowd idle; does not yet know which one will move — or why the chasm matters.",
            },
            {
                "beat_id": "B2_DEPARTURE_FIRST_LEAP",
                "t0": t(60), "t1": t(120),
                "narrative_claim": "The lone climber leaps the chasm gap, catches the first pinned spear, and wedges it into the far cliff like a lever; the drop below him is pure fog void.",
                "audience_emotion": "Sharp intake — the first crossing commits body to consequence.",
                "intensity_0_to_100": 66,
                "visual_route": "HUMAN_OR_CREATURE_WITNESS",
                "audience_knows_vs_hidden": "Viewer sees the jump and the wedge; the five-rung ladder he is about to forge is still hidden inside the cliff.",
            },
            {
                "beat_id": "B3_RUNG_ASCENT_WORK_GROW",
                "t0": t(120), "t1": t(315),
                "narrative_claim": "WORK, LEARN, BUILD, GROW: each spear slam lands on the kick drum; the climber hammers every rung into the rock, hangs from his own iron, rises past WORK and LEARN into BUILD and GROW in long tracking frames. Across the void the watchers curdle into mockery: bodies rocking with laughter, jabbing pointed fingers, and five blades hurled from the crowd (frames ~116, ~146, ~196, ~245, ~268) that spear into the cliff inches from his grip — contempt answered stroke for stroke.",
                "audience_emotion": "Rhythmic awe with a queasy undertow — sweat math you can hear, effort as scoreboard, and under it the warning: the laughing crowd is the drop he must out-climb.",
                "intensity_0_to_100": 90,
                "visual_route": "PROCESS_MECHANISM",
                "audience_knows_vs_hidden": "Viewer watches four of five stations resolve; the SUCCESS plateau and trophy remain withheld by cliff occlusion until the tilt reveals them.",
            },
            {
                "beat_id": "B4_SUMMIT_TROPHY_HOLD",
                "t0": t(315), "t1": t(378),
                "narrative_claim": "On the final GROW spear the climber handstands, releases the shaft, and lands beside the golden trophy at SUCCESS; he does not touch it — he just stands with it.",
                "audience_emotion": "Quiet triumph without confetti — mastery as posture, not pageant.",
                "intensity_0_to_100": 78,
                "visual_route": "CONSEQUENCE_AFTERMATH",
                "audience_knows_vs_hidden": "Trophy and summit fully revealed; what the crowd will do next is still withheld.",
            },
            {
                "beat_id": "B5_GOLDEN_JUDGMENT_BEAM",
                "t0": t(378), "t1": t(465),
                "narrative_claim": "Hard cut rhymes back to the still-laughing crowd: mid-mockery, arms raised in triumph — and a single golden beam falls out of the top-right sky and strikes the one who led the jeers; their own thrown blades rain past them into the dark; the rest recoil into darkness. Karma, wordless and total.",
                "audience_emotion": "Cold electric shock — the very hands that hurled iron at him are the first reached for by the light; laughter expires inside the silence.",
                "intensity_0_to_100": 97,
                "visual_route": "PHYSICAL_ANALOGY",
                "audience_knows_vs_hidden": "Peak reveal: the beam is the film's only verdict, landing without a single spoken word.",
            },
            {
                "beat_id": "B6_BLACK_SIGN_OFF",
                "t0": t(465), "t1": t(596),
                "narrative_claim": "True black. Half a second of digital silence, one sub-bass stinger, and the words THE QUIET FIX surface in the dark — no logos, no handles, no credits.",
                "audience_emotion": "Silence with a pulse; the echo of the beam still resolving.",
                "intensity_0_to_100": 34,
                "visual_route": "LITERAL_SPECIMEN",
                "audience_knows_vs_hidden": "Full stop; the film withholds any explanation and lets the thud answer.",
            },
        ],
        "see_hide_pairs": [
            {
                "hidden_element": "The SUCCESS plateau and golden trophy above the fourth rung",
                "hide_shot_id": "S01",
                "reveal_shot_id": "S06",
                "withholding_technique": "Cliff face crops the summit out of frame through the entire ascent; only the GROW tilt at the end of B3 unveils the plateau lip and trophy silhouette.",
            },
            {
                "hidden_element": "That the crowd is hurling blades at him at all — the throw exchange only reads whole in the wide",
                "hide_shot_id": "S04",
                "reveal_shot_id": "S06",
                "withholding_technique": "Close tracking frames stay glued to the climber and the rock; the locked GROW-reveal wide is the first frame where the full blade arcs across the chasm and the crowd laughter reads as one tableau.",
            },
        ],
        "motifs": [
            {
                "motif_name": "Gold reserved exclusively for the trophy and the judgment beam",
                "planted_shot_id": "S08",
                "callback_shot_id": "S10",
                "meaning_shift": "First read as reward-for-work (trophy beside the climber), second read as verdict-on-watchers (beam onto the crowd) — same gold, two ethics.",
            },
            {
                "motif_name": "Blades hurled in contempt — iron thrown at the striver — answered by the verdict beam",
                "planted_shot_id": "S03",
                "callback_shot_id": "S10",
                "meaning_shift": "First read as taunting debris (contempt aimed at the climb), second read as the very iron that never lands while light finds the mockers — cruelty returns as exposure.",
            },
        ],
    },
    "production_design": {
        "world_description": (
            "A void diorama: two sheer near-black cliff masses divided by a fog-drowned chasm, layered slate "
            "mountain silhouettes behind, a hard starfield above. Near ledge: the motionless crowd (10-12 capsule-limb "
            "figures, white half-lidded eyes, gripping iron spears). Far cliff: five diegetic chisel-cut stations "
            "WORK / LEARN / BUILD / GROW / SUCCESS letterspaced into the rock, each lit only when earned. Summit plateau "
            "holds one low-poly lathe-turned golden trophy."
        ),
        "lighting_paradigm": (
            "Chiaroscuro void key: a single high cool source (~7500K) rakes both rims, figures stay obsidian with a narrow "
            "Fresnel edge at ~20 degrees elevation; 6:1 to 12:1 contrast through the climb; summit hold softens to 3:1; the "
            "beam beat is the only additive volumetric (5600K core falling 3-stops into amber) and the only time the frame "
            "leaves negative space."
        ),
        "color_script": {
            "base_hex": ["#101725", "#1B2433", "#273349", "#05070C"],
            "reserved_accent_hex": "#E3B04B",
            "accent_meaning": "The only warm frequency in the film: the trophy and the judgment beam — reward and verdict as the same light",
            "motif_hex": "#8E99AB",
            "act1_palette_mood": "Cold slate void, crowd in dead matte black, rim-light only; no gold anywhere",
            "act2_palette_mood": "Same cold palette; stations ignite one by one in bone-white as the climber lands",
            "act3_palette_mood": "Gold enters only on the summit trophy and the falling beam; crowd recoils into unlit silhouette",
            "act_progression": [
                "Slate void, zero gold, rim-light restraint",
                "Bone-white station ignition ladder, gold still withheld",
                "Gold trophy hold, then gold beam verdict, then black",
            ],
        },
        "bruce_block_visual_arc": {
            "climax_beat_id": "B5_GOLDEN_JUDGMENT_BEAM",
            "climax_visual_contrast_0_to_100": 92,
            "resolution_visual_affinity_0_to_100": 58,
            "space_progression": "Locked horizontal two-cliff tableau -> vertical ladder of five stations -> plateau plateaus -> snap back to horizontal rhyme -> black.",
            "tone_progression": "Flat 6:1 affinity crowd tableau -> strobing station-strike contrast up the face -> 12:1 summit chiaroscuro -> single-beam 20:1 spike -> 1:1 black sign-off.",
        },
    },
    "scene_geography": [
        {
            "scene_id": "THE_CHASM",
            "bounds_xyz_m": [26.0, 34.0, 12.0],
            "key_light_direction_xyz": [0.35, 0.78, 0.52],
            "line_of_action_xz": [-13.0, 0.0, 13.0, 0.0],
            "allowed_camera_side": 1,
            "scale_reference_object": "1.8m climber versus 26m cliff strata band and 3.2m golden trophy pedestal height ratio",
        },
    ],
    "shots": [
        shot("S01", "B1_CROWD_ORDINARY_WORLD", "THE_CHASM", 0, 48,
             "crowd_ledge_figures", 3.6, "EWS", "eye_level",
             [0.0, 2.2, 13.5], [0.0, 2.0, 0.0], 35, "deep", "static", None, "HOLD_STILLNESS", True,
             "Open on the dead-eyed spear crowd in locked wide so the audience registers total stillness before the first kick at 1.0s.",
             "Locked 35mm eye-level wide holds both cliff masses and the chasm; no movement until the hook kick lands — stillness IS the hook.",
             "Fog tendrils drifting across chasm void", "Ten rigid capsule-limb figures gripping iron spears on near ledge", "Layered slate ridge silhouettes under hard starfield",
             "Crowd frozen on near ledge, spears vertical; first kick drum-thump enters",
             "The lone climber detaches from frame-left edge toward the chasm lip",
             0.50, 0.60, 0.30, 0.66, "HARD_CUT_ON_ACTION", "EMOTION_51",
             "Rejected a slow pan across the crowd; static lock makes their wake-up scarier."),
        shot("S02", "B2_DEPARTURE_FIRST_LEAP", "THE_CHASM", 48, 86,
             "lone_climber_departure", 1.8, "WS", "low_angle",
             [-2.2, 1.1, 8.6], [2.0, 4.6, 0.0], 28, "deep", "push_in", "easeOutQuart", "APPROACH", False,
             "Compress from crowd tableau onto the lone climber perched at the chasm lip, spear lever already wedged into the far rock, first leap in wind-up; behind him low laughter is already rippling across the ledge — the calm is curdling before the first kick.",
             "28mm push-in from low angle stacks the leap vector against the fog void; the climb's whole thesis (self-forged ladder) is staged in one move.",
             "Blurred near-ledge rock lip in extreme foreground", "Climber mid-squat at chasm edge, spear tip buried in far cliff", "Far cliff face with five unlit station cuts and the hidden summit",
             "Low wide: climber crouched at void lip, hammer poised",
             "Climber airborne across the chasm, arms back, spear lever sings",
             0.30, 0.66, 0.34, 0.55, "HARD_CUT_ON_ACTION", "STORY_23",
             "Rejected a whip-pan chasm reveal — a slow push keeps the void heavy."),
        shot("S03", "B2_DEPARTURE_FIRST_LEAP", "THE_CHASM", 86, 120,
             "lone_climber_leap", 1.8, "MWS", "low_angle",
             [0.4, 2.4, 9.2], [2.2, 4.0, 0.0], 40, "deep", "tracking_follow", "easeInOutCubic", "FOLLOW", False,
             "Track the gap crossing sideways as the climber arcs onto the first pinned spear and hangs above the drop; the first blade sings across the void at frame ~116 and quivers into the rock below him.",
             "40mm lateral track keeps his silhouette readable against the fog while the cliff enters frame-right; no cut yet — the crossing must read in one breath.",
             "Kicked dust and pebble spray off the near lip", "Climber mid-air arc then snag-hang on the wedged spear shaft", "Far cliff with unlit station cuts sliding into frame",
             "Climber launching; spear shaft still trembling from the wedge",
             "Climber dangling from the first rung, legs swinging over raw void",
             0.34, 0.55, 0.62, 0.52, "HARD_CUT_ON_ACTION", "RHYTHM_22",
             None),
        shot("S04", "B3_RUNG_ASCENT_WORK_GROW", "THE_CHASM", 120, 183,
             "climber_work_learn_rungs", 1.7, "MS", "eye_level",
             [1.0, 4.2, 7.6], [2.6, 5.2, 0.0], 50, "shallow", "tracking_follow", "easeInOutCubic", "FOLLOW", False,
             "First hammer passage: two WORK/LEARN spear slams with crack-web flashes and spark spits locked to kicks at 4.4s and 6.1s — blades whistle past his head at ~146 and ~196, each thwack landing a breath before the slam it mocks.",
             "50mm shallow focus hugs hands and spearhead; motion keeps the body secondary while the iron reads as the protagonist.",
             "Passing crack-debris motes in rim light", "Climber hammering two rungs; impact stars bloom on contact frames", "Diffused slate void with ridge parallax drifting right-to-left",
             "Hammer rises for slam one at WORK cut",
             "Second rung settles at LEARN; dust sifts past his face",
             0.62, 0.52, 0.55, 0.44, "HARD_CUT_ON_ACTION", "STORY_23",
             None),
        shot("S05", "B3_RUNG_ASCENT_WORK_GROW", "THE_CHASM", 183, 231,
             "climber_build_rung", 1.7, "MS", "low_angle",
             [1.4, 6.0, 7.2], [2.5, 7.4, 0.0], 50, "deep", "tilt", "easeInOutCubic", "ORIENT", False,
             "Camera tilts up the face as the climber passes BUILD; the GROW cut still dark above him — height is the drama.",
             "Tilt-follow converts vertical rock into a scoreboard; nothing but his hands and the next uncut stone exist for six seconds.",
             "Static foreground rock rib", "Climber forcing BUILD slam; GROW letters waiting above, unlit", "Upper chasm fog thinning toward starfield",
             "Hammer at apex for the BUILD strike",
             "BUILD letters ignite bone-white; GROW letters loom unlit above",
             0.55, 0.44, 0.52, 0.33, "HARD_CUT_ON_ACTION", "SPACE_3D_4",
             "Rejected tilting during the slam itself; tilting through the hold lets the letters answer."),
        shot("S06", "B3_RUNG_ASCENT_WORK_GROW", "THE_CHASM", 231, 285,
             "climber_grow_reveal", 2.6, "MWS", "eye_level",
             [0.0, 7.6, 9.6], [2.4, 8.9, 0.0], 35, "deep", "static", None, "HOLD_STILLNESS", False,
             "Widen to finally reveal the summit lip and the trophy silhouette as the climber hangs at GROW — the withheld prize enters the story; the wide is the first full read of the duel: blades quivering in the rock around him, the laughing crowd ranged across the ledge, and the summit he is out-climbing them to reach.",
             "Locked 35mm reframes the whole ladder for one breath; the eye finally sees WORK-to-summit in a single geometry.",
             "Passing fog veils at frame edges", "Climber clinging at GROW cut; full ladder now visible below", "Summit lip unveiled with small trophy silhouette against stars",
             "Locked wide: climber small on the ladder, trophy winking above",
             "His gaze snaps upward to the summit; BUILD burns below him",
             0.52, 0.33, 0.50, 0.42, "HARD_CUT_ON_ACTION", "EMOTION_51",
             None),
        shot("S07", "B3_RUNG_ASCENT_WORK_GROW", "THE_CHASM", 285, 315,
             "climber_grow_spear", 1.7, "MS", "eye_level",
             [1.2, 9.3, 7.4], [2.3, 9.6, 0.0], 50, "deep", "tilt", "easeOutQuart", "ORIENT", False,
             "GROW strike and handstand flourish compressed into the final two seconds of the ascent — athletic punctuation before the plateau.",
             "Tilt-up on the last slam ends framing the inverted handstand against fog; the body stops moving only when gravity does.",
             "Kicked pebbles raining past lens", "Handstand invert balancing on the GROW shaft", "Summit lip slicing into frame-top at the cut",
             "GROW slam detonates snow-crack flashes",
             "Inverted silhouette holds one frame before the leap",
             0.50, 0.42, 0.52, 0.30, "HARD_CUT_ON_ACTION", "RHYTHM_22",
             None),
        shot("S08", "B4_SUMMIT_TROPHY_HOLD", "THE_CHASM", 315, 378,
             "summit_trophy_standoff", 2.1, "MWS", "low_angle",
             [0.6, 11.6, 8.2], [2.3, 12.0, 0.0], 40, "shallow", "push_in", "easeOutQuart", "APPROACH", True,
             "Slow push toward the climber standing beside the untouched golden trophy; he does not take it; the frame holds in silence for three beats.",
             "Low-angle 40mm push stacks his black silhouette against the one warm object in the film; restraint is the punchline — he already earned it.",
             "Summit grass-shadow and trophy pedestal base in soft foreground", "Climber and trophy side-by-side at plateau edge; his hand hovers, withdrawn", "Starfield and dead-calm void behind both figures",
             "Climber lands seated at plateau edge, fingers brushing stone",
             "Climber stands, trophy undisturbed; one arm extends across the chasm toward the crowd",
             0.52, 0.30, 0.50, 0.38, "HARD_CUT_ON_ACTION", "EMOTION_51",
             "Rejected him grabbing the trophy — the withheld touch is the film's whole ethic."),
        shot("S09", "B5_GOLDEN_JUDGMENT_BEAM", "THE_CHASM", 378, 408,
             "crowd_ledge_figures", 3.6, "EWS", "eye_level",
             [0.0, 2.2, 13.5], [0.0, 2.0, 0.0], 35, "deep", "static", None, "HOLD_STILLNESS", True,
             "Rhyme hard cut to the opening wide: the crowd is mid-laugh, rocking with it; one two-arm raise ripples down the line — and the laughter curdles as the beam enters from top-right.",
             "Identical locked tableau as S01 so the audience feels the ground loop; any camera move would break the rhyme.",
             "Same fog veils drifting through the chasm", "Crowd raising arms in a cheer; leader figure center-frame", "Thin gold shaft entering from top-right corner",
             "Crowd frame-matches S01 exactly; arms begin to rise",
             "Beam tip touches the leader's raised hands; sparks born",
             0.50, 0.60, 0.62, 0.38, "HARD_CUT_ON_ACTION", "EMOTION_51",
             None),
        shot("S10", "B5_GOLDEN_JUDGMENT_BEAM", "THE_CHASM", 408, 450,
             "beam_verdict", 1.2, "MS", "low_angle",
             [0.4, 2.6, 10.8], [0.6, 3.4, 0.0], 50, "shallow", "static", None, "HOLD_STILLNESS", False,
             "The verdict lands on the mockers: beam detonates on the jeer-leader; white-gold particle splash; the same hands that threw blades claw at their own faces; the surrounding crowd sears to silhouette; one judicial flinch of camera — held still otherwise.",
             "Locked medium close shot keeps the impact centered; camera never flinches so the light does all the talking.",
             "Raining spark debris streaking past lens", "Beam impact burst, leader frozen inside the splash core", "Blinding vertical glare resetting the black exposure",
             "Beam reaches the leader; hands ablaze in gold",
             "Burst peaks; crowd rims flare then die; frame crushes toward black",
             0.62, 0.38, 0.50, 0.52, "HARD_CUT_ON_ACTION", "EMOTION_51",
             "Rejected a sustained handheld drift — one single flinch on the verdict frame keeps the judgement judicial, not hectic."),
        shot("S11", "B5_GOLDEN_JUDGMENT_BEAM", "THE_CHASM", 450, 465,
             "crowd_recoil_silhouette", 3.6, "EWS", "eye_level",
             [0.0, 2.2, 13.5], [0.0, 2.0, 0.0], 35, "deep", "static", None, "HOLD_STILLNESS", True,
             "Return to the wide: crowd in black silhouette reeling; beam burns out; two spent blades clatter off the ledge into the fog; the chasm swallows the last glow.",
             "Wide holds the aftermath without close-ups — silhouettes say enough.",
             "Drifting ash and spark motes falling across the ledge", "Crowd dark silhouettes staggering; beam collapsing to a thread", "Chasm void swallowing the gold residue",
             "Silhouettes buckling away from center",
             "Beam dies; only rim-light remains on the crowd",
             0.50, 0.52, 0.50, 0.58, "HARD_CUT_ON_ACTION", "SPACE_3D_4",
             None),
        shot("S12", "B6_BLACK_SIGN_OFF", "THE_CHASM", 465, 596,
             "black_title_card", 2.0, "WS", "eye_level",
             [0.0, 2.0, 13.5], [0.0, 2.0, 0.0], 35, "deep", "static", None, "HOLD_STILLNESS", True,
             "Digital black, 0.45s vacuum, then a single sub-bass stinger at 16.2s as THE QUIET FIX surfaces in dim bone-white — no logos, no handles.",
             "A typographic black-out end card mirrors the source grammar (vacuum -> ignition) without any third-party mark or watermark.",
             "True black, zero texture", "Bone-white letterspaced THE QUIET FIX centered, fading in on the stinger", "Nothing — void stays void",
             "Total black; room tone absent",
             "Title breath fades; digital silence continues to frame 596",
             0.50, 0.50, 0.50, 0.50, "HARD_CUT_ON_ACTION", "EYE_TRACE_7",
             "Rejected any logo mark or social handle end-card per explicit production law: zero logos, zero watermarks."),
    ],
    "sound_dramaturgy": {
        "acoustic_world_bed": (
            "Synthetic dark instrumental score (no voiceover): sub-drop percussion locking every physical strike, "
            "plus blade whooshes (frames 116/146/196/245/268), cliff-thwacks on embed, low crowd-jeer murmur swells under the "
            "mockery windows (4.3-5.3/6.1-7.1/8.0-9.0/12.55-13.9s), a descending chuckle-sting at 13.58s right before the verdict, "
            "karplus-strong low-string motif, marimba answers, bowed cello drone under the void, pink sub-air turbulence "
            "under 230 Hz, deep bell verdict at 13.9s, intentional 0.42s digital vacuum 15.66-16.07s before the 16.2s "
            "ignition stinger; EBU R128 -14.2 LUFS two-pass, -1 dBTP post-AAC guard."
        ),
        "silence_before_climax_window_s": [15.66, 16.07],
        "protected_hud_free_climax_windows_s": [[12.6, 15.5]],
        "audio_lead_notes": (
            "Percussion-to-action lock: kicks at 1.0/2.5/3.2/4.4/5.7/6.5/7.2/8.5/9.7/10.5/11.2/12.5/13.7/14.0s; "
            "shepard-rise 12.5-13.0s under the rhyme cut; jeer swells at 4.35/6.15/8.05/12.55s (gains about -19dB); whooshes at 3.87/4.87/6.53/8.17/8.93s; "
            "thwacks at 4.50/5.50/7.17/8.80/9.57s; chuckle-sting 13.58s; vacuum 15.66-16.07s; single stinger 16.2s; decay tail to -100 dBFS by 17.9s; "
            "silence to 19.87s. Zero narration by design."
        ),
    },
}

with open("projects/the-quiet-fix/director-plan.json", "w", encoding="utf-8") as f:
    json.dump(plan, f, indent=2, ensure_ascii=False)
print("written", DUR)
