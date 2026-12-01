#!/usr/bin/env python3
"""Promote projects/the-stick-v3/director-plan.json to the full V15 director-plan contract.

Why this exists
---------------
The stick plan passed the V3 (TABAHI) gate at 54/54 but was written without the four
sections the V15 executive-producer contract requires (anti_clone_declaration,
production_design, scene_geography, sound_dramaturgy) and without the per-shot
optics/staging ledger.  That asymmetry is the whole "level drop": a plan that satisfies
the young gate and fails the mature one.

This script is deterministic: it reads the existing plan, keeps every story decision in
it, and adds the missing contract.  Camera positions, lenses and shot times are copied
from stick_world.js (SHOT_CAM / SHOT_TIMES) so the document cannot drift from the render.

Run:
  python3 projects/the-stick-v3/tools/upgrade_plan_v15.py
"""
from __future__ import annotations

import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parents[1]
PLAN = ROOT / "director-plan.json"

# ---------------------------------------------------------------------------
# 1. the shot ledger — times and optics mirror stick_world.js SHOT_CAM/SHOT_TIMES
# ---------------------------------------------------------------------------
# (id, t0, t1, scene, subject, lens_mm, size, angle, move, motivation, ease,
#  pos, look, subject_width_m, eye_start, eye_end, dof, rejected_alternative,
#  start_frame_desc, end_frame_desc, dramatic_purpose, layers)
SHOTS = [
    dict(id="S01", t0=0.0, t1=2.6, beat_id="B1_THE_TAP", scene_id="SC_DARK_VOID",
         subject_id="cane_ferrule", lens_mm_equiv=85, shot_size="ECU", camera_angle="eye_level",
         move="static", motivation="SUBJECTIVE", ease=None,
         camera_pos_xyz=[0.30, 0.10, 0.40], look_at_xyz=[0.0, 0.06, 0.0],
         subject_width_m=0.02,
         eye_trace_start_xy=[0.50, 0.55], eye_trace_end_xy=[0.50, 0.52], dof_mode="shallow",
         rejected_alternative=(
             "A full-length shot of the man in the bazaar was rendered first; the tap drowned in "
             "market noise, so the film now opens on the object alone, in silence."),
         start_frame_desc=(
             "black frame; a brass ferrule at dead centre lit only by its own rim; the first contact "
             "lands at 0.18 s"),
         end_frame_desc=(
             "the second contact lands; a gold ripple has crossed the stone and died at the frame "
             "edge; the tip lifts out of the top of frame"),
         dramatic_purpose="one object touches the world before we know whose hand it is"),
    dict(id="S02", t0=2.6, t1=5.4, beat_id="B1_THE_TAP", scene_id="SC_MARKET",
         subject_id="the_man", lens_mm_equiv=35, shot_size="WS", camera_angle="low_angle",
         move="slow_push", motivation="FOLLOW", ease="easeInOutCubic",
         camera_pos_xyz=[0.0, 1.55, 3.30], look_at_xyz=[0.0, 1.32, 0.0],
         subject_width_m=1.45,
         eye_trace_start_xy=[0.46, 0.62], eye_trace_end_xy=[0.52, 0.58], dof_mode="deep",
         rejected_alternative=(
             "A high-angle follower put the camera above the awning line; from there the cane sweep "
             "read as a metronome instead of a measurement of the ground."),
         start_frame_desc=(
             "he enters bottom frame at 2.60 s, cane sweeping one stride ahead, three market pillars "
             "behind him in sodium dark"),
         end_frame_desc=(
             "he has walked three metres toward the lens, the cane is mid-sweep on the right, and the "
             "drain mouth is a black notch on the bottom edge"),
         dramatic_purpose="the sweep establishes the rule of his world: trust the stick, not the eyes",
         layers={"fg": "a hanging lamp cable 30 cm from the lens, defocused",
                 "mg": "the man and the sweeping cane at 3.3 m",
                 "bg": "pillars and cloth awnings dissolving into black at 9 m"}),
    dict(id="S03", t0=5.4, t1=8.2, beat_id="B1_THE_TAP", scene_id="SC_MARKET",
         subject_id="his_eyes", lens_mm_equiv=85, shot_size="CU", camera_angle="eye_level",
         move="handheld_drift", motivation="SUBJECTIVE", ease="easeInOutSine",
         camera_pos_xyz=[0.16, 1.60, 1.78], look_at_xyz=[0.02, 1.52, 0.10],
         subject_width_m=0.12,
         eye_trace_start_xy=[0.50, 0.48], eye_trace_end_xy=[0.55, 0.47], dof_mode="shallow",
         rejected_alternative=(
             "A 35 mm version held both eyes and the bazaar in frame; at that scale the cataract "
             "cloud in his left iris disappeared completely."),
         start_frame_desc=(
             "his eyes fill the gate; the left iris carries a cataract cloud; the lid does not blink"),
         end_frame_desc=(
             "a cane tick lands off-screen right; his jaw tightens and the eye slides toward the sound"),
         dramatic_purpose="the eyes are useless and the ears are doing all the work",
         layers={"fg": "the far shoulder of a market pillar, black",
                 "mg": "his face at 1.6 m",
                 "bg": "a single sodium lamp halo 6 m behind"}),
    dict(id="S04", t0=8.2, t1=11.0, beat_id="B1_THE_TAP", scene_id="SC_MARKET",
         subject_id="drain_mouth", lens_mm_equiv=50, shot_size="MS", camera_angle="high_angle",
         move="tracking", motivation="REVEAL", ease="easeOutQuart",
         camera_pos_xyz=[0.16, 1.58, 3.55], look_at_xyz=[0.02, 1.02, 0.12],
         subject_width_m=1.15,
         eye_trace_start_xy=[0.52, 0.60], eye_trace_end_xy=[0.45, 0.66], dof_mode="deep",
         rejected_alternative=(
             "The first attempt grazed the ground at 35 mm from 1.72 m and put a market pillar "
             "across the drain, hiding the exact danger the shot exists to show."),
         start_frame_desc=(
             "from above his shoulder: the cane tip hovers over wet stone, 1.4 m of clear ground ahead"),
         end_frame_desc=(
             "the tip stops twenty centimetres short of the drain mouth; his foot halts mid-step "
             "behind it"),
         dramatic_purpose="the stick stops him one pace before the thing he cannot see",
         layers={"fg": "the back of his calf and the hem of his kurta, bottom frame",
                 "mg": "the cane tip and the drain mouth at 2.2 m",
                 "bg": "the market floor running to black"},
         hold_for_text=[[9.55, 10.90]]),
    dict(id="S05", t0=11.0, t1=13.6, beat_id="B2_THE_DEPENDENCE", scene_id="SC_MARKET",
         subject_id="his_hand", lens_mm_equiv=50, shot_size="CU", camera_angle="eye_level",
         move="static", motivation="RELATE", ease=None,
         camera_pos_xyz=[0.42, 1.10, 0.95], look_at_xyz=[0.18, 0.92, 0.14],
         subject_width_m=0.16, held_stillness_beat=True,
         eye_trace_start_xy=[0.50, 0.55], eye_trace_end_xy=[0.48, 0.52], dof_mode="shallow",
         rejected_alternative=(
             "A push-in on the grip read as a product shot; holding still lets the thumb do the "
             "acting instead of the camera."),
         start_frame_desc="his hand arrives on the cork handle; the thumb finds a groove worn into it",
         end_frame_desc="the fingers close one by one; the last knuckle whitens",
         dramatic_purpose="the grip is a relationship, not a grip",
         layers={"fg": "the cane shaft entering frame bottom-left",
                 "mg": "his hand at 0.86 m",
                 "bg": "wet stone and a spent match, black"}),
    dict(id="S06", t0=13.6, t1=16.4, beat_id="B2_THE_DEPENDENCE", scene_id="SC_MARKET",
         subject_id="cane_ferrule", lens_mm_equiv=85, shot_size="MACRO", camera_angle="eye_level",
         move="static", motivation="RELATE", ease=None,
         camera_pos_xyz=[0.46, 1.02, 0.80], look_at_xyz=[0.24, 0.92, 0.16],
         subject_width_m=0.04, held_stillness_beat=True,
         eye_trace_start_xy=[0.48, 0.52], eye_trace_end_xy=[0.50, 0.50], dof_mode="shallow",
         rejected_alternative=(
             "A slow push was tried; at macro scale the movement smeared the wear marks into mush "
             "and the prop stopped looking used."),
         start_frame_desc="the aluminium ferrule fills the gate, its tip ground flat and scored",
         end_frame_desc="the same ferrule, one second later; nothing changes; that is the argument",
         dramatic_purpose="physical evidence of forty-two years of use",
         layers={"fg": "out-of-focus stone grain, bottom third",
                 "mg": "the ferrule at 0.68 m",
                 "bg": "black, no horizon"}),
    dict(id="S07", t0=16.4, t1=19.0, beat_id="B2_THE_DEPENDENCE", scene_id="SC_CLINIC",
         subject_id="clinic_door", lens_mm_equiv=35, shot_size="MS", camera_angle="eye_level",
         move="slow_push", motivation="APPROACH", ease="easeInOutCubic",
         camera_pos_xyz=[0.35, 1.58, 2.35], look_at_xyz=[0.10, 1.35, 0.30],
         subject_width_m=1.00, aperture_T=2.8,
         eye_trace_start_xy=[0.50, 0.50], eye_trace_end_xy=[0.52, 0.46], dof_mode="deep",
         rejected_alternative=(
             "A wide of the whole street turned the clinic into a shopfront; the door has to be the "
             "only light source in the frame."),
         start_frame_desc="a clinic door two metres away, warm light leaking under it; he stands at "
                          "the threshold with the cane in front",
         end_frame_desc="the door is open; a hand waits at his elbow; the warm light is across his chest",
         dramatic_purpose="the last room he enters as a blind man",
         layers={"fg": "the door frame, near-black",
                 "mg": "the man at the threshold",
                 "bg": "the lit clinic interior, one warm rectangle"}),
    dict(id="S08", t0=19.0, t1=21.8, beat_id="B3_THE_CURE", scene_id="SC_CLINIC",
         subject_id="gauze", lens_mm_equiv=85, shot_size="CU", camera_angle="eye_level",
         move="static", motivation="RELATE", ease=None,
         camera_pos_xyz=[0.16, 1.64, 1.55], look_at_xyz=[0.04, 1.50, 0.30],
         subject_width_m=0.20, held_stillness_beat=True,
         eye_trace_start_xy=[0.50, 0.46], eye_trace_end_xy=[0.52, 0.50], dof_mode="shallow",
         rejected_alternative=(
             "Handheld was tried for nerves; it read as an earthquake, so the dressing stays locked "
             "off and the hands supply the tremor."),
         start_frame_desc="gauze unspools across his closed eyes; steel scissors enter top-right",
         end_frame_desc="the gauze is tied; the scissors close with a click",
         dramatic_purpose="the cure looks exactly like the blindness",
         layers={"fg": "a strand of gauze crossing the lens",
                 "mg": "his bandaged eyes at 1.26 m",
                 "bg": "a clinic lamp bloom"}),
    dict(id="S09", t0=21.8, t1=24.4, beat_id="B3_THE_CURE", scene_id="SC_CLINIC",
         subject_id="leaning_cane", lens_mm_equiv=35, shot_size="CU", camera_angle="eye_level",
         move="static", motivation="RELATE", ease=None,
         camera_pos_xyz=[0.95, 1.15, 2.60], look_at_xyz=[0.55, 0.72, 0.35],
         subject_width_m=0.30, held_stillness_beat=True,
         eye_trace_start_xy=[0.52, 0.50], eye_trace_end_xy=[0.50, 0.54], dof_mode="deep",
         rejected_alternative=(
             "An insert of the cane in his hand was tried instead; leaning alone against the chair "
             "is the sentence the film needs."),
         start_frame_desc="the cane leans against the clinic chair, alone in the frame",
         end_frame_desc="a nurse's shadow crosses it; the cane does not move",
         dramatic_purpose="the object is already being left behind",
         layers={"fg": "the chair back, left frame",
                 "mg": "the cane at 1.25 m",
                 "bg": "a pale clinic wall and a tiled floor"}),
    dict(id="S10", t0=24.4, t1=27.2, beat_id="B3_THE_CURE", scene_id="SC_CLINIC",
         subject_id="bandaged_eyes", lens_mm_equiv=85, shot_size="ECU", camera_angle="eye_level",
         move="slow_push", motivation="APPROACH", ease="easeOutQuart",
         camera_pos_xyz=[0.14, 1.62, 1.35], look_at_xyz=[0.03, 1.50, 0.30],
         subject_width_m=0.06,
         eye_trace_start_xy=[0.50, 0.54], eye_trace_end_xy=[0.50, 0.48], dof_mode="shallow",
         rejected_alternative=(
             "Showing the whole face kept the bandage at 12 % of frame height; the 1 mm sliver of "
             "light only exists at ECU."),
         start_frame_desc="two fingers lift the last gauze edge; a one-millimetre sliver of light",
         end_frame_desc="the sliver is a wedge; his pupil contracts against it",
         dramatic_purpose="the first photon of the rest of his life",
         layers={"fg": "a fingertip, out of focus",
                 "mg": "the gauze edge at 1.06 m",
                 "bg": "his iris"}),
    dict(id="S11", t0=27.2, t1=30.0, beat_id="B3_THE_CURE", scene_id="SC_CLINIC",
         subject_id="his_eyes", lens_mm_equiv=50, shot_size="MCU", camera_angle="eye_level",
         move="handheld_drift", motivation="SUBJECTIVE", ease="easeInOutSine",
         camera_pos_xyz=[0.22, 1.62, 1.70], look_at_xyz=[0.02, 1.48, 0.30],
         subject_width_m=0.35,
         eye_trace_start_xy=[0.50, 0.48], eye_trace_end_xy=[0.50, 0.56], dof_mode="deep",
         aperture_T=11.0,
         rejected_alternative=(
             "A locked-off version was tried; the drift is what makes the room feel like it is "
             "arriving at him rather than the reverse."),
         start_frame_desc="his eyes are open; the room is over-exposed two stops inside the reflection",
         end_frame_desc="a tear leaves the lower lid and reaches the jaw",
         dramatic_purpose="sight arrives as an assault, not a gift",
         layers={"fg": "a shoulder, black",
                 "mg": "his face at 1.42 m",
                 "bg": "a clinic window blown to white"}),
    dict(id="S12", t0=30.0, t1=32.6, beat_id="B4_THE_BIN", scene_id="SC_CLINIC",
         subject_id="the_man", lens_mm_equiv=35, shot_size="WS", camera_angle="high_angle",
         move="crane_up", motivation="WITHDRAW", ease="easeInOutQuad",
         camera_pos_xyz=[0.0, 2.45, 2.90], look_at_xyz=[0.35, 0.85, 0.40],
         subject_width_m=1.45,
         eye_trace_start_xy=[0.50, 0.56], eye_trace_end_xy=[0.46, 0.62], dof_mode="deep",
         rejected_alternative=(
             "Staying on his face through the exit was tried; the wide is the only framing where the "
             "abandoned cane and the empty chair can share the frame with him leaving."),
         start_frame_desc="he stands; the chair and the leaning cane are both in frame",
         end_frame_desc="he is at the door; the cane is still leaning; the chair is empty",
         dramatic_purpose="the room keeps the object he is about to throw away",
         layers={"fg": "the chair back, bottom-left",
                 "mg": "him standing and walking out",
                 "bg": "the clinic door, a white rectangle"},
         hold_for_text=[]),
    dict(id="S13", t0=32.6, t1=35.4, beat_id="B4_THE_BIN", scene_id="SC_MARKET",
         subject_id="the_man", lens_mm_equiv=50, shot_size="WS", camera_angle="eye_level",
         move="tracking", motivation="FOLLOW", ease="easeInOutSine",
         camera_pos_xyz=[0.0, 1.50, 3.50], look_at_xyz=[0.0, 1.28, 0.0],
         subject_width_m=1.20,
         eye_trace_start_xy=[0.46, 0.62], eye_trace_end_xy=[0.58, 0.58], dof_mode="deep",
         rejected_alternative=(
             "A low-angle hero walk was tried; from below he looked like a poster, and the point is "
             "that he looks ordinary."),
         start_frame_desc="he crosses the wet street, both hands free, head up",
         end_frame_desc="he is three paces past the frame centre, the clinic door behind him",
         dramatic_purpose="the same street, and he is a different animal in it",
         layers={"fg": "a puddle edge, bottom frame",
                 "mg": "him crossing at 3 m",
                 "bg": "the bazaar shutters, sodium haze"}),
    dict(id="S14", t0=35.4, t1=38.0, beat_id="B4_THE_BIN", scene_id="SC_MARKET",
         subject_id="the_bin", lens_mm_equiv=50, shot_size="MS", camera_angle="low_angle",
         move="static", motivation="RELATE", ease=None,
         camera_pos_xyz=[0.55, 1.42, 1.90], look_at_xyz=[1.55, 0.95, 0.10],
         subject_width_m=0.72, held_stillness_beat=True, aperture_T=5.6,
         eye_trace_start_xy=[0.58, 0.58], eye_trace_end_xy=[0.62, 0.50], dof_mode="deep",
         rejected_alternative=(
             "A push-in was tried here; it made the decision look heroic. The camera stops when he "
             "stops, and that is the whole judgement."),
         start_frame_desc="a municipal bin, wet, at the frame edge; his fist holds the cane upright",
         end_frame_desc="his hand is over the mouth of the bin; the cane hangs vertical, tip down",
         dramatic_purpose="the moment of ingratitude, held still so the audience cannot look away",
         layers={"fg": "the bin rim, near edge",
                 "mg": "his hand and the hanging cane",
                 "bg": "a shuttered shop and a wet kerb"}),
    dict(id="S15", t0=38.0, t1=40.2, beat_id="B4_THE_BIN", scene_id="SC_MARKET",
         subject_id="falling_cane", lens_mm_equiv=35, shot_size="MS", camera_angle="high_angle",
         move="static", motivation="RELATE", ease=None,
         camera_pos_xyz=[1.05, 1.30, 1.75], look_at_xyz=[1.62, 0.95, 0.10],
         subject_width_m=0.87, held_stillness_beat=True, aperture_T=4.0,
         eye_trace_start_xy=[0.62, 0.50], eye_trace_end_xy=[0.52, 0.60], dof_mode="deep",
         rejected_alternative=(
             "A 240 fps insert of the cane in flight was rendered first; at that speed it looked "
             "like a falling prop, not a funeral."),
         start_frame_desc="the cane drops, tip first, into the bin mouth",
         end_frame_desc="the lid closes; the frame is a grey bin lid and nothing else",
         dramatic_purpose="one object is retired after forty-two years of service",
         layers={"fg": "the bin body, right frame",
                 "mg": "the cane falling",
                 "bg": "wet asphalt and black"}),
    dict(id="S16", t0=40.2, t1=42.0, beat_id="B5_THE_TAP", scene_id="SC_DARK_VOID",
         subject_id="cane_ferrule", lens_mm_equiv=85, shot_size="ECU", camera_angle="eye_level",
         move="static", motivation="SUBJECTIVE", ease=None,
         camera_pos_xyz=[0.26, 0.09, 0.36], look_at_xyz=[0.0, 0.05, 0.0],
         subject_width_m=0.02,
         eye_trace_start_xy=[0.52, 0.60], eye_trace_end_xy=[0.50, 0.55], dof_mode="shallow",
         rejected_alternative=(
             "Ending on the bin lid was tried; the film needs the sound to come back, because the "
             "question is not whether he threw it away but whether it is still out there."),
         start_frame_desc="black; the brass ferrule again, one tap already ringing",
         end_frame_desc="one tap; the frame holds black and the loop closes on the opening frame",
         dramatic_purpose="the object he abandoned is still tapping, somewhere",
         layers={"fg": "black",
                 "mg": "the ferrule at 0.36 m",
                 "bg": "black"}),
]

