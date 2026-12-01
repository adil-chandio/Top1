#!/usr/bin/env python3
"""Generate `director-plan.json` for V17 'THE HOUR MARKET' (Gate 0.5).

Brand-new production staging: a 3:12 AM fluorescent hypermarket where human hours are
shelved in glass jars. Same English script/voice as the approved cut, but a completely
different film language: one-point retail symmetry, CCTV wides, aisle tracking, no
baroque tribunal, no penthouse, no coliseum.
"""
from __future__ import annotations

import json
import math
import os

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "director-plan.json")

ARCHETYPE_ID = "W25_HOUR_MARKET_ONE_POINT_RETAIL_DREAD"

SCENES = [
    {
        "scene_id": "SET_HOUR_AISLE",
        "environment_summary": "26 m linoleum supermarket aisle with two steel shelving runs and lime price tags: at 3:12 AM it is stacked with 860 glass hour-jars under humming fluorescent rows; by 5:40 AM the shelves are bare, the tubes are dead and blue dawn leaks under the roller shutter. Same physical aisle, two light states.",
        "bounds_xyz_m": [6.2, 3.2, 26.0],
        "key_light_direction_xyz": [0.0, 1.0, 0.05],
        "line_of_action_xz": [-9.0, 0.0, 9.0, 0.0],
        "allowed_camera_side": 1,
        "scale_reference_object": "1.72 m boy in a slate hoodie standing beside 2.35 m steel shelving stacked with 27 cm glass hour-jars",
    },
    {
        "scene_id": "SET_SCALE_COUNTER",
        "environment_summary": "Stainless checkout counter with a brass balance scale weighing one glass hour-jar against a single one-dollar bill, register and thermal printer at either end.",
        "bounds_xyz_m": [4.0, 2.4, 3.0],
        "key_light_direction_xyz": [0.1, 1.0, 0.3],
        "line_of_action_xz": [-9.0, 0.0, 9.0, 0.0],
        "allowed_camera_side": 1,
        "scale_reference_object": "2.92 m checkout counter carrying a 0.42 m brass balance, a 27 cm jar and a 17 cm dollar bill",
    },
    {
        "scene_id": "SET_PHONE_MONOLITH",
        "environment_summary": "A 4.22 m standing phone planted mid-aisle, its 2.02 x 3.92 m screen opening as a black suction void that inhales jars off the shelves.",
        "bounds_xyz_m": [6.2, 4.6, 22.0],
        "key_light_direction_xyz": [0.0, 0.82, 0.56],
        "line_of_action_xz": [-9.0, 0.0, 9.0, 0.0],
        "allowed_camera_side": 1,
        "scale_reference_object": "4.22 m phone monolith towering over a 1.72 m boy, jar shelves running behind at 2.35 m",
    },
    {
        "scene_id": "SET_RECEIPT_HALL",
        "environment_summary": "A corridor built from 22 curling thermal receipt ribbons, floor ankle-deep in printed paper, a toppled printer tower at the vanishing point.",
        "bounds_xyz_m": [3.0, 2.8, 19.0],
        "key_light_direction_xyz": [0.0, 1.0, -0.1],
        "line_of_action_xz": [-9.0, 0.0, 9.0, 0.0],
        "allowed_camera_side": 1,
        "scale_reference_object": "1.72 m boy walking a 2.4 m wide paper corridor beneath 2.70 m ribbon ceiling",
    },
    {
        "scene_id": "SET_CEILING_CLOCK",
        "environment_summary": "The aisle ceiling where an inverted 3.4 m ivory clock hangs on nickel chains, brass hands sweeping downward over the boy's head.",
        "bounds_xyz_m": [6.2, 4.2, 16.0],
        "key_light_direction_xyz": [0.0, -1.0, 0.2],
        "line_of_action_xz": [-9.0, 0.0, 9.0, 0.0],
        "allowed_camera_side": 1,
        "scale_reference_object": "3.4 m clock dial hanging 1.9 m above a 1.72 m boy, hands 1.28 m long",
    },
]

