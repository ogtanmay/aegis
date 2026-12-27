import { Euler, Quaternion, Vector3, MathUtils } from 'three'

// Pure skeletal retargeting & weapon-state logic for the Mark 86 (Marvel Rivals
// Endgame Iron Man) GLB (models/marvel_rivals_endgame_iron_man.glb).
// Kept DOM/loader-free so Node unit tests verify every math invariant directly.

export const RIVALS_ENDGAME_SCALE = 0.97

export const RIVALS_PBR_PRESET = Object.freeze({
  metalness: 0.78,
  roughness: 0.28,
  envMapIntensity: 1.35,
  baseEmissive: 2.35,
  overdriveEmissive: 4.15,
  ultEmissive: 5.4
})

// Ordered parent-to-child so parent world matrices are always fresh before
// solving child local quaternions.
// aegisRestEuler aligns the GLB's natural heroic A-pose (~24 deg arm abduction,
// ~14 deg elbow flexion, ~6 deg leg stance) with AEGIS's vertical bind axes.
// IMPORTANT: AEGIS's procedural Titan hands face forward (-Z) at local (0,0,0) and
// rotate wy = ±PI/2 to face palms inward at standing rest, whereas the Endgame GLB
// hands already have palms facing inward in bind pose. aegisWristYaw matches that
// ±PI/2 pronation baseline so hands orient accurately in standing, hover, flight,
// and repulsor firing!
export const RIVALS_BONE_MAP = Object.freeze([
  { bone: 'pelvis_05',      joint: 'hip',      side: 0, weight: 1.0,  aegisRestEuler: [0, 0, 0] },
  { bone: 'spine_01_06',    joint: 'spine',    side: 0, weight: 0.22, aegisRestEuler: [0, 0, 0] },
  { bone: 'spine_02_07',    joint: 'spine',    side: 0, weight: 0.44, aegisRestEuler: [0, 0, 0] },
  { bone: 'spine_03_08',    joint: 'spine',    side: 0, weight: 0.66, aegisRestEuler: [0, 0, 0] },
  { bone: 'spine_04_09',    joint: 'spine',    side: 0, weight: 0.84, aegisRestEuler: [0, 0, 0] },
  { bone: 'spine_05_010',   joint: 'spine',    side: 0, weight: 1.0,  aegisRestEuler: [0, 0, 0] },
  { bone: 'neck_01_0127',   joint: 'head',     side: 0, weight: 0.42, aegisRestEuler: [0, 0, 0] },
  { bone: 'head_0129',      joint: 'head',     side: 0, weight: 1.0,  aegisRestEuler: [0, 0, 0] },
  // Left arm (AEGIS limbs[0], s = -1)
  { bone: 'upperarm_l_012', joint: 'arm',      side: -1, weight: 1.0, aegisRestEuler: [0.06, 0, -0.26] },
  { bone: 'lowerarm_l_013', joint: 'elbow',    side: -1, weight: 1.0, aegisRestEuler: [0.26, 0, -0.22] },
  { bone: 'hand_l_014',     joint: 'wrist',    side: -1, weight: 1.0, aegisRestEuler: [0.26, 0, -0.22], aegisWristYaw: -Math.PI / 2 },
  // Right arm (AEGIS limbs[1], s = +1)
  { bone: 'upperarm_r_070', joint: 'arm',      side: 1,  weight: 1.0, aegisRestEuler: [0.06, 0,  0.26] },
  { bone: 'lowerarm_r_071', joint: 'elbow',    side: 1,  weight: 1.0, aegisRestEuler: [0.26, 0,  0.22] },
  { bone: 'hand_r_072',     joint: 'wrist',    side: 1,  weight: 1.0, aegisRestEuler: [0.26, 0,  0.22], aegisWristYaw:  Math.PI / 2 },
  // Left leg (AEGIS limbs[0], s = -1)
  { bone: 'thigh_l_0140',   joint: 'thigh',    side: -1, weight: 1.0, aegisRestEuler: [0, 0, -0.10] },
  { bone: 'calf_l_0141',    joint: 'knee',     side: -1, weight: 1.0, aegisRestEuler: [0, 0, -0.10] },
  { bone: 'foot_l_0155',    joint: 'boot',     side: -1, weight: 1.0, aegisRestEuler: [0, 0, -0.10] },
  // Right leg (AEGIS limbs[1], s = +1)
  { bone: 'thigh_r_0179',   joint: 'thigh',    side: 1,  weight: 1.0, aegisRestEuler: [0, 0,  0.10] },
  { bone: 'calf_r_0180',    joint: 'knee',     side: 1,  weight: 1.0, aegisRestEuler: [0, 0,  0.10] },
  { bone: 'foot_r_0194',    joint: 'boot',     side: 1,  weight: 1.0, aegisRestEuler: [0, 0,  0.10] }
])