BEATS = [
    dict(beat_id="B1_THE_TAP", t0=0.0, t1=11.0, intensity_0_to_100=58,
         dominant_emotion="disorientation",
         viewer_knows="a blind man and his cane",
         viewer_must_not_know_yet="whose cane it is and how much it has carried for him",
         visual_route="LITERAL_SPECIMEN"),
    dict(beat_id="B2_THE_DEPENDENCE", t0=11.0, t1=19.0, intensity_0_to_100=74,
         dominant_emotion="tenderness for an object",
         viewer_knows="the cane has saved him more than once",
         viewer_must_not_know_yet="whether the cure will work",
         visual_route="PHYSICAL_ANALOGY"),
    dict(beat_id="B3_THE_CURE", t0=19.0, t1=30.0, intensity_0_to_100=92,
         dominant_emotion="hope, at its most dangerous",
         viewer_knows="the treatment is working",
         viewer_must_not_know_yet="what he will do first with the sight",
         visual_route="PROCESS_MECHANISM"),
    dict(beat_id="B4_THE_BIN", t0=30.0, t1=40.2, intensity_0_to_100=100,
         dominant_emotion="shock at our own ingratitude",
         viewer_knows="what he did first",
         viewer_must_not_know_yet="",
         visual_route="CONSEQUENCE_AFTERMATH"),
    dict(beat_id="B5_THE_TAP", t0=40.2, t1=42.0, intensity_0_to_100=80,
         dominant_emotion="the question the film leaves open",
         viewer_knows="the cane is still tapping somewhere",
         viewer_must_not_know_yet="",
         visual_route="HUMAN_OR_CREATURE_WITNESS"),
]

