/**
 * Monarch V6 Hollywood IMAX Cinema SDK — Barrel Entrypoint (`index.js`)
 * Import everything needed for a new Hollywood IMAX 3D Short or Long Documentary:
 *   import * as IMAX from '/tools/monarch-v6-imax-sdk/index.js';
 */
export * from './core/pbr_shadow_sdk.js';
export * from './core/postfx_imax_sdk.js';
export * from './core/vfx_physics_sdk.js';
export * from './core/sculpt_ik_rig_sdk.js';
export * from './core/fonts_hud_sdk.js';
export * from './core/director_optics_sdk.js';
export * from './core/nle_compositor_v10_sdk.js';
export * from './core/kinetic_typography_v10_sdk.js';
export * from './core/god_v2_postfx_sdk.js';
export * from './core/god_v2_vfx_fracture_sdk.js';
export * from './core/biomechanics_ik_garment_sdk.js';
export * from './core/cinematic_camera_env_sdk.js';
export * from './core/singularity_v14_cinema_sdk.js';
// Explicit re-export (not `export *`): `mulberry32` also lives in pbr_shadow_sdk.js and two star exports
// of the same name make the whole barrel a SyntaxError -> every page fails to boot. That is the V16 regression.
export {
  V16_ENGINE_ID, V16_CHAOS_LAW, V16_NEGX_BAND, V16_MIN_REST_CHANNEL_PCT, V16_MIN_ENTROPY_PEAK,
  V16_MAX_SILENCE_ENTROPY, V16_MIN_FRAGMENTS, V16_RESTITUTION_RANGE, V16_ANCHOR_TOLERANCE_M,
  V16_INVINCIBLE_GATE_CLASSES, CINEMA_GATE_MM, seededUnit, evalChaosField, computeNegxScreenX,
  computeNegxComposition, tabahaiImpulse, auditInvincibleGates, auditV16ChaosEngine,
} from './core/chaos_negx_v16_cinema_sdk.js';
export * from './plugins/thermal_glass_plugins.js';
export * from './plugins/thermal_ultra_v6_plugins.js';
export * from './plugins/karoo_burrow_plugins.js';