BEATS = [
    {
        "beat_id": "B1_THE_ONE_DOLLAR_OFFER",
        "t0": 0.0,
        "t1": 9.0,
        "anchor_line": "A billionaire once asked a young boy: Will you sell me one hour of your life for $1?",
        "dominant_emotion": "Cold retail dread: the aisle reads as a shop where lives are stock, and the offer sounds like ordinary shopping.",
        "intensity_0_to_100": 68,
        "viewer_knows": "A man in an ivory coat is buying an hour of a boy's life inside a supermarket of hours.",
        "viewer_must_not_know_yet": "That the boy already gives four hours away every night for free.",
        "visual_route": "HUMAN_OR_CREATURE_WITNESS",
    },
    {
        "beat_id": "B2_THE_BOY_LAUGHS",
        "t0": 9.0,
        "t1": 15.0,
        "anchor_line": "The boy laughed and said, Absolutely not. My time is worth far more than that.",
        "dominant_emotion": "Defiant pride — he presses the jar to his chest like it is worth more than the fluorescent-lit store around him.",
        "intensity_0_to_100": 80,
        "viewer_knows": "The boy prices his hour above one dollar and laughs in the billionaire's face.",
        "viewer_must_not_know_yet": "The question that turns the price tag back on him.",
        "visual_route": "SCALE_ANALOGY",
    },
    {
        "beat_id": "B3_FOUR_HOURS_FOR_FREE",
        "t0": 15.0,
        "t1": 22.0,
        "anchor_line": "Then why do you scroll Instagram for four hours every day, for free?",
        "dominant_emotion": "Sick vertigo as the phone monolith inhales jars off the shelves and the price tag reads four hours, zero dollars.",
        "intensity_0_to_100": 90,
        "viewer_knows": "The boy is not refusing to sell his hours; he is handing them away at zero price every night.",
        "viewer_must_not_know_yet": "Whether any hour can be bought back.",
        "visual_route": "TIME_PRESSURE_ESCALATION",
    },
    {
        "beat_id": "B4_THE_SILENCE_AND_THE_JAR",
        "t0": 22.0,
        "t1": 28.737,
        "anchor_line": "The boy fell silent.",
        "dominant_emotion": "Total exposure — no laugh, no argument, only a shatter of glass on linoleum and a clock sweeping over his head.",
        "intensity_0_to_100": 97,
        "viewer_knows": "The jar was the only proof of his worth and it is already in pieces on the floor.",
        "viewer_must_not_know_yet": "That one jar is left at dawn.",
        "visual_route": "OBJECT_TRANSFORMATION",
    },
    {
        "beat_id": "B5_THE_ONE_THING",
        "t0": 28.737,
        "t1": 36.0,
        "anchor_line": "We are not wasting time. We are giving away the one thing we can never buy back.",
        "dominant_emotion": "Quiet dawn guilt — empty shelves, blue light, and one hour still glowing on the floor waiting to be picked up.",
        "intensity_0_to_100": 76,
        "viewer_knows": "Time is the only inventory that never restocks.",
        "viewer_must_not_know_yet": "Nothing withheld — the loop returns to the offer.",
        "visual_route": "SCALE_ANALOGY",
    },
]

