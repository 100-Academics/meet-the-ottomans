/**
 * Pointer-lock and pause-state helpers shared by endgame screens, the pause
 * menu, projectiles, NPC combat loops, and FirstPersonCamera.
 *
 * Endgame screens (death quiz, victory, end-game) and the pause menu are plain
 * DOM overlays: the cursor must be free to click them. Pointer lock must
 * therefore be released when any of them is shown, and FirstPersonCamera must
 * never re-lock while one is up.
 */

const ENDGAME_SCREEN_IDS = ['death-screen', 'victory-screen', 'end-game-screen'];
const PAUSE_MENU_ID = 'pause-menu';

export function exitPointerLock(): void {
  if (typeof document === 'undefined') return;
  try {
    document.exitPointerLock?.();
  } catch {
    // Pointer lock may already be released (e.g. Esc); releasing is best-effort.
  }
}

export function isEndGameScreenVisible(): boolean {
  if (typeof document === 'undefined') return false;
  return ENDGAME_SCREEN_IDS.some((id) => document.getElementById(id) !== null);
}

export function isPauseMenuVisible(): boolean {
  if (typeof document === 'undefined') return false;
  return document.getElementById(PAUSE_MENU_ID) !== null;
}

/** True whenever gameplay should freeze (death/victory/end-game or pause menu). */
export function isGameplayPaused(): boolean {
  if (typeof (globalThis as any).__isDeathScreenVisible === 'function') {
    try {
      if ((globalThis as any).__isDeathScreenVisible()) return true;
    } catch {
      // Fall through to DOM checks.
    }
  }
  return isEndGameScreenVisible() || isPauseMenuVisible();
}
