/**
 * Pointer-lock helpers shared by endgame screens and FirstPersonCamera.
 *
 * Endgame screens (death quiz, victory, end-game) are plain DOM overlays:
 * the cursor must be free to click them. Pointer lock must therefore be
 * released when any of them is shown, and FirstPersonCamera must never
 * re-lock while one is up.
 */

const ENDGAME_SCREEN_IDS = ['death-screen', 'victory-screen', 'end-game-screen'];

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