// UE5 forearm twist bone chains that distribute wrist pronation/supination smoothly
// along the gauntlet from wrist (0.78) to mid-forearm (0.52) to elbow (0.26),
// eliminating wrist-cuff candy-wrapper pinching.
export const RIVALS_FOREARM_TWIST_MAP = Object.freeze([
  {
    side: -1,
    lowerarm: 'lowerarm_l_013',
    hand: 'hand_l_014',
    twists: [
      { bone: 'lowerarm_twist_01_l_040', weight: 0.78 },
      { bone: 'lowerarm_twist_02_l_045', weight: 0.52 },
      { bone: 'lowerarm_twist_03_l_046', weight: 0.26 }
    ]
  },
  {
    side: 1,
    lowerarm: 'lowerarm_r_071',
    hand: 'hand_r_072',
    twists: [
      { bone: 'lowerarm_twist_01_r_098', weight: 0.78 },
      { bone: 'lowerarm_twist_02_r_0103', weight: 0.52 },
      { bone: 'lowerarm_twist_03_r_0104', weight: 0.26 }
    ]
  }
])

const _ident = new Quaternion()
const _invRest = new Quaternion()
const _delta = new Quaternion()
const _targetRoot = new Quaternion()
const _invParent = new Quaternion()
const _yAxis = new Vector3(0, 1, 0)
const _wristYawQ = new Quaternion()
const _twistVec = new Vector3()
const _axisNorm = new Vector3()

/**
 * Computes the local quaternion for a GLB bone in pivot-root space such that
 * the bone tracks an AEGIS joint's world-space delta regardless of UE5's
 * twisted local bone axes.
 *
 * Math:
 *   delta       = slerp(I, aegisCurRootQ * inv(aegisRestRootQ), weight)
 *   targetRootQ = delta * glbRestRootQ
 *   localQ      = inv(parentCurRootQ) * targetRootQ
 */
export function computeRetargetLocalQuat(
  aegisCurRootQ,
  aegisRestRootQ,
  glbRestRootQ,
  parentCurRootQ,
  out = new Quaternion(),
  weight = 1
) {
  _invRest.copy(aegisRestRootQ).invert()
  _delta.copy(aegisCurRootQ).multiply(_invRest).normalize()
  const w = MathUtils.clamp(weight, 0, 1)
  if (w < 0.9999) {
    _delta.slerpQuaternions(_ident, _delta, w)
  }
  _targetRoot.copy(_delta).multiply(glbRestRootQ).normalize()
  _invParent.copy(parentCurRootQ).invert()
  return out.copy(_invParent).multiply(_targetRoot).normalize()
}

export function buildAegisRestQuat(eulerArr, wristYaw = 0) {
  const q = new Quaternion()
  if (eulerArr) {
    q.setFromEuler(new Euler(eulerArr[0], eulerArr[1], eulerArr[2], 'XYZ'))
  }
  if (wristYaw) {
    _wristYawQ.setFromAxisAngle(_yAxis, wristYaw)
    q.multiply(_wristYawQ).normalize()
  }
  return q
}

/**
 * Swing-twist decomposition helper: extracts the pure axial twist angle (radians)
 * around a unit forearm axis from a relative rotation delta quaternion.
 */
export function extractAxialTwistAngle(relQuat, axisUnit) {
  if (!relQuat || !axisUnit || axisUnit.lengthSq() < 1e-8) return 0
  _axisNorm.copy(axisUnit).normalize()
  _twistVec.set(relQuat.x, relQuat.y, relQuat.z)
  const proj = _twistVec.dot(_axisNorm)
  // Keep hemisphere positive so twist stays within [-PI, +PI]
  const w = relQuat.w < 0 ? -relQuat.w : relQuat.w
  const p = relQuat.w < 0 ? -proj : proj
  const mag = Math.hypot(p, w)
  if (mag < 1e-6) return 0
  return 2 * Math.atan2(p / mag, w / mag)
}

/**
 * Classifies one of the 10 skinned meshes inside marvel_rivals_endgame_iron_man.glb.
 * GLTFLoader assigns the GLTF node name (Object_382..394) to Mesh.name, so we
 * check node name, mesh/geometry name, and material name together.
 * NOTE: Object_393 & Object_394 ("Gauntlets") are Iron Man's actual forearms
 * and hands — they MUST stay permanently visible as part of 'armor'!
 */
