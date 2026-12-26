import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Vector3 } from 'three'
import { createLockGuard, shouldSuppressAuxClick } from '../src/input-guard.js'
import { createRecordsTracker, formatLapDelta } from '../src/records.js'
import { pickSkillByOffset } from '../src/skill-wheel.js'
import {
  WHEEL_ONLY_SKILL_CODES,
  shouldBlockDirectSkillKey,
  shouldBlockRivalsOverdriveKey,
  shouldBlockDirectEnterSkill
} from '../src/skill-bindings.js'
import { scoreCandidate, pickLockTarget } from '../src/target-lock.js'
import { createRivalsSystem } from '../src/rivals.js'
import { createHero } from '../src/hero.js'

function memStorage() {
  const map = new Map()
  return {
    getItem: k => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v))
  }
}

test('lock guard suppresses intentional exit pause and still pauses on real unlock', () => {
  let pauses = 0
  const guard = createLockGuard({ onPause: () => { pauses += 1 } })

  assert.equal(guard.markIntentionalExit(true), true)
  assert.equal(guard.handlePointerLockChange({ locked: false, overlayOpen: true, mode: 'play', dead: false }), false)
  assert.equal(pauses, 0)

  // Stale exit even after overlay closed is still suppressed if it was intentional
  assert.equal(guard.markIntentionalExit(true), true)
  assert.equal(guard.handlePointerLockChange({ locked: false, overlayOpen: false, mode: 'play', dead: false }), false)
  assert.equal(pauses, 0)

  // Real pointer lock exit with no overlay open pauses normally
  assert.equal(guard.handlePointerLockChange({ locked: false, overlayOpen: false, mode: 'play', dead: false }), true)
  assert.equal(pauses, 1)

  // Dead pilot or non-play mode does not pause
  assert.equal(guard.handlePointerLockChange({ locked: false, overlayOpen: false, mode: 'play', dead: true }), false)
  assert.equal(guard.handlePointerLockChange({ locked: false, overlayOpen: false, mode: 'home', dead: false }), false)
  assert.equal(pauses, 1)

  assert.equal(shouldSuppressAuxClick({ button: 1, mode: 'play' }), true)
  assert.equal(shouldSuppressAuxClick({ button: 1, mode: 'home' }), false)
  assert.equal(shouldSuppressAuxClick({ button: 0, mode: 'play' }), false)
})

test('records tracker persists best times, lap deltas, and scales combo multiplier accurately', () => {
  const storage = memStorage()
  const tracker = createRecordsTracker({ storage, comboWindowSec: 2 })

  assert.deepEqual(tracker.recordGateRun(42.567), { isRecord: true, best: 42.57 })
  assert.deepEqual(tracker.recordGateRun(50.1), { isRecord: false, best: 42.57 })
  assert.deepEqual(tracker.recordGateRun(38.12), { isRecord: true, best: 38.12 })

  assert.deepEqual(tracker.recordF1Lap(61.4), { isRecord: true, best: 61.4 })
  assert.deepEqual(tracker.recordF1Lap(65.0), { isRecord: false, best: 61.4 })
  assert.equal(formatLapDelta(59.9, 61.4), '-1.50s vs PB')
  assert.equal(formatLapDelta(63.25, 61.4), '+1.85s vs PB')
  assert.equal(formatLapDelta(60, null), '')

  const h1 = tracker.registerHit(100)
  assert.equal(h1.combo, 1)
  assert.equal(h1.multiplier, 1)
  assert.equal(h1.score, 100)
  tracker.registerHit(100)
  const h3 = tracker.registerHit(100)
  assert.equal(h3.combo, 3)
  assert.equal(h3.multiplier, 2)
  assert.equal(tracker.hitFlash, 1)

  tracker.registerDamage(1.25)
  assert.ok(tracker.dmgTimer > 0.7)
  assert.equal(tracker.dmgAngle, 1.25)

  // Combo decays cleanly after window elapses
  tracker.update(2.1)
  assert.equal(tracker.combo, 0)
  assert.equal(tracker.hitFlash, 0)
  assert.equal(tracker.dmgTimer, 0)

  // Persisted to storage across new instances
  const reloaded = createRecordsTracker({ storage })
  assert.equal(reloaded.records.gateBestSec, 38.12)
  assert.equal(reloaded.records.f1BestLapSec, 61.4)
  assert.equal(reloaded.records.highCombo, 3)
})

