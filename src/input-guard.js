// Pure pointer-lock and overlay guard logic for gameplay input.
// Prevents intentional pointer-lock releases (e.g., middle-clicking to open
// the Skill Wheel or opening an in-game dialog) from triggering pause.

export function createLockGuard({ onPause } = {}) {
  let ignoreLockExit = false

  function markIntentionalExit(isLockedOnCanvas) {
    if (isLockedOnCanvas) {
      ignoreLockExit = true
      return true
    }
    return false
  }

  function handlePointerLockChange({ locked, overlayOpen, mode, dead }) {
    if (locked) {
      ignoreLockExit = false
      return false
    }
    if (ignoreLockExit || overlayOpen) {
      ignoreLockExit = false
      return false
    }
    if (mode === 'play' && !dead) {
      onPause?.()
      return true
    }
    return false
  }

  function reset() {
    ignoreLockExit = false
  }

  return {
    markIntentionalExit,
    handlePointerLockChange,
    reset,
    get ignoringExit() {
      return ignoreLockExit
    }
  }
}

export function shouldSuppressAuxClick({ button, mode }) {
  return button === 1 && mode === 'play'
}