SHOTS = [
    dict(id="S01", beat="B1_THE_ONE_DOLLAR_OFFER", scene="SET_HOUR_AISLE", t0=0.000, t1=1.232,
         purpose="Open on a dead-centre one-point aisle where the man in the ivory coat stands at the vanishing point between two walls of priced hour-jars on 'A billionaire once asked a young boy'.",
         subject="billionaire_ivory_coat", subj_w=1.30, size="MWS", angle="high_angle", lens=32,
         pos=[0.0, 1.66, 4.10], look=[0.0, 1.30, -8.60], move="push_in", mot="APPROACH", ease="easeOutCubic",
         start_desc="Symmetrical wide of the fluorescent aisle, both shelving runs converging on the distant ivory-coated figure, price tags glinting lime along the rails.",
         end_desc="Forty centimetres into the aisle, the shelving tips just past frame edges so the man and a single glowing jar across from him dominate the centre.",
         layers=dict(fg="Blurred lime price-tag rail slicing the bottom third of frame",
                     mg="Ivory-coated billionaire standing dead-centre between the shelving runs",
                     bg="Vanishing point of the aisle, fluorescent tubes receding into grey haze"),
         dof="medium", eye0=[0.50, 0.54], eye1=[0.50, 0.50], still=False,
         rejected="Rejected a penthouse desk reveal; the supermarket aisle states 'hours are stock' in one frame."),
    dict(id="S02", beat="B1_THE_ONE_DOLLAR_OFFER", scene="SET_HOUR_AISLE", t0=1.232, t1=3.537,
         purpose="Hold a two-shot across the shelving so the offer reads as a transaction: his gloved hand holds one jar out, a dollar bill trembling between two fingers.",
         subject="boy_and_jar_handoff", subj_w=0.95, size="MS", angle="eye_level", lens=50,
         pos=[0.86, 1.52, 2.05], look=[0.06, 1.34, -0.30], move="static", mot="HOLD_STILLNESS", ease=None,
         start_desc="Eye-level two-shot, boy's shoulder dark in the near-left corner, ivory coat and proffered jar sharp at centre.",
         end_desc="Identical framing; only the fluorescent flicker and the jar's amber liquid move.",
         layers=dict(fg="Boy's slate hoodie shoulder in near-left darkness",
                     mg="Ivory-coated hand extending a sealed glass hour-jar beside a dollar bill",
                     bg="Stacked jar shelves out of focus, lime tags glowing"),
         dof="shallow", eye0=[0.46, 0.52], eye1=[0.50, 0.50], still=False,
         rejected="Rejected an over-the-shoulder reverse; keeping both parties in one frame makes the price visible."),
    dict(id="S03", beat="B1_THE_ONE_DOLLAR_OFFER", scene="SET_HOUR_AISLE", t0=3.537, t1=4.863,
         purpose="Drop to a low angle on the boy's laugh so the shelving towers over him and makes his confidence look small but real.",
         subject="boy_hour_market", subj_w=1.05, size="MCU", angle="low_angle", lens=42,
         pos=[0.52, 0.98, 1.72], look=[0.44, 1.46, 0.10], move="push_in", mot="EXPRESSIVE", ease="easeOutCubic",
         start_desc="Low angle under the boy's chin as the first laugh breaks, shelving and jars rising behind him.",
         end_desc="Tighter on the laughing mouth and eyes, fluorescent tube flare cutting the top of frame.",
         layers=dict(fg="Fluorescent tube flare smeared across the top-left corner",
                     mg="Boy's laughing face at low angle, hoodie collar catching cold light",
                     bg="Jar shelves and hanging price tags climbing out of frame"),
         dof="medium", eye0=[0.50, 0.56], eye1=[0.52, 0.48], still=False,
         rejected="Rejected an eye-level laugh; the low angle lets the store loom and keeps the joke uncomfortable."),
    dict(id="S04", beat="B1_THE_ONE_DOLLAR_OFFER", scene="SET_HOUR_AISLE", t0=4.863, t1=5.937,
         purpose="Snap the frame in on the head-shake of 'Absolutely not' and hold it so the refusal is a decision, not a line.",
         subject="boy_hour_market", subj_w=0.46, size="CU", angle="eye_level", lens=72,
         pos=[0.62, 1.47, 1.42], look=[0.56, 1.50, 0.16], move="static", mot="HOLD_STILLNESS", ease=None,
         start_desc="Close on the boy's face mid-refusal, one fluorescent tube reflected in each pupil.",
         end_desc="Unchanged frame; only the head-shake settles to stillness.",
         layers=dict(fg="Out-of-focus lime price tag in the near-left edge",
                     mg="Boy's face in tight close-up, jaw set, head shaking once",
                     bg="Bare steel shelving and jar rows collapsed into soft grey"),
         dof="macro", eye0=[0.52, 0.48], eye1=[0.50, 0.50], still=True,
         rejected="Rejected a cutaway to the billionaire during the refusal; the refusal must be witnessed on the boy's face."),
    dict(id="S05", beat="B1_THE_ONE_DOLLAR_OFFER", scene="SET_HOUR_AISLE", t0=5.937, t1=7.768,
         purpose="Pull back off the jar he presses to his chest so the audience sees the tiny clock ticking inside his own hour.",
         subject="hour_jar_witness", subj_w=0.34, size="MACRO", angle="eye_level", lens=95,
         pos=[0.74, 1.34, 1.16], look=[0.58, 1.28, 0.36], move="pull_out", mot="FOLLOW", ease="linear",
         start_desc="Macro on the jar's glass shoulders, amber liquid and a hair-thin clock face suspended inside.",
         end_desc="Pulled back enough to include the boy's two hands cradling the jar against his hoodie.",
         layers=dict(fg="Glass rim and condensation beads catching fluorescent specular",
                     mg="Amber hour-liquid with the miniature ticking clock suspended inside",
                     bg="Boy's hoodie weave and the blur of shelving behind him"),
         dof="macro", eye0=[0.50, 0.50], eye1=[0.48, 0.52], still=False,
         rejected="Rejected a CGI sand timer; a sealed supermarket jar with a living clock inside is more disturbing."),
    dict(id="S06", beat="B1_THE_ONE_DOLLAR_OFFER", scene="SET_SCALE_COUNTER", t0=7.768, t1=9.947,
         purpose="Rise from the balance pans to the billionaire's face as he smiles, so the smile lands above the jar that outweighs a dollar.",
         subject="billionaire_ivory_coat", subj_w=0.98, size="MS", angle="low_angle", lens=45,
         pos=[0.30, 1.10, 2.32], look=[0.02, 1.62, -0.18], move="static", mot="HOLD_STILLNESS", ease=None,
         start_desc="Low angle up the brass balance column, jar on one pan, dollar bill on the other, coat filling frame behind.",
         end_desc="Same frame, his smile arriving while the beam stays tipped toward the jar.",
         layers=dict(fg="Brass balance beam and hanging chains softly back-lit",
                     mg="Ivory-coated billionaire smiling above the tipped scale",
                     bg="Checkout register screen and dark aisle depth"),
         dof="shallow", eye0=[0.48, 0.54], eye1=[0.50, 0.46], still=False,
         rejected="Rejected a close-up smile; holding the scale in frame keeps the transaction literal."),
    dict(id="S07", beat="B2_THE_BOY_LAUGHS", scene="SET_PHONE_MONOLITH", t0=9.947, t1=13.074,
         purpose="Wide CCTV composition showing jars lifting off the shelves in a slow stream into the monolith screen on 'for four hours every day'.",
         subject="phone_monolith_void", subj_w=4.30, size="WS", angle="high_angle", lens=24,
         pos=[0.0, 2.55, 8.60], look=[0.0, 2.10, -4.20], move="push_in", mot="REVEAL", ease="easeInCubic",
         start_desc="High wide down the aisle: monolith screen black and flat, shelves intact on both sides.",
         end_desc="Pushed in as a hundred glass jars drift up off the shelves and accelerate toward the black screen.",
         layers=dict(fg="Ceiling fluorescent tubes crossing the upper frame in perspective",
                     mg="4.22 m phone monolith with jars streaming into its black screen",
                     bg="Emptying shelving runs and receding aisle vanishing point"),
         dof="deep", eye0=[0.50, 0.56], eye1=[0.50, 0.44], still=False,
         rejected="Rejected a phone-in-hand close-up; the monolith turns the phone into architecture the boy has to live inside."),
    dict(id="S08", beat="B2_THE_BOY_LAUGHS", scene="SET_HOUR_AISLE", t0=13.074, t1=15.537,
         purpose="Cut to a tight read of the printed price tag where four hours are marked at zero dollars, so 'free' becomes a visible price, not an idea.",
         subject="price_tag_four_hours", subj_w=0.42, size="CU", angle="eye_level", lens=60,
         pos=[1.32, 1.18, 1.30], look=[1.62, 1.10, 0.55], move="static", mot="HOLD_STILLNESS", ease=None,
         start_desc="Tight on the lime tag clipped to the shelf lip, black print reading four hours, zero dollars.",
         end_desc="Same frame; a jar behind it is yanked sideways out of focus toward the screen.",
         layers=dict(fg="Shelf lip steel edge sharp across the bottom frame",
                     mg="Lime price tag with black four-hours-zero-dollars print",
                     bg="Jar row blurring as jars lift and vanish frame-right"),
         dof="macro", eye0=[0.50, 0.52], eye1=[0.54, 0.48], still=True,
         rejected="Rejected a floating typographic card; printing it on a shelf tag keeps the accusation diegetic."),
    dict(id="S09", beat="B3_FOUR_HOURS_FOR_FREE", scene="SET_HOUR_AISLE", t0=15.537, t1=17.590,
         purpose="Drop to the linoleum as the boy's jar slips and bursts on 'for free', glass and amber liquid scattering into the fluorescent reflection.",
         subject="shattering_hour_jar", subj_w=1.10, size="MS", angle="low_angle", lens=40,
         pos=[0.34, 0.32, 1.62], look=[0.12, 0.34, 0.06], move="static", mot="HOLD_STILLNESS", ease=None,
         start_desc="Floor-level frame, jar already leaving his fingers, a hard shadow under it.",
         end_desc="Same frame filled with glass shards and a spreading amber pool across grey lino.",
         layers=dict(fg="Linoleum reflection and gone-cold fluorescent streaks",
                     mg="Bursting hour-jar, glass shards and amber liquid mid-spray",
                     bg="Boy's shoes and the shelf base at the edge of depth of field"),
         dof="medium", eye0=[0.50, 0.56], eye1=[0.50, 0.52], still=False,
         rejected="Rejected slow-motion sparkle shatter; the break must feel like a dropped bottle in a real store."),
    dict(id="S10", beat="B3_FOUR_HOURS_FOR_FREE", scene="SET_CEILING_CLOCK", t0=17.590, t1=19.326,
         purpose="Tilt the aisle upward onto the inverted ceiling clock so its hands sweep directly over his head like a blade.",
         subject="ceiling_clock_hands", subj_w=3.40, size="WS", angle="low_angle", lens=22,
         pos=[0.0, 0.88, 2.90], look=[0.0, 3.05, -0.70], move="static", mot="HOLD_STILLNESS", ease=None,
         start_desc="Wide low angle, inverted ivory dial dominating the ceiling, brass minute hand frozen at quarter.",
         end_desc="Same frame; the minute hand sweeps a full quarter-turn over the boy's head.",
         layers=dict(fg="Boy's shoulder and hood tip in near-bottom frame",
                     mg="Inverted 3.4 m ivory clock with sweeping brass hands and gear stack",
                     bg="Fluorescent tube rows and dark ceiling tile receding"),
         dof="deep", eye0=[0.50, 0.30], eye1=[0.52, 0.26], still=False,
         rejected="Rejected an insert of a wristwatch; making the whole ceiling a clock removes the actor's escape.",
         ),
    dict(id="S11", beat="B3_FOUR_HOURS_FOR_FREE", scene="SET_RECEIPT_HALL", t0=19.326, t1=22.958,
         purpose="Follow the boy into the receipt corridor where his night is printed as line items, so 'the boy fell silent' happens while he reads his own bill.",
         subject="receipt_corridor_walk", subj_w=1.40, size="MS", angle="eye_level", lens=38,
         pos=[0.0, 1.42, 4.60], look=[0.0, 1.24, -6.20], move="tracking_follow", mot="FOLLOW", ease="linear",
         start_desc="Behind the boy at the corridor mouth, receipt ribbons curling on both sides, print sharp underfoot.",
         end_desc="Tracked forward with him, ribbons blurring past, printer tower growing at the vanishing point.",
         layers=dict(fg="Curling receipt ribbon crossing the near-left frame edge",
                     mg="Boy walking the paper corridor, printed lines visible on the floor",
                     bg="Printer tower and corridor vanishing point in cold haze"),
         dof="medium", eye0=[0.50, 0.54], eye1=[0.50, 0.50], still=False,
         rejected="Rejected a narrator voice-over card; the receipt itself must become his silence."),
    dict(id="S12", beat="B4_THE_SILENCE_AND_THE_JAR", scene="SET_HOUR_AISLE", t0=22.958, t1=25.705,
         purpose="Pull back to a canted CCTV wide as shelves collapse and jars pour toward the monolith, so the silence is spatial, not verbal.",
         subject="collapsing_hour_aisle", subj_w=5.20, size="EWS", angle="high_angle", lens=20,
         pos=[2.55, 2.70, 7.40], look=[-0.35, 1.35, -5.20], move="pull_out", mot="WITHDRAW", ease="easeOutCubic",
         start_desc="Canted high wide from the shelf top, aisle bending, monolith screen pulling a vortex of glass.",
         end_desc="Pulled back to reveal both shelving runs buckled and the floor littered with drifting jars.",
         layers=dict(fg="Blurred shelf upright slicing the near-right frame",
                     mg="Aisle mid-collapse, jars in a slow vortex toward the screen",
                     bg="Monolith halo and the aisle's far darkness"),
         dof="deep", eye0=[0.46, 0.52], eye1=[0.50, 0.48], still=False,
         rejected="Rejected a straight-on symmetrical collapse; the canted CCTV angle makes it feel like a security tape.",
         axis_cross=True),
    dict(id="S13", beat="B4_THE_SILENCE_AND_THE_JAR", scene="SET_HOUR_AISLE", t0=25.705, t1=28.737,
         purpose="Hold a medium close-up of the boy standing in the dead fluorescent aisle with nothing left to say and no jar in his hands.",
         subject="boy_hour_market", subj_w=0.58, size="MCU", angle="eye_level", lens=52,
         pos=[0.0, 1.50, 1.95], look=[0.0, 1.50, 0.10], move="static", mot="HOLD_STILLNESS", ease=None,
         start_desc="Medium close-up, half the fluorescent row dark behind him, hands empty at his sides.",
         end_desc="Unchanged frame; one tube flickers out behind his head.",
         layers=dict(fg="Dark shelf upright framing the left edge",
                     mg="Boy's face and empty hands in dead fluorescent light",
                     bg="Empty shelving and one dead tube flickering"),
         dof="shallow", eye0=[0.48, 0.48], eye1=[0.50, 0.50], still=True,
         rejected="Rejected a tear close-up; emptiness in the hands says more than a face effect."),
    dict(id="S14", beat="B5_THE_ONE_THING", scene="SET_HOUR_AISLE", t0=28.737, t1=36.000,
         purpose="Push into the one remaining hour-jar on the dawn floor and then crane back to the aisle's one-point geometry so the last frame matches the first.",
         subject="last_hour_jar", subj_w=1.55, size="MWS", angle="high_angle", lens=32,
         pos=[0.0, 1.60, 3.60], look=[0.0, 0.46, -1.40], move="crane_arc", mot="EXPRESSIVE", ease="easeInOutSine",
         start_desc="High medium wide, the single jar glowing amber on grey lino, blue dawn under the shutter behind.",
         end_desc="Craned back and up until the aisle returns to the exact S01 one-point composition for a seamless loop.",
         layers=dict(fg="Blue dawn light pooling on the linoleum foreground",
                     mg="Single glowing hour-jar on the floor between empty shelves",
                     bg="Roller shutter glow and the aisle's empty vanishing point"),
         dof="medium", eye0=[0.50, 0.60], eye1=[0.50, 0.50], still=False,
         rejected="Rejected a logo end-card; closing on the aisle composition lets the Short loop with no seam."),
]


