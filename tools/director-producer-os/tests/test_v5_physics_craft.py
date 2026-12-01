"""Tests for the V5 (PHYSICS & CRAFT) layer.

    python3 -m unittest discover -s tools/director-producer-os/tests -p test_v5_physics_craft.py -v
"""

from __future__ import annotations

import pathlib
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "tools" / "director-producer-os"))

from v5 import audit_craft, audit_kinematics, audit_spatial  # noqa: E402
from v5.kinematics_v5 import depth_of_field_m  # noqa: E402
from v5.spatial_v5 import point_box_distance  # noqa: E402


def shot(**kw) -> dict:
    base = {"id": "S01", "t0": 0.0, "t1": 2.5, "move": "static", "lens_mm_equiv": 50,
            "camera_pos_xyz": [0.0, 1.5, 3.0], "look_at_xyz": [0.0, 1.4, 0.0],
            "dof_mode": "deep", "scene_id": "SC"}
    base.update(kw)
    return base


def plan(shots=None, **kw) -> dict:
    p = {"project_id": "t", "fps": 30, "duration_s": 2.5, "shots": shots or [shot()],
         "render": {"lens_character": {"shutter": "1/60 s", "aperture": "T2.0"}}}
    p.update(kw)
    return p


class OpticsTests(unittest.TestCase):
    def test_depth_of_field_shrinks_with_focal_length(self):
        wide, _, _ = depth_of_field_m(35, 3.0, 2.0)
        long, _, _ = depth_of_field_m(85, 3.0, 2.0)
        self.assertGreater(wide, long)

    def test_stopping_down_deepens(self):
        wide_open, _, _ = depth_of_field_m(50, 2.0, 2.0)
        stopped, _, _ = depth_of_field_m(50, 2.0, 8.0)
        self.assertGreater(stopped, wide_open * 2)


class KinematicsTests(unittest.TestCase):
    def test_wrong_shutter_is_caught(self):
        p = plan()
        p["render"]["lens_character"]["shutter"] = "1/500 s"
        rep = audit_kinematics(p)
        self.assertFalse(next(c for c in rep.checks if c.id == "kinematics.shutter_180").passed)

    def test_deep_shallow_mismatch_is_caught(self):
        rep = audit_kinematics(plan([shot(lens_mm_equiv=85, dof_mode="deep")]))
        self.assertFalse(next(c for c in rep.checks if c.id == "kinematics.depth_of_field").passed)

    def test_gravity_math(self):
        p = plan(physics_events=[{"shot_id": "S01", "kind": "fall",
                                  "height_m": 1.0, "duration_s": 1.6}])
        rep = audit_kinematics(p)
        self.assertFalse(next(c for c in rep.checks
                              if c.id == "kinematics.gravity_fall_time").passed)

    def test_cane_out_of_sync_is_caught(self):
        p = plan(gait={"cane_sweep_hz": 0.35, "cadence_steps_per_min": 110,
                       "walk_shots": [{"shot_id": "S01", "distance_m": 3.0, "duration_s": 2.8}]})
        rep = audit_kinematics(p)
        self.assertFalse(next(c for c in rep.checks if c.id == "kinematics.cane_sync").passed)


class SpatialTests(unittest.TestCase):
    def test_point_box_distance(self):
        self.assertAlmostEqual(point_box_distance([0, 0, 0], [1, 1, 1], [2, 2, 2]), 1.732, 3)
        self.assertEqual(point_box_distance([1.5, 1.5, 1.5], [1, 1, 1], [2, 2, 2]), 0.0)

    def test_camera_inside_prop_is_caught(self):
        p = plan([shot(camera_pos_xyz=[0.5, 0.5, 0.5])],
                 props=[{"name": "box", "aabb": {"min": [0, 0, 0], "max": [1, 1, 1]}}])
        rep = audit_spatial(p)
        self.assertFalse(next(c for c in rep.checks
                              if c.id == "spatial.camera_not_inside").passed)


class CraftTests(unittest.TestCase):
    def test_no_kernel_fails(self):
        rep = audit_craft(plan())
        self.assertFalse(next(c for c in rep.checks if c.id == "craft.kernel_declared").passed)

    def test_kernel_band_hit(self):
        p = plan([shot(t0=i * 2.5, t1=(i + 1) * 2.5, id=f"S{i}") for i in range(8)],
                 duration_s=20.0, style_kernel={"id": "amphitheater_v15"},
                 text_beats=[{"t": i} for i in range(10)])
        rep = audit_craft(p)
        self.assertTrue(next(c for c in rep.checks if c.id == "craft.kernel_declared").passed)
        self.assertTrue(next(c for c in rep.checks if c.id == "craft.asl_band").passed)


if __name__ == "__main__":
    unittest.main()
