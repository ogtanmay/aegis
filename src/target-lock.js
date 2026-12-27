// Pure target lock-on scoring and Tab cycling across patrol hostiles,
// armored bosses, dynamic events, and invasion units/towers.

export const SKILL_TARGET_LOCK_RANGE = 50

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

export function scoreCandidate(origin, dir, candidatePos, { maxRange = SKILL_TARGET_LOCK_RANGE, minDot = 0.05 } = {}) {
  if (!origin || !dir || !candidatePos) return null
  const dx = candidatePos.x - origin.x
  const dy = candidatePos.y - origin.y
  const dz = candidatePos.z - origin.z
  const dist = Math.hypot(dx, dy, dz)
  if (!(dist > 0.05) || dist > maxRange) return null
  const dot = (dx * dir.x + dy * dir.y + dz * dir.z) / dist
  if (dot < minDot) return null
  const score = dot * 0.72 + 0.28 * (1 - clamp(dist / maxRange, 0, 1))
  return { dist, dot, score }
}

/**
 * Ranks valid hostile targets in the forward view cone and optionally cycles
 * the active lock ID on Tab.
 *
 * Candidates have shape: { id: string, label: string, pos: { x, y, z }, priority?: number }
 */
export function pickLockTarget({
  origin,
  dir,
  candidates = [],
  lockedId = null,
  cycle = false,
  maxRange = SKILL_TARGET_LOCK_RANGE,
  minDot = 0.05
} = {}) {
  const scored = []
  for (const c of candidates) {
    const m = scoreCandidate(origin, dir, c?.pos, { maxRange, minDot })
    if (!m) continue
    scored.push({
      id: String(c.id),
      label: c.label || 'HOSTILE',
      pos: { x: c.pos.x, y: c.pos.y, z: c.pos.z },
      dist: m.dist,
      dot: m.dot,
      score: m.score + (c.priority || 0)
    })
  }
  scored.sort((a, b) => b.score - a.score)
  if (!scored.length) return { target: null, lockedId: null, count: 0 }

  if (cycle) {
    if (!lockedId) {
      return { target: scored[0], lockedId: scored[0].id, count: scored.length }
    }
    const idx = scored.findIndex(item => item.id === lockedId)
    if (idx === -1) {
      return { target: scored[0], lockedId: scored[0].id, count: scored.length }
    }
    if (scored.length === 1) {
      // Single hostile (e.g., solo Boss): Tab toggles lock off cleanly
      return { target: null, lockedId: null, count: 1 }
    }
    const next = scored[(idx + 1) % scored.length]
    return { target: next, lockedId: next.id, count: scored.length }
  }

  if (lockedId) {
    const kept = scored.find(item => item.id === lockedId)
    if (kept) return { target: kept, lockedId: kept.id, count: scored.length }
  }
  return { target: scored[0], lockedId: scored[0].id, count: scored.length }
}