test('pickSkillByOffset honors deadzone and maps cardinal directions cleanly', () => {
  assert.equal(pickSkillByOffset(10, 10, 8, 64), -1)
  assert.equal(pickSkillByOffset(0, -150, 8, 64), 0) // top
  assert.equal(pickSkillByOffset(150, 0, 8, 64), 2)  // right
  assert.equal(pickSkillByOffset(0, 150, 8, 64), 4)  // bottom
  assert.equal(pickSkillByOffset(-150, 0, 8, 64), 6) // left

  // Two-ring mode (>16 skills) selects both inner and outer rings
  const inner = pickSkillByOffset(0, -150, 20, 64)
  const outer = pickSkillByOffset(0, -250, 20, 64)
  assert.ok(inner >= 0 && inner < 20)
  assert.ok(outer >= 0 && outer < 20)
  assert.notEqual(inner, outer)
})

test('skill-bindings blocks direct physical skill keys in play while preserving shortcuts and synthetic inputs', () => {
  for (const code of ['Digit1', 'Digit2', 'Digit7', 'Digit9', 'Digit0', 'KeyQ', 'KeyX', 'KeyY', 'KeyI', 'KeyT']) {
    assert.equal(WHEEL_ONLY_SKILL_CODES.has(code), true)
    assert.equal(shouldBlockDirectSkillKey({ code, isTrusted: true, mode: 'play' }), true)
    assert.equal(shouldBlockDirectSkillKey({ code, isTrusted: false, mode: 'play' }), false)
  }

  // Movement, flight, melee, guard, dodge, trigger, and lock-on stay free
  for (const code of ['KeyW', 'KeyF', 'KeyJ', 'KeyK', 'KeyL', 'Tab', 'Space', 'KeyR']) {
    assert.equal(shouldBlockDirectSkillKey({ code, isTrusted: true, mode: 'play' }), false)
  }

  // Ctrl/Meta tactical shortcuts and Alt+7/Alt+I remain allowed
  assert.equal(shouldBlockDirectSkillKey({ code: 'KeyT', ctrlKey: true, isTrusted: true, mode: 'play' }), false)
  assert.equal(shouldBlockDirectSkillKey({ code: 'Digit7', altKey: true, isTrusted: true, mode: 'play' }), false)
  assert.equal(shouldBlockDirectSkillKey({ code: 'KeyI', altKey: true, isTrusted: true, mode: 'play' }), false)
  assert.equal(shouldBlockDirectSkillKey({ code: 'KeyY', isTrusted: true, mode: 'play', pierCycleReady: true }), false)
  assert.equal(shouldBlockDirectSkillKey({ code: 'KeyY', isTrusted: true, mode: 'home' }), false)

  // Model 51 KeyE overdrive gating leaves Air Drop & Power-Dive intact
  assert.equal(shouldBlockRivalsOverdriveKey({ code: 'KeyE', isTrusted: true, holding: false }), true)
  assert.equal(shouldBlockRivalsOverdriveKey({ code: 'KeyE', isTrusted: true, holding: true }), false)
  assert.equal(shouldBlockRivalsOverdriveKey({ code: 'KeyE', isTrusted: false, holding: false }), false)

  // Direct Enter skill triggers blocked unless boarding Pier or F1 car
  assert.equal(shouldBlockDirectEnterSkill({ code: 'Enter', isTrusted: true }), true)
  assert.equal(shouldBlockDirectEnterSkill({ code: 'Enter', isTrusted: true, canBoardPier: true }), false)
  assert.equal(shouldBlockDirectEnterSkill({ code: 'Enter', isTrusted: true, canEnterF1: true }), false)
  assert.equal(shouldBlockDirectEnterSkill({ code: 'Enter', isTrusted: false }), false)
})

