import * as THREE from 'three';
import VOICE_LOCK from './voice-lock-drone-car.json' with { type: 'json' };

export const FPS = VOICE_LOCK.fps;
export const DURATION = VOICE_LOCK.duration_s;
export const TOTAL_FRAMES = VOICE_LOCK.total_frames;

// MONARCH CAM — Drone in an Accelerating Car : world builder (primitive-based, no GLB).
export function createDroneCarWorld(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0e16);
  scene.fog = new THREE.Fog(0x0b0e16, 9, 26);

  // Lights
  scene.add(new THREE.AmbientLight(0x334466, 1.1));
  const key = new THREE.SpotLight(0xfff2dd, 260, 40, 0.7, 0.4);
  key.position.set(3.4, 6.2, 4.2); scene.add(key);
  const rim = new THREE.DirectionalLight(0x2266ff, 1.6);
  rim.position.set(-4, 3, -6); scene.add(rim);

  // Cabin shell (inside-out box)
  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(9, 4.6, 16),
    new THREE.MeshStandardMaterial({ color: 0x23293a, side: THREE.BackSide, roughness: 0.9 })
  );
  cabin.position.set(0, 2.3, -1); scene.add(cabin);

  // Floor mat
  const floor = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.12, 15.4), new THREE.MeshStandardMaterial({ color: 0x141926, roughness: 1 }));
  floor.position.set(0, 0.06, -1); scene.add(floor);

  // Dashboard + seats (simple blocks)
  const dash = new THREE.Mesh(new THREE.BoxGeometry(8.4, 1.2, 1.4), new THREE.MeshStandardMaterial({ color: 0x2c3348, roughness: 0.7 }));
  dash.position.set(0, 1.15, -7.6); scene.add(dash);
  for (const sx of [-1.9, 1.9]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.2, 1.1), new THREE.MeshStandardMaterial({ color: 0x272e42, roughness: 0.85 }));
    seat.position.set(sx, 1.15, -4.6); scene.add(seat);
  }

  // Window streak planes (speed lines) — z-rushing
  const streaks = new THREE.Group();
  for (let i = 0; i < 14; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 2.2), new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.0 }));
    s.position.set((i % 2 ? 1 : -1) * 4.35, 1.2 + (i % 7) * 0.42, -8 + (i * 2.1) % 15);
    streaks.add(s);
  }
  scene.add(streaks);

  // Pressure gradient layers (blue front -> red back)
  const pressure = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const c = new THREE.Color().lerpColors(new THREE.Color(0x2266ff), new THREE.Color(0xff2200), i / 8);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 3.6), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.0, side: THREE.DoubleSide }));
    p.position.set(0, 2.1, -6 + i * 1.5);
    pressure.add(p);
  }
  scene.add(pressure);

  // Drone (quadcopter primitives)
  const drone = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.16, 0.55), new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.45, metalness: 0.6 }));
  drone.add(body);
  const glow = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.03, 0.58), new THREE.MeshBasicMaterial({ color: 0x35d6ff }));
  glow.position.y = -0.1; drone.add(glow);
  const rotors = [];
  for (const [ax, az] of [[-0.52, -0.52], [0.52, -0.52], [-0.52, 0.52], [0.52, 0.52]]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.1), new THREE.MeshStandardMaterial({ color: 0x1a1e28 }));
    arm.position.set(ax * 0.55, 0.02, az * 0.55); arm.rotation.y = Math.atan2(az, ax); drone.add(arm);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.1, 10), new THREE.MeshStandardMaterial({ color: 0x2b3040 }));
    hub.position.set(ax, 0.1, az); drone.add(hub);
    const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.012, 20), new THREE.MeshBasicMaterial({ color: 0x7fe9ff, transparent: true, opacity: 0.32 }));
    rotor.position.set(ax, 0.17, az); drone.add(rotor); rotors.push(rotor);
  }
  drone.position.set(0, 1.9, -1.2); scene.add(drone);

  // Balloon (neutrally buoyant) + string
  const balloon = new THREE.Group();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.52, 28, 22), new THREE.MeshStandardMaterial({ color: 0xff3b52, roughness: 0.32, metalness: 0.1 }));
  ball.scale.y = 1.18; balloon.add(ball);
  const knot = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.16, 10), new THREE.MeshStandardMaterial({ color: 0xd4263c }));
  knot.position.y = -0.66; knot.rotation.x = Math.PI; balloon.add(knot);
  balloon.position.set(-2.2, 2.2, -0.4); balloon.visible = false; scene.add(balloon);

  // Density lineup: feather, drone-mini, hammer (tunnel set)
  const lineup = new THREE.Group();
  const feather = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.15, 8), new THREE.MeshStandardMaterial({ color: 0xf4f7ff, roughness: 0.9 }));
  feather.position.set(-2.6, 0, 0); feather.rotation.z = 0.6; lineup.add(feather);
  const miniBalloon = new THREE.Mesh(new THREE.SphereGeometry(0.4, 22, 16), new THREE.MeshStandardMaterial({ color: 0xff3b52, roughness: 0.3 }));
  miniBalloon.position.set(-0.9, 0, 0); lineup.add(miniBalloon);
  const miniDrone = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.18, 0.6), new THREE.MeshStandardMaterial({ color: 0x111318, metalness: 0.6, roughness: 0.45 }));
  miniDrone.position.set(0.9, 0, 0); lineup.add(miniDrone);
  const hammer = new THREE.Group();
  const hHead = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.3, 0.3), new THREE.MeshStandardMaterial({ color: 0x8a8f9c, metalness: 0.85, roughness: 0.35 }));
  const hHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.15, 10), new THREE.MeshStandardMaterial({ color: 0x7a4b2a, roughness: 0.8 }));
  hHandle.rotation.z = Math.PI / 2; hHandle.position.x = -0.55; hammer.add(hHead, hHandle);
  hammer.position.set(2.7, 0, 0); lineup.add(hammer);
  lineup.visible = false; scene.add(lineup);

  // Fish bowl (payoff)
  const bowl = new THREE.Group();
  const glass = new THREE.Mesh(new THREE.SphereGeometry(0.72, 26, 20), new THREE.MeshPhysicalMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.22, roughness: 0.05, transmission: 0.85 }));
  const water = new THREE.Mesh(new THREE.SphereGeometry(0.62, 24, 18), new THREE.MeshStandardMaterial({ color: 0x1d7fd6, transparent: true, opacity: 0.55 }));
  water.position.y = -0.06;
  const fish = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), new THREE.MeshStandardMaterial({ color: 0xff8c1a, roughness: 0.5 }));
  fish.scale.set(1.6, 0.9, 0.7); fish.position.set(0.1, -0.05, 0.12);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.22, 8), new THREE.MeshStandardMaterial({ color: 0xff7a10 }));
  tail.position.set(-0.28, -0.05, 0.12); tail.rotation.z = Math.PI / 2;
  bowl.add(glass, water, fish, tail);
  bowl.position.set(1.9, 1.05, -4.4); bowl.visible = false; scene.add(bowl);

  const state = { t: 0, beat: '', droneZ: -1.2, droneY: 1.9, droneTilt: 0, balloonZ: -0.4, streak: 0, pressure: 0 };

  function update(t) {
    state.t = t;
    rotors.forEach((r, i) => { r.rotation.y = t * (i % 2 ? -46 : 46); });

    // Beat-driven animation
    let droneZ = -1.2, droneTilt = 0, balloonVis = false, balloonZ = -0.4, streakOp = 0, presOp = 0, lineVis = false, bowlVis = false;
    if (t < 13) { droneZ = -1.2; }
    else if (t < 26) { // experiment: drift back then catch up
      const k = (t - 13) / 13;
      const drift = Math.sin(Math.min(k * 1.5, 1) * Math.PI) * 1.15;
      droneZ = -1.2 + drift; droneTilt = drift * 0.22; streakOp = 0.55;
    } else if (t < 40) { // mechanism: pressure wall visible, drone recovers
      const k = (t - 26) / 14;
      droneZ = -0.35 - (1 - k) * 0.55; droneTilt = (1 - k) * -0.12; presOp = 0.16 * Math.min(k * 2, 1); streakOp = 0.3;
    } else if (t < 52) { // twist: balloon frozen, drone tiny drift
      balloonVis = true; balloonZ = -0.4;
      const k = (t - 40) / 12;
      droneZ = -0.5 + Math.sin(k * Math.PI * 1.2) * 0.35; droneTilt = Math.sin(k * Math.PI * 1.2) * 0.1;
    } else if (t < 63) { // formula: lineup
      lineVis = true;
    } else if (t < 73) { // payoff: bowl + brake surge
      bowlVis = true; balloonVis = true;
      const k = (t - 63) / 10;
      balloonZ = -0.4 + k * 5.2; // surges forward past camera
    } else { // CTA
      bowlVis = true;
    }
    drone.position.z = droneZ; drone.rotation.x = droneTilt;
    balloon.visible = balloonVis; balloon.position.z = balloonZ;
    streaks.children.forEach((s) => { s.material.opacity = streakOp; s.position.z += 0.6; if (s.position.z > 8) s.position.z = -9; });
    pressure.children.forEach((p) => { p.material.opacity = presOp; });
    lineup.visible = lineVis; bowl.visible = bowlVis;
    fish.position.x = 0.1 + Math.sin(t * 1.7) * 0.22; fish.rotation.y = Math.sin(t * 1.7) * 0.35;
  }

  return { scene, update, state, drone, balloon, pressure, lineup, bowl };
}
