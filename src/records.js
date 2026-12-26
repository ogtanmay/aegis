// Personal best time persistence (Gate Run, Grand Prix) and combat combo state.

const RECORDS_KEY = 'aegis.records.v1'

export function loadRecords(storage = globalThis.localStorage) {
  const empty = { gateBestSec: null, f1BestLapSec: null, highCombo: 0, bestScore: 0 }
  try {
    const raw = storage?.getItem?.(RECORDS_KEY)
    if (!raw) return empty
    const parsed = JSON.parse(raw)
    return {
      gateBestSec: typeof parsed.gateBestSec === 'number' && parsed.gateBestSec > 0 ? parsed.gateBestSec : null,
      f1BestLapSec: typeof parsed.f1BestLapSec === 'number' && parsed.f1BestLapSec > 0 ? parsed.f1BestLapSec : null,
      highCombo: Number.isInteger(parsed.highCombo) && parsed.highCombo > 0 ? parsed.highCombo : 0,
      bestScore: Number.isFinite(parsed.bestScore) && parsed.bestScore > 0 ? Math.floor(parsed.bestScore) : 0
    }
  } catch {
    return empty
  }
}

export function saveRecords(records, storage = globalThis.localStorage) {
  try {
    storage?.setItem?.(RECORDS_KEY, JSON.stringify(records))
  } catch {}
}

export function formatLapDelta(seconds, previousBest) {
  if (!Number.isFinite(seconds) || seconds <= 0 || !Number.isFinite(previousBest) || previousBest <= 0) return ''
  const diff = seconds - previousBest
  const sign = diff < 0 ? '-' : '+'
  return `${sign}${Math.abs(diff).toFixed(2)}s vs PB`
}

export function createRecordsTracker({ storage = globalThis.localStorage, comboWindowSec = 4.5 } = {}) {
  const data = loadRecords(storage)
  let combo = 0
  let comboTimer = 0
  let score = 0
  let hitFlash = 0
  let dmgTimer = 0
  let dmgAngle = 0

  function recordGateRun(seconds) {
    if (!Number.isFinite(seconds) || seconds <= 0) return { isRecord: false, best: data.gateBestSec }
    const isRecord = data.gateBestSec === null || seconds < data.gateBestSec
    if (isRecord) {
      data.gateBestSec = Number(seconds.toFixed(2))
      saveRecords(data, storage)
    }
    return { isRecord, best: data.gateBestSec }
  }

  function recordF1Lap(seconds) {
    if (!Number.isFinite(seconds) || seconds <= 0) return { isRecord: false, best: data.f1BestLapSec }
    const isRecord = data.f1BestLapSec === null || seconds < data.f1BestLapSec
    if (isRecord) {
      data.f1BestLapSec = Number(seconds.toFixed(2))
      saveRecords(data, storage)
    }
    return { isRecord, best: data.f1BestLapSec }
  }

  function registerHit(basePoints = 100) {
    combo += 1
    comboTimer = comboWindowSec
    const multiplier = Math.min(8, 1 + Math.floor(combo / 3))
    score += Math.max(0, Math.round(basePoints * multiplier))
    hitFlash = 1
    let dirty = false
    if (combo > data.highCombo) { data.highCombo = combo; dirty = true }
    if (score > data.bestScore) { data.bestScore = score; dirty = true }
    if (dirty) saveRecords(data, storage)
    return { combo, multiplier, score }
  }

  function registerDamage(angleRad = 0) {
    dmgTimer = 0.72
    dmgAngle = Number.isFinite(angleRad) ? angleRad : 0
  }

  function resetSession() {
    combo = 0
    comboTimer = 0
    score = 0
    hitFlash = 0
    dmgTimer = 0
  }

  function update(dt) {
    if (comboTimer > 0) {
      comboTimer = Math.max(0, comboTimer - dt)
      if (comboTimer === 0) combo = 0
    }
    if (hitFlash > 0) hitFlash = Math.max(0, hitFlash - dt * 6.5)
    if (dmgTimer > 0) dmgTimer = Math.max(0, dmgTimer - dt)
  }

  return {
    recordGateRun,
    recordF1Lap,
    registerHit,
    registerDamage,
    resetSession,
    update,
    get combo() { return combo },
    get multiplier() { return combo > 0 ? Math.min(8, 1 + Math.floor(combo / 3)) : 1 },
    get comboTimer() { return comboTimer },
    get score() { return score },
    get hitFlash() { return hitFlash },
    get dmgTimer() { return dmgTimer },
    get dmgAngle() { return dmgAngle },
    get records() { return { ...data } }
  }
}