test('target-lock scores forward targets and cycles/toggles cleanly on Tab', () => {
  const origin = { x: 0, y: 10, z: 0 }
  const dir = { x: 0, y: 0, z: -1 }
  assert.equal(scoreCandidate(origin, dir, { x: 0, y: 10, z: 20 }), null) // behind
  assert.equal(scoreCandidate(origin, dir, { x: 0, y: 10, z: -500 }, { maxRange: 200 }), null) // out of range

  const candidates = [
    { id: 'patrol:drone:0', label: 'DRONE', pos: { x: 1, y: 10, z: -40 }, priority: 0.06 },
    { id: 'boss:ultron', label: 'ULTRON PRIME', pos: { x: -4, y: 12, z: -70 }, priority: 0.18 }
  ]

  const first = pickLockTarget({ origin, dir, candidates, lockedId: null, cycle: true, maxRange: 200 })
  assert.ok(first.lockedId)
  const second = pickLockTarget({ origin, dir, candidates, lockedId: first.lockedId, cycle: true, maxRange: 200 })
  assert.notEqual(second.lockedId, first.lockedId)

  // Solo target toggles lock off on second Tab press
  const solo = [candidates[1]]
  const lockedSolo = pickLockTarget({ origin, dir, candidates: solo, lockedId: null, cycle: true, maxRange: 200 })
  assert.equal(lockedSolo.lockedId, 'boss:ultron')
  const clearedSolo = pickLockTarget({ origin, dir, candidates: solo, lockedId: lockedSolo.lockedId, cycle: true, maxRange: 200 })
  assert.equal(clearedSolo.lockedId, null)
})

test('Model 51 upgrades: triggerUnibeam, airborne micro-missiles, shield damage absorption & fireRateMult', () => {
  const scene = new Scene()
  const hero = createHero(scene)
  let shots = 0
  const missilesLaunched = []
  const rivals = createRivalsSystem({
    scene,
    hero,
    trace: () => null,
    sound: { shot() { shots++ }, prime() {}, impact() {}, click() {} },
    missiles: { launch(o, t, s) { missilesLaunched.push({ o, t, s }) } },
    damageArea() { return 0 },
    getHostiles: () => []
  })

  // Unibeam triggered cleanly via Skill Wheel / F helper
  assert.equal(rivals.triggerUnibeam(1.4), true)
  const pos = new Vector3(0, 10, 0)
  const vel = new Vector3(0, 0, 0)
  const eyePos = new Vector3(0, 11.4, 0)
  const heading = new Vector3(0, 0, -1)
  const lateral = new Vector3(1, 0, 0)
  rivals.update({ dt: 0.05, active: true, pos, vel, eyePos, heading, lateral, lmb: false, rmb: false, unibeamKey: false, hyperActive: false })
  assert.equal(rivals.unibeamActive, true)

  // Airborne Micro-Missiles allowed in flight even without Shift boost
  assert.equal(rivals.triggerMicroMissiles(false, false), false)
  assert.equal(rivals.triggerMicroMissiles(false, true), true)

  // Armor Overdrive bonus HP absorbs real incoming amount cleanly
  rivals.reset()
  assert.equal(rivals.triggerOverdrive(), true)
  assert.equal(rivals.bonusHp, 50)
  assert.equal(rivals.absorbDamage(18), 0)
  assert.equal(rivals.bonusHp, 32)
  assert.equal(rivals.absorbDamage(40), 8)
  assert.equal(rivals.bonusHp, 0)

  // Fire-rate multiplier increases repulsor cadence
  rivals.reset()
  let slowShots = 0
  shots = 0
  for (let i = 0; i < 60; i++) {
    rivals.update({ dt: 0.025, active: true, pos, vel, eyePos, heading, lateral, lmb: true, rmb: false, unibeamKey: false, hyperActive: false, fireRateMult: 1 })
  }
  slowShots = shots
  rivals.reset()
  shots = 0
  for (let i = 0; i < 60; i++) {
    rivals.update({ dt: 0.025, active: true, pos, vel, eyePos, heading, lateral, lmb: true, rmb: false, unibeamKey: false, hyperActive: false, fireRateMult: 1.4 })
  }
  assert.ok(shots > slowShots, 'Higher fireRateMult should fire more repulsor pulses over the same interval')
})