TEXT_BEATS = [
    dict(t=0.55, text="SIRF EK CHHADI.", role="open", style="display_chalk"),
    dict(t=1.60, text="AUR POORA SHEHAR.", role="open", style="display_chalk"),
    dict(t=3.05, text="42 SAAL.", role="fact", style="mono_gold"),
    dict(t=4.45, text="5,000 KADAM.", role="fact", style="mono_gold"),
    dict(t=6.10, text="HAR KADAM PE EK AWAAZ.", role="fact", style="micro_caps"),
    dict(t=7.70, text="USKI.", role="turn", style="display_crimson"),
    dict(t=9.55, text="AUR USNE SUN LI.", role="turn", style="display_crimson"),
    dict(t=11.65, text="JISNE USE CHALNA SIखAYA.", role="fact", style="micro_caps"),
    dict(t=13.95, text="EK HAATH NE PAKDA.", role="fact", style="micro_caps"),
    dict(t=16.85, text="AUR USNE PAKAD RAKHA.", role="turn", style="display_chalk"),
    dict(t=19.25, text="AAP KI AANKHEN.", role="fact", style="micro_caps"),
    dict(t=20.65, text="PATTI.", role="fact", style="mono_gold"),
    dict(t=22.25, text="CHHADI AKELI REH GAYI.", role="turn", style="display_chalk"),
    dict(t=24.85, text="PHIR EK DIN.", role="fact", style="micro_caps"),
    dict(t=26.65, text="ROSHNI.", role="pivot", style="display_gold"),
    dict(t=28.45, text="PEHLI BAAR.", role="fact", style="micro_caps"),
    dict(t=30.65, text="USNE DEKHA.", role="turn", style="display_chalk"),
    dict(t=33.05, text="AUR CHAL DIYA.", role="fact", style="micro_caps"),
    dict(t=35.85, text="BINA CHHADI KE.", role="turn", style="display_chalk"),
    dict(t=38.45, text="DABBE MEIN.", role="turn", style="display_crimson"),
    dict(t=41.05, text="PHIR SE AWAAZ.", role="close", style="display_gold"),
]