def _fit_camera(pos, look, lens, subj_w, shot_size):
    """Push the camera back along its own view axis until the subject cannot clip in 9:16."""
    import math as _m
    if shot_size not in ("EWS", "WS", "MWS", "MS"):
        return pos
    need_vis = subj_w * 1.26
    d = _m.dist(pos, look)
    need_d = need_vis * lens / 20.25
    if d >= need_d:
        return pos
    k = need_d / max(d, 1e-6)
    return [round(look[0] + (pos[0] - look[0]) * k, 2),
            round(look[1] + (pos[1] - look[1]) * k, 2),
            round(look[2] + (pos[2] - look[2]) * k, 2)]


def build_plan() -> dict:
    shots = []
    for s in SHOTS:
        s["pos"] = _fit_camera(s["pos"], s["look"], s["lens"], s["subj_w"], s["size"])
        shot = {
            "id": s["id"],
            "beat_id": s["beat"],
            "scene_id": s["scene"],
            "t0": s["t0"],
            "t1": s["t1"],
            "dramatic_purpose": s["purpose"],
            "subject_id": s["subject"],
            "subject_width_m": s["subj_w"],
            "shot_size": s["size"],
            "camera_angle": s["angle"],
            "lens_mm_equiv": s["lens"],
            "camera_pos_xyz": s["pos"],
            "look_at_xyz": s["look"],
            "move": s["move"],
            "motivation": s["mot"],
            "ease": s["ease"],
            "start_frame_desc": s["start_desc"],
            "end_frame_desc": s["end_desc"],
            "layers_fg_mg_bg": s["layers"],
            "dof_mode": s["dof"],
            "eye_trace_start_xy": s["eye0"],
            "eye_trace_end_xy": s["eye1"],
            "held_stillness_beat": s["still"],
            "rejected_alternative": s["rejected"],
        }
        if s.get("axis_cross"):
            shot["deliberate_axis_cross"] = True
        shots.append(shot)

    plan = {
        "schema_version": "1.0.0",
        "project_id": "hour-market-v17",
        "channel": "monarch-edits",
        "format": "9:16_short",
        "fps": 30,
        "duration_s": 36.0,
        "producer_brief": {
            "one_sentence_premise": "At 3:12 AM a boy refuses one dollar for an hour of his life inside a supermarket that sells human hours in glass jars — then discovers he already gives four of them away every night for nothing.",
            "target_audience_persona": "Global English-speaking Shorts viewers aged 16-34 who feel the 3 AM scroll loop in their body and have never priced it.",
            "core_viewer_feeling_at_end": "Cold recognition in the stomach: my hours have a price, and I have been shelving them at zero.",
            "central_curiosity_paradox": "If one hour is worth more than a dollar to your face, why is it worth nothing at 3 AM in your hand?",
            "opening_hook_grammar": "RETAIL_SHELF_PARADOX_OFFER",
            "hook_lands_within_s": 1.10,
            "seamless_loop": True,
            "epistemic_ledger": {
                "observed_evidence": ["Average global mobile screen time sits near four hours a day, so the billionaire's number is ordinary, not exaggerated."],
                "scientific_inferences": ["Attention economics prices an hour of a user's life for advertisers at fractions of a dollar, so 'free' is a transfer, not a gift."],
                "illustrative_abstractions": ["Hour-jars on supermarket shelves are the film's metaphor for how time is stored, priced and given away."],
            },
        },
        "anti_clone_declaration": {
            "selected_archetype_id": ARCHETYPE_ID,
            "staging_topology": "single_plane_one_point_retail_corridor",
            "primary_prop_anchor": "glass_hour_jars_shelved_in_a_3am_hypermarket_at_one_dollar_versus_a_4_2m_phone_monolith_sucking_them_into_black_glass",
            "palette_family": "fluorescent_ice_white_sickly_lime_and_single_amber_jar_glow",
            "dominant_sequence_pattern": "aisle_offer_to_laugh_to_price_tag_zero_to_jar_shatter_to_inverted_ceiling_clock_to_receipt_corridor_to_empty_dawn_loop",
            "hud_philosophy": "H0_PURE_CINEMA",
            "why_not_previous_template": "Replaces 100% of the V15/V16 Caravaggio tribunal-amphitheater and penthouse-desk grammar: no marble tiers, no audience of eyes, no masks, no chiaroscuro gold, no seated desk negotiation. V17 is a cold fluorescent hypermarket with one-point retail symmetry, CCTV wides, shelf-level macros and a ceiling clock, built from six newly generated GLB sets and a new world engine.",
            "replaces_project_id": "billionaire-question-v16",
        },
        "dramaturgy": {
            "narrative_mode": "SURPRISE_PIVOT",
            "beats": BEATS,
            "see_hide_pairs": [
                {"hidden_element": "The four-hours-zero-dollars price tag hidden behind the boy's shoulder", "hide_shot_id": "S02", "reveal_shot_id": "S08",
                 "payoff": "The tag the audience glimpsed becomes the accusation printed in black on lime."},
                {"hidden_element": "The amber hour-liquid inside the jar carrying a living clock", "hide_shot_id": "S03", "reveal_shot_id": "S05",
                 "payoff": "The commodity turns out to be his own ticking time, seen only in macro."},
            ],
            "motifs": [
                {"motif_name": "the_one_jar_that_survives", "planted_shot_id": "S01", "callback_shot_id": "S14",
                 "meaning": "One priced hour remains on the floor at dawn: the only inventory that never restocks."},
            ],
        },
        "production_design": {
            "color_script": {
                "base_hex": ["#0E1315", "#8E968C", "#EAF2EA"],
                "reserved_accent_hex": "#C8FF1E",
                "reserved_accent_purpose": "Only the printed price tags and the zero-dollar receipt print use acid lime, so any lime in frame means a price has just been named.",
                "motif_hex": "#FF9E2C",
            },
            "lighting_motivation": {
                "primary_key_source": "Overhead fluorescent tube rows at 4100K washing the aisle flat and unkind, with a cold blue dawn at 8000K leaking in from the shutter in the final beat.",
                "kelvin_key": 4100,
                "kelvin_fill": 8000,
                "contrast_ratio": "5:1",
                "atmospheric_medium": "Thin refrigerated haze under the tubes, dust drifting in the tube wash, no romantic shafts.",
            },
            "bruce_block_visual_arc": {
                "climax_beat_id": "B4_THE_SILENCE_AND_THE_JAR",
                "climax_visual_contrast_0_to_100": 96,
                "resolution_visual_affinity_0_to_100": 74,
                "contrast_components_at_climax": [
                    "tone_flat_fluorescent_white_vs_total_shelf_darkness",
                    "texture_glass_shatter_on_clean_linoleum",
                    "scale_boy_1_72m_under_a_3_4m_clock",
                    "motion_jars_sucked_toward_a_black_screen",
                ],
            },
        },
        "scene_geography": SCENES,
        "shots": shots,
        "sound_dramaturgy": {
            "silence_drop_timestamp_s": 22.0,
            "silence_drop_duration_ms": 240,
            "silence_drop_target_dbfs": -180,
            "silence_dramatic_reason": "A total 240 ms vacuum right before 'The boy fell silent' so the fluorescent hum, the shatter and the clock sweep land in dead air, with the second 240 ms vacuum at 33.8 s held for the loop return.",
            "protected_hud_free_climax_windows_s": [[22.0, 36.0]],
            "foley_anchors": [
                {"t_s": 0.45, "sound": "Fluorescent ballast hum + refrigerated air + distant register beep", "motivates_visual": "The one-point aisle establishing frame in S01"},
                {"t_s": 3.60, "sound": "Glass jar set down on steel shelf + bill paper flex", "motivates_visual": "The jar-and-dollar handoff in S02"},
                {"t_s": 13.10, "sound": "Suction drone rising + jars knocking off shelf lips", "motivates_visual": "Jars lifting toward the monolith screen in S07"},
                {"t_s": 15.55, "sound": "Single glass burst on linoleum + liquid spread", "motivates_visual": "The hour-jar shattering in S09"},
                {"t_s": 19.35, "sound": "Thermal printer chatter + paper ribbons sliding", "motivates_visual": "The receipt corridor walk in S11"},
            ],
            "musical_arc_summary": "Untouched 1.000x English spoken voiceover over a sub-bass retail hum that narrows to a single sustained tone through the silence, then opens into cold dawn air for the loop.",
        },
    }
    return plan


def main():
    plan = build_plan()
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(plan, fh, indent=2)
    # quick optical sanity print
    for s in plan["shots"]:
        d = math.dist(s["camera_pos_xyz"], s["look_at_xyz"])
        vis_w = 2.0 * d * (20.25 * 0.5) / s["lens_mm_equiv"]
        print(f"{s['id']} {s['shot_size']:5s} d={d:5.2f}m lens={s['lens_mm_equiv']:3.0f} visW={vis_w:5.2f}m subjW={s['subject_width_m']:4.2f}m")
    print("wrote", OUT)


if __name__ == "__main__":
    main()
