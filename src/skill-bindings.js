// Pure rules gating direct keyboard skill bindings during Play mode so that
// skills available in the Skill Wheel are cast exclusively via the Skill Wheel
// and the F trigger, freeing number and combat-skill keys for the player.

export const WHEEL_ONLY_SKILL_CODES = new Set([
  'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5',
  'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0',
  'KeyQ', 'KeyX', 'KeyY', 'KeyI', 'KeyT'
])

/**
 * Determines whether a Play-mode keydown event should be blocked from directly
 * firing a Skill Wheel ability on a physical keyboard.
 *
 * Keeps:
 *  - Synthetic events (isTrusted === false) from touch33, gamepad32, and test harnesses
 *  - Ctrl / Meta modified tactical shortcuts (Ctrl+T Penthouse, Ctrl+F Forge, etc.)
 *  - Alt+7 (Meridian skyport) and Alt+I (Aegis Tower recall fallback)
 *  - Non-play modes, dead state, Tony Stark walk, F1 driving, Pier ride
 *  - KeyY when cycling rides at Northstar Pier, and Car-throw KeyT only while Wheel handles lift/throw
 */
export function shouldBlockDirectSkillKey({
  code,
  ctrlKey = false,
  altKey = false,
  metaKey = false,
  isTrusted = true,
  mode = 'play',
  dead = false,
  riding = false,
  driving = false,
  tonyActive = false,
  pierCycleReady = false
} = {}) {
  if (isTrusted === false) return false
  if (mode !== 'play' || dead || riding || driving || tonyActive) return false
  if (ctrlKey || metaKey) return false
  if (altKey && (code === 'Digit7' || code === 'KeyI')) return false
  if (code === 'KeyY' && pierCycleReady && !altKey) return false
  return WHEEL_ONLY_SKILL_CODES.has(code)
}

/**
 * Determines whether KeyE should be prevented from firing Model 51's
 * Armor Overdrive directly (so Overdrive is Skill Wheel / F only, while
 * KeyE while carrying a car still allows Air Drop and flying KeyE allows Power-Dive).
 */
export function shouldBlockRivalsOverdriveKey({
  code,
  isTrusted = true,
  ctrlKey = false,
  altKey = false,
  metaKey = false,
  holding = false
} = {}) {
  if (isTrusted === false) return false
  if (ctrlKey || altKey || metaKey) return false
  return code === 'KeyE' && !holding
}

/**
 * Determines whether Enter should be blocked from casting suit abilities
 * (Maximum Pulse, Energy Displacer, Optical Camo, Seismic Breaker, Veronica drop)
 * when not interacting with Northstar Pier or the F1 car.
 */
export function shouldBlockDirectEnterSkill({
  code,
  isTrusted = true,
  ctrlKey = false,
  altKey = false,
  metaKey = false,
  canBoardPier = false,
  canEnterF1 = false
} = {}) {
  if (isTrusted === false) return false
  if (code !== 'Enter' || ctrlKey || altKey || metaKey) return false
  return !canBoardPier && !canEnterF1
}

export const MISSILE_WHEEL_SKILL_IDS = new Set(['salvo', 'rv_missiles', 'rockets'])

/**
 * Only allow four-quadrant hold-to-paint missiles on [F] when the player actually
 * has the Shoulder Salvo ('salvo') missile skill selected on the Skill Wheel.
 * Any other chosen skill (Unibeam, Shield, Shock, Fire Jets, etc.) executes
 * directly via skillWheel.triggerActive() and must never fire missiles.
 */
export function shouldUseMissilePaintOnF({
  quadControls = false,
  activeSkillId = '',
  skillWheelOpen = false
} = {}) {
  if (skillWheelOpen || !quadControls) return false
  return activeSkillId === 'salvo'
}

