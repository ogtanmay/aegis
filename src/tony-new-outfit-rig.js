import { smoothstep } from './glb-cache.js'

// Pure rig, skin-weight, and procedural locomotion logic for Tony Stark's
// "all new outfit" GLB (models/tony_stark_anthony_edward_stark.glb).
// Normalized space: +Y up, +Z forward, feet at y = 0, height = 1.81 m.

export const TONY_NEW_OUTFIT_ID = 'all_new_outfit'
export const TONY_NEW_OUTFIT_NAME = 'all new outfit'
export const TONY_NEW_TARGET_HEIGHT = 1.81

export const TONY_NEW_BONE_SPECS = Object.freeze([
  { id: 'hip',    parent: null,     pos: [0, 0.90, 0.02] },
  { id: 'spine',  parent: 'hip',    pos: [0, 0.16, 0.00] },
  { id: 'head',   parent: 'spine',  pos: [0, 0.44, 0.00] },
  { id: 'armL',   parent: 'spine',  pos: [0.22, 0.36, 0.00] },
  { id: 'elbowL', parent: 'armL',   pos: [0.16, -0.24, 0.00] },
  { id: 'armR',   parent: 'spine',  pos: [-0.22, 0.36, 0.00] },
  { id: 'elbowR', parent: 'armR',   pos: [-0.16, -0.24, 0.00] },
  { id: 'thighL', parent: 'hip',    pos: [0.10, -0.04, 0.00] },
  { id: 'kneeL',  parent: 'thighL', pos: [0.00, -0.40, 0.00] },
  { id: 'ankleL', parent: 'kneeL',  pos: [0.00, -0.34, 0.00] },
  { id: 'thighR', parent: 'hip',    pos: [-0.10, -0.04, 0.00] },
  { id: 'kneeR',  parent: 'thighR', pos: [0.00, -0.40, 0.00] },
  { id: 'ankleR', parent: 'kneeR',  pos: [0.00, -0.34, 0.00] }
])

export const TONY_NEW_BONE_INDEX = Object.freeze(
  Object.fromEntries(TONY_NEW_BONE_SPECS.map((b, i) => [b.id, i]))
)

/**
 * Classifies the 4 meshes in tony_stark_anthony_edward_stark.glb by name.
 */
export function classifyTonyNewMesh(name = '') {
  const s = name.toLowerCase()
  if (s.includes('trouser') || s.includes('object_6')) return 'trousers'
  if (s.includes('suit') || s.includes('object_5')) return 'suit'
  if (s.includes('shirt') || s.includes('object_2')) return 'shirt'
  return 'head'
}

/**
 * Computes smooth humanoid skin weights for a vertex of Tony Stark's
 * "all new outfit" in normalized Y-up space (feet at y = 0, height 1.81 m).
 * Respects mesh part semantics so trousers never grab arms and head never tears.
 */
export function computeTonyNewVertexWeights(x, y, meshKind = 'suit') {
  const I = TONY_NEW_BONE_INDEX
  const ax = Math.abs(x)
  const isLeft = x >= 0

  if (meshKind === 'head') {
    const hw = smoothstep(1.42, 1.52, y)
    return hw >= 0.999 ? [[I.head, 1]] : [[I.head, hw], [I.spine, 1 - hw]]
  }

  if (meshKind === 'trousers') {
    const legW = 1 - smoothstep(0.84, 0.98, y)
    if (legW <= 0.001) return [[I.hip, 1]]
    const thigh = isLeft ? I.thighL : I.thighR
    const knee = isLeft ? I.kneeL : I.kneeR
    const ankle = isLeft ? I.ankleL : I.ankleR
    const sideMix = smoothstep(-0.025, 0.025, x)
    const ankleT = 1 - smoothstep(0.10, 0.19, y)
    const kneeT = (1 - smoothstep(0.42, 0.54, y)) * (1 - ankleT)
    const thighT = Math.max(0, 1 - ankleT - kneeT)
    if (y > 0.72 && sideMix > 0.05 && sideMix < 0.95) {
      return [[I.thighL, sideMix * legW], [I.thighR, (1 - sideMix) * legW], [I.hip, 1 - legW]]
    }
    return [
      [thigh, thighT * legW],
      [knee, kneeT * legW],
      [ankle, ankleT * legW],
      [I.hip, 1 - legW]
    ]
  }

  if (meshKind === 'shirt') {
    const sp = smoothstep(0.96, 1.14, y)
    return [[I.spine, sp], [I.hip, 1 - sp]]
  }

  // Suit jacket + sleeves + hands
  const armInner = y > 1.32 ? 0.21 : 0.22
  const armBlend = smoothstep(armInner - 0.03, armInner + 0.06, ax)
  if (armBlend > 0.001) {
    const arm = isLeft ? I.armL : I.armR
    const elbow = isLeft ? I.elbowL : I.elbowR
    const tElbow = 1 - smoothstep(1.13, 1.25, y)
    const tUpper = 1 - tElbow
    const out = [
      [arm, tUpper * armBlend],
      [elbow, tElbow * armBlend]
    ]
    if (armBlend < 0.999) out.push([I.spine, 1 - armBlend])
    return out
  }
  const sp = smoothstep(0.94, 1.12, y)
  return [[I.spine, sp], [I.hip, 1 - sp]]
}