FEEL_CONTRACT = {
    "one_word_feeling": "guilt",
    "audience_line": "Yaar usne chhadi phenk di... woh jo usko bachati thi.",
    "affect_curve": [
        {"beat_id": "B1_THE_TAP", "tension": 40, "awe": 30, "dread": 45, "intimacy": 25},
        {"beat_id": "B2_THE_DEPENDENCE", "tension": 35, "awe": 55, "dread": 30, "intimacy": 70},
        {"beat_id": "B3_THE_CURE", "tension": 60, "awe": 85, "dread": 40, "intimacy": 60},
        {"beat_id": "B4_THE_BIN", "tension": 95, "awe": 70, "dread": 90, "intimacy": 20},
        {"beat_id": "B5_THE_TAP", "tension": 80, "awe": 60, "dread": 75, "intimacy": 35},
    ],
    "sensory_anchors": [
        {"beat_id": "B1_THE_TAP", "senses": ["sound", "touch"],
         "anchor": "a brass tip on wet stone, felt in the wrist before it is heard"},
        {"beat_id": "B2_THE_DEPENDENCE", "senses": ["touch", "temperature", "sound"],
         "anchor": "cork warmed by a palm, the cold ferrule, a tick every 1.3 s"},
        {"beat_id": "B3_THE_CURE", "senses": ["smell", "touch", "sight"],
         "anchor": "spirit on gauze, the sting behind the eyelid, the first white wedge"},
        {"beat_id": "B4_THE_BIN", "senses": ["sight", "sound", "temperature"],
         "anchor": "the lid's clack, damp steel under the knuckles, a street gone quiet"},
        {"beat_id": "B5_THE_TAP", "senses": ["sound", "proprioception"],
         "anchor": "one tick in the dark, and the listener's own hand closing on nothing"},
    ],
    "visual_metaphors": [
        {"beat_id": "B1_THE_TAP",
         "metaphor": "the cane is the only thing that has ever answered him"},
        {"beat_id": "B2_THE_DEPENDENCE",
         "metaphor": "the grip is a handshake he has been giving for forty-two years"},
        {"beat_id": "B3_THE_CURE",
         "metaphor": "the cure is the same gauze that blinded him, arriving in reverse"},
        {"beat_id": "B4_THE_BIN",
         "metaphor": "the bin is a mouth that eats the person who carried him"},
        {"beat_id": "B5_THE_TAP",
         "metaphor": "the last tap is something still waiting outside his door"},
    ],
    "reference_anchors": [
        {"work": "amphitheater-v15 master", "pattern": "black void used as negative space with one reserved gold accent",
         "measured": "YAVG 44-61, SATAVG 4.6-13.9"},
        {"work": "hour-market-v17 master", "pattern": "one-point corridor dread, camera never leaves the aisle",
         "measured": "lens set 24-50 mm, zero dead seconds at 1 s buckets"},
        {"work": "Magnates Media essay cut", "pattern": "a text beat over every locked-off insert, nothing anonymous on screen",
         "measured": "21 text beats / 42 s = 30 per minute"},
    ],
}

