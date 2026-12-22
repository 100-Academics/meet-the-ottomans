/**
 * Battle Pause / Escape Menu overlay.
 *
 * Gives players a clean way to check controls, adjust mouse sensitivity,
 * mute/unmute Web Audio SFX, resume combat, or return to the world map
 * without dying or winning first.
 */
import type { AppBase } from 'playcanvas';
import { changeScene } from '../App';
import { removeBattleHUD } from './battleHUD';
import { exitPointerLock, isEndGameScreenVisible, isPauseMenuVisible } from './pointerLock';
import { registerSceneCleanup } from './sceneCleanup';
import { isSfxMuted, setSfxMuted } from './soundEffects';

const PAUSE_MENU_ID = 'pause-menu';
const SENSITIVITY_STORAGE_KEY = 'ottomans-mouse-sensitivity';

export interface PauseMenuOptions {
  app: AppBase;
  getCameraController?: () => { lookSpeed?: number; setMouseSensitivity?: (v: number) => void } | undefined;
  onExitToGlobe?: () => void;
}

function getCurrentSensitivity(opts: PauseMenuOptions): number {
  const ctrl = opts.getCameraController?.();
  if (ctrl && typeof ctrl.lookSpeed === 'number' && Number.isFinite(ctrl.lookSpeed)) {
    return ctrl.lookSpeed;
  }
  try {
    if (typeof localStorage !== 'undefined') {
      const stored = Number(localStorage.getItem(SENSITIVITY_STORAGE_KEY));
      if (Number.isFinite(stored) && stored >= 0.04 && stored <= 1.0) {
        return stored;
      }
    }
  } catch {
    // ignore
  }
  return 0.2;
}

function saveSensitivity(value: number, opts: PauseMenuOptions): void {
  const ctrl = opts.getCameraController?.();
  if (ctrl) {
    if (typeof ctrl.setMouseSensitivity === 'function') {
      ctrl.setMouseSensitivity(value);
    } else {
      ctrl.lookSpeed = value;
    }
  }
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SENSITIVITY_STORAGE_KEY, String(value));
    }
  } catch {
    // ignore
  }
}

export function hidePauseMenu(): void {
  if (typeof document === 'undefined') return;
  document.getElementById(PAUSE_MENU_ID)?.remove();
}

export function showPauseMenu(opts: PauseMenuOptions): void {
  if (typeof document === 'undefined' || !document.body) return;
  if (isEndGameScreenVisible()) return;
  if (isPauseMenuVisible()) return;

  exitPointerLock();

  const overlay = document.createElement('div');
  overlay.id = PAUSE_MENU_ID;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-label', 'Battle Paused');

  const currentSens = getCurrentSensitivity(opts);
  const muted = isSfxMuted();

  overlay.innerHTML = `
    <div class="pause-card">
      <h2 class="pause-title">Paused</h2>
      <div class="pause-divider"></div>

      <div class="pause-setting">
        <label for="pause-sensitivity-slider">Mouse Sensitivity: <span id="pause-sensitivity-value">${currentSens.toFixed(2)}</span></label>
        <input id="pause-sensitivity-slider" type="range" min="0.06" max="0.50" step="0.02" value="${currentSens.toFixed(2)}" />
      </div>

      <div class="pause-setting pause-setting-row">
        <span>Sound Effects</span>
        <button id="pause-sfx-toggle" class="death-btn" type="button">${muted ? 'Muted' : 'On'}</button>
      </div>

      <div class="pause-controls">
        <div class="pause-controls-title">Controls</div>
        <div class="pause-controls-grid">
          <span>WASD</span><span>Move</span>
          <span>Space (×2)</span><span>Jump / Double-Jump</span>
          <span>Shift</span><span>Dash (i-frames + Dash-Strike bonus)</span>
          <span>C</span><span>Slide</span>
          <span>1 / 2 / 3 / 4</span><span>Sword / Gun / Bow / Musket</span>
          <span>Left Click</span><span>Attack (Hold with Bow to charge)</span>
          <span>Esc / P</span><span>Pause Menu</span>
        </div>
      </div>

      <div class="pause-actions">
        <button id="pause-resume-btn" class="death-btn primary" type="button">Resume</button>
        <button id="pause-globe-btn" class="death-btn ghost" type="button">Return to Globe</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const slider = overlay.querySelector('#pause-sensitivity-slider') as HTMLInputElement | null;
  const sensLabel = overlay.querySelector('#pause-sensitivity-value');
  slider?.addEventListener('input', () => {
    const val = Number(slider.value);
    if (Number.isFinite(val)) {
      saveSensitivity(val, opts);
      if (sensLabel) sensLabel.textContent = val.toFixed(2);
    }
  });

  const sfxBtn = overlay.querySelector('#pause-sfx-toggle') as HTMLButtonElement | null;
  sfxBtn?.addEventListener('click', () => {
    const nextMuted = !isSfxMuted();
    setSfxMuted(nextMuted);
    sfxBtn.textContent = nextMuted ? 'Muted' : 'On';
  });

  const resumeBtn = overlay.querySelector('#pause-resume-btn');
  resumeBtn?.addEventListener('click', () => {
    hidePauseMenu();
    try {
      opts.app.mouse?.enablePointerLock();
    } catch {
      // Best-effort re-lock.
    }
  });

  const globeBtn = overlay.querySelector('#pause-globe-btn');
  globeBtn?.addEventListener('click', () => {
    hidePauseMenu();
    removeBattleHUD();
    if (opts.onExitToGlobe) {
      opts.onExitToGlobe();
      return;
    }
    const canvas = (opts.app.graphicsDevice?.canvas as HTMLCanvasElement | undefined)
      ?? (document.querySelector('canvas') as HTMLCanvasElement | null)
      ?? undefined;
    if (canvas) {
      void changeScene(canvas, opts.app, 0);
    }
  });
}

export function togglePauseMenu(opts: PauseMenuOptions): void {
  if (isPauseMenuVisible()) {
    hidePauseMenu();
  } else {
    showPauseMenu(opts);
  }
}

/**
 * Bind Escape / P to toggle the pause menu for the current battle scene,
 * cleaning up automatically on scene change.
 */
export function bindPauseMenuKey(app: AppBase, opts: PauseMenuOptions): () => void {
  if (typeof window === 'undefined') return () => {};

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.repeat) return;
    // Don't hijack keys while typing in an input or dev console.
    const active = document.activeElement;
    if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) {
      return;
    }
    if (document.getElementById('dev-console')) {
      return;
    }
    if (isEndGameScreenVisible()) {
      return;
    }
    if (event.code === 'Escape' || event.code === 'KeyP') {
      togglePauseMenu(opts);
    }
  };

  window.addEventListener('keydown', onKeyDown);

  const cleanup = () => {
    window.removeEventListener('keydown', onKeyDown);
    hidePauseMenu();
  };

  try {
    registerSceneCleanup(app, cleanup);
  } catch {
    // Best-effort cleanup registration.
  }

  return cleanup;
}