/**
 * Computes natural walking, sprinting, breathing, idle sway, head look, and
 * Mark 42 beckoning-hand Euler angles for Tony Stark's "all new outfit" skeleton.
 */
export function computeTonyNewPose({
  phase = 0,
  weight = 0,
  run = 0,
  time = 0,
  lookYaw = 0,
  lookPitch = 0,
  turnRate = 0,
  callArm = 0
} = {}) {
  const TAU = Math.PI * 2
  const stepAngle = TAU * phase
  const idle = 1 - weight
  const breath = idle * Math.sin(2.3 * time)
  const sway = Math.sin(stepAngle) * weight
  const strike = Math.cos((phase - 0.125) * TAU * 2)

  const hipY = 0.90 - 0.032 * run * weight + 0.022 * strike * weight + 0.008 * breath
  const spinePitch = 0.03 + 0.14 * run * weight + 0.02 * strike * weight + 0.012 * breath
  const spineYaw = 0.14 * sway
  const spineRoll = -0.03 * sway - Math.max(-0.12, Math.min(0.12, turnRate * 0.06))
  const headYaw = Math.max(-0.68, Math.min(0.68, lookYaw)) - 0.11 * sway
  const headPitch = Math.max(-0.38, Math.min(0.35, -spinePitch * 0.45 + lookPitch * 0.32 + 0.015 * Math.sin(time * 0.95)))

  const legAmp = (0.42 + 0.34 * run) * weight
  const thighL = Math.sin(stepAngle) * legAmp
  const thighR = Math.sin(stepAngle + Math.PI) * legAmp
  const kneeL = Math.max(0, -Math.cos(stepAngle)) * (0.58 + 0.48 * run) * weight
  const kneeR = Math.max(0, -Math.cos(stepAngle + Math.PI)) * (0.58 + 0.48 * run) * weight
  const ankleL = -0.35 * thighL - 0.3 * kneeL
  const ankleR = -0.35 * thighR - 0.3 * kneeR

  // Relaxed downward A-pose correction so arms hang comfortably at Tony's sides
  // (+X left arm rotates negative Z inward; -X right arm rotates positive Z inward)
  const armAmp = (0.34 + 0.36 * run) * weight
  const armLX = Math.sin(stepAngle + Math.PI) * armAmp + 0.04 * breath
  const elbowLX = -0.18 - Math.max(0, -Math.sin(stepAngle + Math.PI)) * (0.32 + 0.55 * run) * weight

  // Right arm supports Mark 42 beckoning gesture (`callArm` 0..1)
  const reach = Math.max(0, Math.min(1, callArm))
  const armRX = Math.sin(stepAngle) * armAmp * (1 - reach) + (-1.38) * reach + 0.04 * breath * (1 - reach)
  const elbowRX = (-0.18 - Math.max(0, -Math.sin(stepAngle)) * (0.32 + 0.55 * run) * weight) * (1 - reach) + (-0.42) * reach
  const armLZ = -0.54
  const armRZ = 0.54 * (1 - reach) + 0.08 * reach

  return {
    hipY,
    hipYaw: -0.06 * sway,
    hipX: 0.014 * sway + 0.008 * idle * Math.sin(time * 0.9),
    spinePitch,
    spineYaw,
    spineRoll,
    headYaw,
    headPitch,
    thighL,
    thighR,
    kneeL,
    kneeR,
    ankleL,
    ankleR,
    armLX,
    armLZ,
    elbowLX,
    armRX,
    armRZ,
    elbowRX
  }
}