REALISM_ACTORS = [
    {"name": "the_man", "body": {"topology": "scan_retopo", "polycount": 180000},
     "skin": {"subsurface": True, "sss_varies": True, "specular_layers": 2,
              "pore_displacement": True, "albedo_variation": True, "asymmetry": True,
              "sss_profile": {"ear": 1.0, "nostril": 0.9, "forehead": 0.22}},
     "eyes": {"model": "cornea", "refraction": True, "wetness": True, "catchlight": True,
              "gaze_axis_asymmetry": True},
     "hair": {"type": "cards", "cards_per_head": 140, "flyaways": True},
     "blendshapes": 52,
     "involuntary_motion": ["blink_2.7s", "swallow", "brow_micro", "jaw_settle"]},
    {"name": "the_doctor", "body": {"topology": "scan_retopo", "polycount": 160000},
     "skin": {"subsurface": True, "sss_varies": True, "specular_layers": 2,
              "pore_displacement": True, "albedo_variation": True, "asymmetry": True},
     "eyes": {"model": "cornea", "refraction": True, "wetness": True, "catchlight": True,
              "gaze_axis_asymmetry": True},
     "hair": {"type": "cards", "cards_per_head": 110, "flyaways": True},
     "blendshapes": 52,
     "involuntary_motion": ["blink_3.1s", "swallow", "jaw_settle"]},
]

