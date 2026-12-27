import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Group, Vector3 } from 'three'
import {
  TONY_NEW_BONE_INDEX,
  TONY_NEW_OUTFIT_ID,
  TONY_NEW_OUTFIT_NAME,
  classifyTonyNewMesh,
  computeTonyNewPose,
  computeTonyNewVertexWeights
} from '../src/tony-new-outfit-rig.js'
import {
  IRON_MONGER_BONE_MAP,
  classifyIronMongerMesh,
  computeIronMongerWeaponState
} from '../src/iron-monger-rig.js'
import { resolveTonyOutfit, TONY_OUTFITS } from '../src/stark-outfits.js'
import { buildSkillList } from '../src/skill-wheel.js'
import { suits } from '../src/suits.js'
import { createVeronicaSystem } from '../src/veronica.js'
import { SKILL_TARGET_LOCK_RANGE, scoreCandidate, pickLockTarget } from '../src/target-lock.js'
import { resolveCrosshairBarrageTarget } from '../src/rivals.js'

function sumWeights(pairs) {
  return pairs.reduce((acc, [, w]) => acc + Math.max(0, w), 0)
}

test('Mark 50 is reverted to its original procedural nanotech armor and Skill Wheel', () => {
  const mk50 = suits.find(s => s.title === 'Mark 50')
  assert.ok(mk50, 'Mark 50 exists in suits catalog')
  assert.equal(mk50.nano, true)
  assert.equal(mk50.mark50Model, undefined)
  assert.equal(mk50.mcocMark50, undefined)

  const skills = buildSkillList(mk50, { hulkbuster: false, inPatrol: false })
  assert.ok(skills.length >= 8)
  assert.equal(skills.some(s => String(s.id).startsWith('mcoc_')), false, 'No MCOC Mark 50 skills remain')
})

test('Hulkbuster is reverted to its original procedural Mark 44 exo-frame', () => {
  const scene = new Scene()
  const root = new Group()
  const pivot = new Group()
  root.add(pivot)
  scene.add(root)
  const v = createVeronicaSystem(scene, { hero: { root, pivot } })
  assert.equal('glb' in v, false, 'No custom Hulkbuster GLB hook remains')
  assert.ok(v.rig.hips && v.rig.chest && v.rig.head)
  assert.equal(v.rig.arms.length, 2)
  assert.equal(v.rig.legs.length, 2)
})

test('Global auto-target-lock range for skills is capped at 50 meters across target-lock and barrage', () => {
  assert.equal(SKILL_TARGET_LOCK_RANGE, 50)
  const origin = { x: 0, y: 10, z: 0 }
  const dir = { x: 0, y: 0, z: -1 }
  // 49 m target locks cleanly
  const near = scoreCandidate(origin, dir, { x: 0, y: 10, z: -49 })
  assert.ok(near && near.dist < 50)
  // 55 m target is beyond default 50 m skill lock range
  assert.equal(scoreCandidate(origin, dir, { x: 0, y: 10, z: -55 }), null)
  const pick = pickLockTarget({
    origin,
    dir,
    candidates: [
      { id: 'far', label: 'FAR', pos: { x: 0, y: 10, z: -55 } },
      { id: 'near', label: 'NEAR', pos: { x: 1, y: 10, z: -48 } }
    ]
  })
  assert.equal(pick.lockedId, 'near')

  // Barrage locks target at 45 m and ignores target at 70 m
  const bNear = resolveCrosshairBarrageTarget({
    origin, camPos: origin, camDir: dir,
    foes: [{ pos: { x: 0, y: 9, z: -45 } }]
  })
  assert.equal(Math.round(bNear.z), -45)
  const bFar = resolveCrosshairBarrageTarget({
    origin, camPos: origin, camDir: dir,
    foes: [{ pos: { x: 0, y: 9, z: -70 } }],
    trace: () => ({ point: new Vector3(0, 10, -120) })
  })
  assert.notEqual(Math.round(bFar.z), -70)
})

test('Tony Stark "all new outfit" exists in catalog with exact name and clean locomotion rig', () => {
  const found = resolveTonyOutfit(TONY_NEW_OUTFIT_ID)
  assert.equal(found.id, 'all_new_outfit')
  assert.equal(found.name, 'all new outfit')
  assert.equal(found.name, TONY_NEW_OUTFIT_NAME)
  assert.equal(found.isGlbOutfit, true)
  assert.ok(TONY_OUTFITS.some(o => o.name === 'all new outfit'))

  assert.equal(classifyTonyNewMesh('Object_6_24_trousers_0.4_0_0.001_0'), 'trousers')
  assert.equal(classifyTonyNewMesh('Object_5_24_suit_0.4_0_0.001_0'), 'suit')
  assert.equal(classifyTonyNewMesh('Object_4_material_0.004_0'), 'head')
  assert.equal(classifyTonyNewMesh('Object_2_24_shirt_0.3_0_0.001_0'), 'shirt')

  const suitArm = computeTonyNewVertexWeights(0.45, 1.02, 'suit')
  assert.ok(suitArm.some(([i]) => i === TONY_NEW_BONE_INDEX.elbowL))
  assert.ok(sumWeights(suitArm) > 0.99)

  const trousersLeg = computeTonyNewVertexWeights(-0.12, 0.30, 'trousers')
  assert.ok(trousersLeg.some(([i]) => i === TONY_NEW_BONE_INDEX.kneeR))
  assert.ok(sumWeights(trousersLeg) > 0.99)

  const walk = computeTonyNewPose({ phase: 0.25, weight: 1, run: 0.6, time: 1.0 })
  assert.notEqual(walk.thighL, walk.thighR)
  const beckon = computeTonyNewPose({ weight: 0, callArm: 1, time: 0.5 })
  assert.ok(beckon.armRX < -1.0)
})

test('Iron Monger classifier & weapon state drive Railgun_L/R and Phase II FloatingGun_02', () => {
  assert.ok(IRON_MONGER_BONE_MAP.length >= 18)
  assert.equal(classifyIronMongerMesh('Object_695', 'MI_1034504_Glass'), 'glass')
  assert.equal(classifyIronMongerMesh('Object_697', 'MI_1034504_Railgun_L'), 'railgunL')
  assert.equal(classifyIronMongerMesh('Object_698', 'MI_1034504_Railgun_R'), 'railgunR')
  assert.equal(classifyIronMongerMesh('Object_699', 'MI_1034504_FloatingGun_02'), 'floatingGun')

  const p1 = computeIronMongerWeaponState({ phase: 1, strikeTimer: 0.2, time: 1.0 })
  assert.equal(p1.railguns, true)
  assert.equal(p1.floatingGun, false)
  assert.ok(p1.railgunEmissive > 1.0)

  const p2 = computeIronMongerWeaponState({ phase: 2, strikeTimer: 0.1, time: 1.0 })
  assert.equal(p2.floatingGun, true)
  assert.ok(p2.glassEmissive > p1.glassEmissive)
})