export function classifyRivalsMesh(name = '', materialName = '', geometryName = '') {
  const combined = `${name} ${materialName} ${geometryName}`
  if (/Beam.?Emitter|EnergyBeamEmitter|\bObject_389\b/i.test(combined)) return 'beamEmitter'
  if (/Floating.?Gun|\bObject_391\b/i.test(combined)) return 'floatingGuns'
  return 'armor'
}

/**
 * Determines which Mark 86 Marvel Rivals hardware layers deploy and how bright
 * the Arc Reactor / eye / Chronovium emissives glow for the current combat state.
 */
export function computeRivalsWeaponVisibility({
  overdrivePose = 0,
  unibeamActive = false,
  ultWindup = 0,
  pulsePose = 0,
  missilePose = 0,
  showcase = false,
  fly = 0
} = {}) {
  const od = MathUtils.clamp(overdrivePose, 0, 1)
  const ult = MathUtils.clamp(ultWindup > 0 ? 1 : 0, 0, 1)
  const beam = !!unibeamActive
  const pulse = MathUtils.clamp(pulsePose, 0, 1)
  const missiles = MathUtils.clamp(missilePose, 0, 1)

  // In the Hangar showcase, keep the sleek Endgame silhouette clean without
  // bulky deployed Overdrive pods so players admire the sculpted Mark 86 armor.
  if (showcase) {
    return {
      beamEmitter: false,
      floatingGuns: false,
      emissiveIntensity: RIVALS_PBR_PRESET.baseEmissive
    }
  }

  const beamEmitter = beam || od > 0.14 || ult > 0.05
  const floatingGuns = od > 0.12 || missiles > 0.12 || ult > 0.05

  let emissiveIntensity = RIVALS_PBR_PRESET.baseEmissive
  if (fly > 0.2) emissiveIntensity += 0.35
  if (pulse > 0.1) emissiveIntensity += 0.55 * pulse
  if (beam) emissiveIntensity = Math.max(emissiveIntensity, 3.6)
  if (od > 0.05) {
    emissiveIntensity = MathUtils.lerp(emissiveIntensity, RIVALS_PBR_PRESET.overdriveEmissive, od)
  }
  if (ult > 0.05) {
    emissiveIntensity = Math.max(emissiveIntensity, RIVALS_PBR_PRESET.ultEmissive)
  }

  return {
    beamEmitter,
    floatingGuns,
    emissiveIntensity
  }
}

/**
 * Procedural hover/flare/recoil offsets for the GLB's twin dorsal Floating Gun
 * pods when Armor Overdrive, Micro-Missile Barrage, or Maximum Pulse is active.
 */
export function computeFloatingGunMotion({
  time = 0,
  overdrivePose = 0,
  pulsePose = 0,
  missilePose = 0,
  side = 1
} = {}) {
  const active = Math.max(
    MathUtils.clamp(overdrivePose, 0, 1),
    MathUtils.clamp(missilePose, 0, 1)
  )
  const bobY = Math.sin(time * 4.2 + side * 1.1) * 0.028 * active
  const flareX = side * (0.045 * active + 0.025 * MathUtils.clamp(missilePose, 0, 1))
  const recoilZ = -(0.04 * MathUtils.clamp(pulsePose, 0, 1) + 0.055 * MathUtils.clamp(missilePose, 0, 1)) || 0
  const pitchX = -0.14 * MathUtils.clamp(missilePose, 0, 1) + 0.05 * Math.cos(time * 3.1 + side) * active
  return { x: flareX, y: bobY, z: recoilZ, pitchX }
}

const _invParentOffsetQ = new Quaternion()

/**
 * Converts a wrapper-space offset vector ({ x: lateral, y: up, z: forward })
 * into a bone's parent local space so dorsal Floating Guns flare outward,
 * bob vertically, and recoil backward along the true suit axes even though
 * UE5 spine_04_09 has rotated local axes (X=up, Y=back, Z=right).
 */
export function transformWrapperOffsetToParentLocal(
  offset,
  parentInWrapperQ,
  out = new Vector3()
) {
  out.set(offset?.x || 0, offset?.y || 0, offset?.z || 0)
  if (!parentInWrapperQ) return out
  _invParentOffsetQ.copy(parentInWrapperQ).invert()
  return out.applyQuaternion(_invParentOffsetQ)
}