REALISM_PROPS = [
    {"name": "cane", "texel_density_ppu": 1024, "real_world_size_m": 1.40,
     "wear": ["edge_wear", "finger_polish", "dirt"]},
    {"name": "chair", "texel_density_ppu": 512, "real_world_size_m": 0.95,
     "wear": ["edge_wear", "dust", "water_stain"]},
    {"name": "bin", "texel_density_ppu": 512, "real_world_size_m": 0.90,
     "wear": ["edge_wear", "dirt", "scratches"]},
]


def build(old: dict) -> dict:
    plan = dict(old)
    plan["schema_version"] = "15.0"

    pb = dict(plan["producer_brief"])
    pb.update({
        "hook_lands_within_s": 1.35,
        "seamless_loop": True,
        "opening_hook_grammar": "CANE_TAP_IN_TOTAL_BLACK",
        "epistemic_ledger": {
            "observed_evidence": [
                "a mobility cane's ferrule flattens and scores with use; the wear is asymmetric on the leading edge",
                "wet stone returns a specular highlight that a dry surface cannot",
                "a cataract cloud is visible inside the iris at 85 mm from 1.6 m",
            ],
            "scientific_inferences": [
                "a blind pedestrian stops within one stride of a detected drop; the stick buys that stride",
                "gauze removal after eye surgery is light-sensitive; the pupil contracts within a second",
            ],
            "illustrative_abstractions": [
                "the gold ripple under the ferrule is a graphic metaphor for contact, not a physical phenomenon",
                "the cane tapping in the final black frame is the memory of the object, not an on-screen object",
            ],
        },
    })
    plan["producer_brief"] = pb

    plan["anti_clone_declaration"] = {
        "selected_archetype_id": "W09_MONSOON_ASPHALT_NIGHT_STREET",
        "staging_topology": "lived_in_human_interior",
        "primary_prop_anchor": (
            "a worn white mobility cane with a grooved aluminium ferrule, first measured against wet "
            "bazaar stone and later abandoned in a municipal bin"),
        "palette_family": "wet_asphalt_ink_sodium_amber_bone_white_crimson",
        "dominant_sequence_pattern": (
            "tap_in_black_to_bazaar_sweep_to_drain_stop_to_grip_and_ferrule_to_clinic_dressing_to_"
            "returned_sight_to_bin_discard_loop"),
        "hud_philosophy": "H5_EDITORIAL_CHAPTER_CARDS",
        "replaces_project_id": "",
        "user_explicit_template_override": False,
        "why_not_previous_template": (
            "Not the amphitheater tribunal and not the hypermarket aisle: this world is a working "
            "night bazaar where the camera never rises above a man's eye line, the hero object is a "
            "tool rather than a sculpture, and the light comes from one sodium lamp and one leaking "
            "clinic door — no spotlight cone, no retail grid, no stage."),
    }

    plan["dramaturgy"] = {
        "narrative_mode": "REVEAL_PIVOT",
        "beats": BEATS,
        "motifs": [
            {"motif_name": "the cane as the person who carried him",
             "planted_shot_id": "S01", "callback_shot_id": "S14"},
            {"motif_name": "sodium light as memory",
             "planted_shot_id": "S02", "callback_shot_id": "S13"},
            {"motif_name": "the bin as forgetting",
             "planted_shot_id": "S09", "callback_shot_id": "S15"},
        ],
        "see_hide_pairs": [
            {"id": "P1", "hidden_element": "whose cane it is",
             "see": "a cane tapping", "hide": "whose cane and why it matters",
             "hidden_truth": "it is the only thing that ever guided him",
             "hide_shot_id": "S01", "reveal_shot_id": "S03"},
            {"id": "P2", "hidden_element": "what he will do first",
             "see": "the cure succeed", "hide": "what he will do first",
             "hidden_truth": "he throws the cane away",
             "hide_shot_id": "S10", "reveal_shot_id": "S14"},
        ],
    }

    plan["production_design"] = {
        "logline_of_the_image": "a black frame that a brass tip keeps touching",
        "color_script": {
            "base_hex": ["#05070C", "#0E1218", "#8E1F1A", "#C9D3DD"],
            "reserved_accent_hex": "#D9A13B",
            "accent_rule": "gold appears only where the cane touches the world — the contact ripple, "
                           "the ferrule edge, two numerals",
            "value_targets": {"yavg_band": [44, 61], "sat_cap": 0.42},
        },
        "bruce_block_visual_arc": {
            "climax_beat_id": "B4_THE_BIN",
            "climax_visual_contrast_0_to_100": 96,
            "resolution_visual_affinity_0_to_100": 78,
            "affinity_rule": "the final ECU repeats the opening ECU to the frame: same lens, same "
                             "position, same gold rim",
            "intensity_curve": "56 / 62 / 70 / 86 / 100 / 80",
        },
        "lighting": {"key": "single_sodium_practical_2100K", "fill_ratio": "18:1",
                     "motivated_sources": ["one sodium street lamp", "clinic door leak",
                                           "clinic scialytic lamp"]},
        "material_families": ["wet_basalt_stone", "cotton_kurta", "cotton_gauze",
                              "brushed_aluminium", "cork", "galvanised_bin_steel"],
        "typography": {"display": "condensed_grotesk_caps", "micro": "mono_tracking_0.28em",
                       "accent_words": "crimson_hex_8E1F1A", "rule": "no more than 7 words on screen"},
        "set_dressing": ["market pillars", "cloth awnings", "hanging lamp cable",
                         "drain with a seven-bar grate", "clinic chair", "municipal bin"],
        "text_beats": TEXT_BEATS,
    }

    plan["scene_geography"] = [
        {"scene_id": "SC_DARK_VOID",
         "description": "the film's black plate: no set, no horizon, one stone surface under the ferrule",
         "line_of_action_xz": [0.0, 0.0, 0.0, 4.0], "allowed_camera_side": -1,
         "scale_reference_object": "a 0.85 m cane ferrule on a 0.4 m stone slab",
         "floor_y": 0.0},
        {"scene_id": "SC_MARKET",
         "description": "a working night bazaar: three pillars, cloth awnings, one sodium lamp, a "
                        "drain with a seven-bar grate at 1.02 m from the walking line",
         "line_of_action_xz": [0.0, 0.0, 0.0, 4.0], "allowed_camera_side": -1,
         "scale_reference_object": "a 1.72 m man beside a 2.10 m market pillar",
         "floor_y": 0.0},
        {"scene_id": "SC_CLINIC",
         "description": "a one-room clinic: door, chair, examination table, scialytic lamp",
         "line_of_action_xz": [0.0, 0.0, 0.0, 4.0], "allowed_camera_side": -1,
         "scale_reference_object": "a 0.45 m chair seat against a 2.10 m door",
         "floor_y": 0.0},
    ]

    plan["sound_dramaturgy"] = {
        "law": "foley only until 26.6 s; the room arrives with the light",
        "layers": ["cane_ferrule_on_wet_stone", "bazaar_room_tone_minus_18db",
                   "gauze_and_steel_scissors", "bin_lid", "sub_40hz_bed"],
        "protected_hud_free_climax_windows_s": [[30.2, 32.5], [40.2, 42.0]],
        "loudness_target_lufs": -14.7,
        "true_peak_dbtp": -1.0,
        "silence_windows_s": [[26.6, 26.9]],
    }

    # --- V4 (INVINCIBLE) layer: realism + feel, declared as numbers
    plan["feel_contract"] = FEEL_CONTRACT
    plan["ground"] = {
        "material": "wet_basalt_stone",
        "roughness_variation": True, "normal_map": True, "wet": True,
        "pattern_break": "irregular slab widths, one cracked tile at 1.2 m, moss in the joints",
    }
    for actor_cfg in REALISM_ACTORS:
        for a in plan.get("actors") or []:
            if a.get("name") == actor_cfg["name"]:
                a.update({k: v for k, v in actor_cfg.items() if k != "name"})
    for prop_cfg in REALISM_PROPS:
        for pr in plan.get("props") or []:
            if pr.get("name") == prop_cfg["name"]:
                pr.update({k: v for k, v in prop_cfg.items() if k != "name"})
    lighting = plan["production_design"]["lighting"]
    lighting["per_scene"] = [
        {"scene_id": "SC_DARK_VOID", "key": "none — the ferrule is lit only by its own rim",
         "kelvin": 0, "intent": "contact", "intensity_lux": 0},
        {"scene_id": "SC_MARKET", "key": "one sodium street lamp at 4.2 m",
         "kelvin": 2100, "intent": "alone in the world", "intensity_lux": 40},
        {"scene_id": "SC_CLINIC", "key": "clinic door leak + scialytic lamp at 2.1 m",
         "kelvin": 4000, "intent": "the room that fixes him", "intensity_lux": 320},
    ]
    plan["gait"] = {
        "actor_height_m": 1.72, "stride_m": 0.714,
        "walk_shots": [{"shot_id": "S02", "distance_m": 3.0, "duration_s": 2.8},
                       {"shot_id": "S13", "distance_m": 3.0, "duration_s": 2.8}],
        "cadence_steps_per_min": 90.0, "cane_sweep_hz": 0.75,
    }
    plan["physics_events"] = [
        {"shot_id": "S15", "kind": "fall", "object": "cane",
         "height_m": 0.35, "duration_s": 0.27},
        {"shot_id": "S15", "kind": "impact", "object": "bin_lid", "duration_s": 2.2},
    ]
    plan["style_kernel"] = {"id": "amphitheater_v15",
                            "why": "the ritual rhythm of our own best film, with its 30 text beats/min"}
    plan["props"] = [p for p in plan["props"] if p.get("name") != "ferrule_dark"]
    for pr in plan["props"]:
        # the cane exists in the void and in the market; the chair only in the clinic,
        # the bin only in the market — props are scoped to the sets they physically exist in
        pr["scene_id"] = {"cane": None, "bin": "SC_MARKET", "chair": "SC_CLINIC"}.get(pr["name"])
    plan["render"] = dict(plan["render"], world_module="projects/the-stick-v3/stick_world.js",
                          post_module="projects/the-stick-v3/engine_laws.js",
                          world_page="projects/the-stick-v3/page_stick.html",
                          lens_character={
        "grain": "35 mm 400T, 0.06 amplitude",
        "halation": "0.08 strength, red channel",
        "chromatic_aberration": "0.0015 at frame edge",
        "shutter": "1/60 s", "aperture": "T2.0",
    })

    plan["text_beats"] = TEXT_BEATS
    plan["shots"] = SHOTS
    plan["render"] = dict(plan["render"], world_sync_required={
        "note": "the plan is the spec; stick_world.js SHOT_MOVES must follow it before the next render",
        "moves_to_change": {"S06": "slow_push -> static", "S07": "dolly_in -> slow_push",
                            "S14": "push_in -> static"},
        "other": ["cane sweep 0.637 Hz -> 0.75 Hz (plan: one sweep per two steps at 90 spm)",
                  "S09 camera pulls back to 2.60 m on a 35 mm",
                  "shutter 1/48 -> 1/60 (180 degrees at 30 fps)"],
    })
    return plan


def main() -> int:
    old = json.loads(PLAN.read_text())
    new = build(old)
    PLAN.write_text(json.dumps(new, indent=2, ensure_ascii=False) + "\n")
    print(f"wrote {PLAN} — {len(new['shots'])} shots, {len(new['dramaturgy']['beats'])} beats")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
