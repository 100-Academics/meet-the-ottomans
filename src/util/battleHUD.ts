import { isDeathScreenVisible } from '../world/scenes/deathScreen';
import { isGameplayPaused } from './pointerLock';
import type { Entity } from 'playcanvas';
import { Player } from '../player/player';
import { Gun } from '../player/weapon/gun';
import { getWeaponSpecialInfo } from '../player/weapon/weaponLoadout';
import type { npc } from '../world/npc/npc';
import { clearCombatFeedbackOverlays } from './combatFeedback';
import { flashScreenVfx } from './vfx';

let lastBowChargeFull = false;
let lastGunOverheated = false;

type DebugState = ReturnType<Player['getDebugState']> & {
  remainingNpcs?: number;
};

let debugOverlayInitialized = false;
let debugOverlayVisible = false;
let lastViewmodelWeapon = '';

function ensureDebugOverlay(): HTMLElement {
  let overlay = document.getElementById('debug-overlay') as HTMLElement | null;
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'debug-overlay';
    overlay.setAttribute('aria-live', 'polite');
    overlay.style.display = 'none';
    overlay.innerHTML = `
      <div id="debug-overlay-content"></div>
    `;
    document.body.appendChild(overlay);
  }

  return overlay;
}

function setDebugOverlayVisible(visible: boolean): void {
  debugOverlayVisible = visible;
  const overlay = ensureDebugOverlay();
  overlay.style.display = visible ? 'block' : 'none';
}

function toggleDebugOverlay(): void {
  setDebugOverlayVisible(!debugOverlayVisible);
}

function formatNumber(value: number): string {
  return Number.isFinite(value) ? value.toFixed(2) : 'n/a';
}

function formatVector(label: string, vector: { x: number; y: number; z: number }): string {
  return `${label}: ${formatNumber(vector.x)}, ${formatNumber(vector.y)}, ${formatNumber(vector.z)}`;
}

function updateDebugOverlayContent(state: DebugState): void {
  const content = document.getElementById('debug-overlay-content');
  if (!content) {
    return;
  }

  content.innerHTML = `
    <div class="debug-title">Debug Overlay</div>
    <div class="debug-row">${formatVector('Position', state.position)}</div>
    <div class="debug-row">${formatVector('Rotation', state.rotation)}</div>
    <div class="debug-row">${formatVector('Forward', state.forward)}</div>
    <div class="debug-row">${formatVector('Velocity', state.velocity)}</div>
    <div class="debug-row">Ground height: ${formatNumber(state.groundHeight)}</div>
    <div class="debug-row">Player height: ${formatNumber(state.playerHeight)}</div>
    <div class="debug-row">Health: ${state.health}/${state.maxHealth}</div>
    <div class="debug-row">Weapon: ${state.weapon}</div>
    <div class="debug-row">NPCs left: ${typeof state.remainingNpcs === 'number' ? Math.max(0, Math.floor(state.remainingNpcs)) : '--'}</div>
    <div class="debug-hint">Press ~ to hide/show</div>
  `;
}

function ensureDebugToggleListener(): void {
  if (debugOverlayInitialized) {
    return;
  }

  debugOverlayInitialized = true;
  window.addEventListener('keydown', (event) => {
    if (event.repeat) {
      return;
    }

    const key = event.key;
    if (event.code === 'Backquote' || key === '`' || key === '~') {
      toggleDebugOverlay();
    }
  });
}

function getWeaponViewmodelSvg(weaponName: string): string {
  switch (weaponName) {
    case 'Flintlock':
      return `<svg viewBox="0 0 160 110" aria-hidden="true">
        <path d="M24 41 H112 Q137 47 129 90 L108 95 Q108 59 84 58 H24Z" fill="#834627" stroke="#321e16" stroke-width="3"/>
        <path d="M67 54 Q77 85 99 55 M92 42 L103 23 L90 20" fill="none" stroke="#cb9947" stroke-width="5"/>
        <rect x="13" y="32" width="82" height="12" rx="3" fill="#9ea5aa" stroke="#333"/>
        <path d="M24 32 V49 M108 93 L132 87" stroke="#e2b75d" stroke-width="7"/>
      </svg>`;
    case 'Long Rifle':
      return `<svg viewBox="0 0 190 105" aria-hidden="true">
        <path d="M6 35 H130 V43 H6Z M20 35 V29 H24 V35 M104 35 V25 H111 V35" fill="#535f66" stroke="#1b2126" stroke-width="2"/>
        <path d="M32 43 H137 L177 59 V81 L125 55 H72Z" fill="#83482c" stroke="#311e14" stroke-width="3"/>
        <path d="M49 35 V49 M94 35 V54 M171 58 V80 M105 55 Q113 72 125 55" fill="none" stroke="#d6ac60" stroke-width="4"/>
      </svg>`;
    case 'Gun':
      return `<svg viewBox="0 0 160 110" aria-hidden="true">
        <rect x="38" y="34" width="96" height="18" rx="3" fill="#4b535e" stroke="#1e2228" stroke-width="3"/>
        <rect x="20" y="38" width="22" height="10" rx="2" fill="#2e343c"/>
        <polygon points="88,52 114,52 106,96 80,96" fill="#3a2c20" stroke="#1c150f" stroke-width="3"/>
        <rect x="64" y="52" width="18" height="14" rx="2" fill="#343a42"/>
      </svg>`;
    case 'Musket':
      return `<svg viewBox="0 0 180 110" aria-hidden="true">
        <rect x="14" y="38" width="120" height="12" rx="2" fill="#6b727d" stroke="#22262c" stroke-width="2.5"/>
        <polygon points="90,48 164,62 158,82 86,58" fill="#6e4524" stroke="#2b190b" stroke-width="3"/>
        <rect x="108" y="32" width="10" height="12" rx="1" fill="#d4a759"/>
      </svg>`;
    case 'Bow':
      return `<svg viewBox="0 0 140 160" aria-hidden="true">
        <path d="M 88 12 Q 26 80 88 148" fill="none" stroke="#8a5a2b" stroke-width="9" stroke-linecap="round"/>
        <line x1="88" y1="14" x2="88" y2="146" stroke="#e8dcc4" stroke-width="2"/>
        <line x1="34" y1="80" x2="112" y2="80" stroke="#d4b483" stroke-width="3.5"/>
        <polygon points="24,80 38,73 38,87" fill="#c7d0d9"/>
      </svg>`;
    case 'Mizrak':
    case 'Teber':
      return `<svg viewBox="0 0 140 160" aria-hidden="true">
        <g transform="rotate(16 70 90)" stroke="#302219" stroke-width="2">
          <rect x="65" y="42" width="10" height="140" fill="#874824"/>
          <path fill="#c3cfda" d="${weaponName === 'Mizrak'
            ? 'M70 2 L83 40 L75 54 H65 L57 40 Z'
            : 'M25 11 Q42 30 92 29 L103 40 L75 45 Q43 50 30 81 Q10 52 25 11 Z'}"/>
          <path d="M65 58h10 M65 64h10 M65 70h10" stroke="#ecc078" stroke-width="4"/>
        </g></svg>`;
    case 'Sword':
    default:
      return `<svg viewBox="0 0 140 160" aria-hidden="true">
        <path d="M 108 14 Q 68 58 64 112 L 78 114 Q 84 66 118 22 Z" fill="#cfd8e3" stroke="#39414a" stroke-width="2.5"/>
        <rect x="46" y="108" width="48" height="10" rx="4" fill="#d4a759" stroke="#5c4114" stroke-width="2"/>
        <rect x="63" y="118" width="14" height="30" rx="3" fill="#5c3317" stroke="#2a1507" stroke-width="2"/>
        <circle cx="70" cy="150" r="7" fill="#d4a759" stroke="#5c4114" stroke-width="2"/>
      </svg>`;
  }
}

let activePlayer: Player | undefined;
function handleTrainingKey(event: KeyboardEvent) {
  const player = activePlayer;
  if (!player || event.repeat || event.ctrlKey || event.altKey || event.metaKey ||
      isGameplayPaused() || isDeathScreenVisible() || !player.isAlive() ||
      (event.target instanceof HTMLElement && event.target.matches('input, textarea, [contenteditable]'))) return;
  switch (event.key) {
    case '5': player.equipWeapon(5); break;
    case '6': player.equipWeapon(6); break;
    case '9': player.equipWeapon(9); break;
    case '0': player.equipWeapon(0); break;
    case '7': player.skills.train('assault'); break;
    case '8': player.skills.train('guard'); break;
    default: return;
  }
  updateBattleHUD(player);
}

export function createBattleHUD() {
  if (document.getElementById('battle-hud')) {
    ensureDebugToggleListener();
    ensureDebugOverlay();
    return; // HUD already exists
  }

  const hud = document.createElement('div');
  window.addEventListener('keydown', handleTrainingKey);
  hud.id = 'battle-hud';
  hud.innerHTML = `
    <div id="battle-hud-content">
      <div class="hud-special">[5] Mizrak | [6] Teber</div>
      <div class="hud-special">[9] Flintlock | [0] Long Rifle</div>
      <div id="hud-training" class="hud-special" style="white-space:pre-line"></div>
      <div class="hud-row">
        <span class="hud-label">Weapon:</span>
        <span class="hud-value" id="hud-weapon">Sword</span>
      </div>
      <div class="hud-special" id="hud-weapon-special">Lifesteal &middot; +15 HP on kill</div>
      <div class="hud-row">
        <span class="hud-label">Health:</span>
        <span class="hud-value" id="hud-health">100/100</span>
      </div>
      <div class="hud-row">
        <span class="hud-label">NPCs left:</span>
        <span class="hud-value" id="hud-npcs">--</span>
      </div>
      <div class="hud-row">
        <span class="hud-label">Dash:</span>
        <span class="hud-dashes" id="hud-dashes" aria-label="Dash charges">
          <span class="hud-dash-pip ready"></span>
          <span class="hud-dash-pip ready"></span>
        </span>
      </div>
      <div class="hud-meter-wrap" id="hud-weapon-meter-wrap" style="display:none;">
        <span class="hud-meter-label" id="hud-weapon-meter-label">Heat</span>
        <div class="hud-meter-track">
          <div class="hud-meter-fill" id="hud-weapon-meter-fill"></div>
        </div>
      </div>
      <div class="hud-hint">ESC Pause &middot; 1-4 Weapons</div>
    </div>
  `;
  document.body.appendChild(hud);
  ensureDebugToggleListener();
  ensureDebugOverlay();

  if (!document.getElementById('battle-crosshair')) {
    const crosshair = document.createElement('div');
    crosshair.id = 'battle-crosshair';
    document.body.appendChild(crosshair);
  }

  if (!document.getElementById('hud-bow-charge')) {
    const bowCharge = document.createElement('div');
    bowCharge.id = 'hud-bow-charge';
    bowCharge.innerHTML = `<div id="hud-bow-charge-fill"></div>`;
    document.body.appendChild(bowCharge);
  }

  if (!document.getElementById('hud-enemy-compass')) {
    const compass = document.createElement('div');
    compass.id = 'hud-enemy-compass';
    compass.style.display = 'none';
    compass.innerHTML = `<span id="hud-compass-arrow">▲</span><span id="hud-compass-dist">--</span>`;
    document.body.appendChild(compass);
  }

  if (!document.getElementById('hud-weapon-viewmodel')) {
    const vm = document.createElement('div');
    vm.id = 'hud-weapon-viewmodel';
    vm.innerHTML = getWeaponViewmodelSvg('Sword');
    lastViewmodelWeapon = 'Sword';
    document.body.appendChild(vm);
  }
}

export function removeBattleHUD() {
  window.removeEventListener('keydown', handleTrainingKey);
  activePlayer = undefined;
  const hud = document.getElementById('battle-hud');
  if (hud) {
    hud.remove();
  }

  const crosshair = document.getElementById('battle-crosshair');
  if (crosshair) {
    crosshair.remove();
  }

  document.getElementById('hud-bow-charge')?.remove();
  document.getElementById('hud-enemy-compass')?.remove();
  document.getElementById('hud-weapon-viewmodel')?.remove();
  lastViewmodelWeapon = '';
  lastBowChargeFull = false;
  lastGunOverheated = false;
  clearCombatFeedbackOverlays();

  setDebugOverlayVisible(false);
}

export function updateBattleHUD(player: Player, remainingNpcs?: number) {
  activePlayer = player;
  const training = document.getElementById('hud-training');
  if (training && player.skills) {
    const { xp, points, assault, guard } = player.skills;
    const summary = assault + guard === 4 ? 'Mastered' : `${points} pts`;
    const lines = [`Lv ${player.skills.level} | ${xp % 100}/100 XP | ${summary}`];
    if (points && assault < 2) lines.push(assault ? '[7] Assault II | 2.5x headshots' : '[7] Assault I | +20% melee');
    if (points && guard < 2) lines.push(guard ? '[8] Guard II | +5 HP per kill' : '[8] Guard I | -15% damage taken');
    const label = lines.join('\n');
    if (training.textContent !== label) training.textContent = label;
  }
  const weaponEl = document.getElementById('hud-weapon');
  const healthEl = document.getElementById('hud-health');
  const npcCountEl = document.getElementById('hud-npcs');
  const weaponName = player.getEquippedWeaponName();

  if (weaponEl) {
    weaponEl.textContent = weaponName;
  }

  const specialEl = document.getElementById('hud-weapon-special');
  if (specialEl) {
    const info = getWeaponSpecialInfo(weaponName);
    specialEl.textContent = `${info.label} \u00b7 ${info.description}`;
  }

  const vm = document.getElementById('hud-weapon-viewmodel');
  if (vm && lastViewmodelWeapon !== weaponName) {
    vm.innerHTML = getWeaponViewmodelSvg(weaponName);
    lastViewmodelWeapon = weaponName;
  }

  if (healthEl) {
    const health = player.getHealth();
    const maxHealth = typeof (player as any).getMaxHealth === 'function' ? (player as any).getMaxHealth() : 100;

    // Remove all status classes
    healthEl.classList.remove('critical', 'warning');

    // Add status class based on health
    if (health <= 25) {
      healthEl.classList.add('critical');
    } else if (health <= 50) {
      healthEl.classList.add('warning');
    }

    healthEl.textContent = `${health}/${maxHealth}`;
  }

  if (npcCountEl && typeof remainingNpcs === 'number' && Number.isFinite(remainingNpcs)) {
    npcCountEl.textContent = `${Math.max(0, Math.floor(remainingNpcs))}`;
  }

  // Update dash pips when cameraController exposes dash state
  const dashWrap = document.getElementById('hud-dashes');
  const camCtrl = typeof (player as any).getCameraController === 'function' ? (player as any).getCameraController() : undefined;
  if (dashWrap && camCtrl && typeof camCtrl.getDashCharges === 'function') {
    const charges = camCtrl.getDashCharges();
    const maxCharges = typeof camCtrl.getMaxDashCharges === 'function' ? camCtrl.getMaxDashCharges() : 2;
    const pips = dashWrap.querySelectorAll('.hud-dash-pip');
    if (pips.length !== maxCharges) {
      dashWrap.innerHTML = '';
      for (let i = 0; i < maxCharges; i++) {
        const pip = document.createElement('span');
        pip.className = i < charges ? 'hud-dash-pip ready' : 'hud-dash-pip';
        dashWrap.appendChild(pip);
      }
    } else {
      pips.forEach((pip, idx) => {
        pip.classList.toggle('ready', idx < charges);
      });
    }
  }

  // Update Gun heat meter
  const meterWrap = document.getElementById('hud-weapon-meter-wrap');
  const meterFill = document.getElementById('hud-weapon-meter-fill');
  const meterLabel = document.getElementById('hud-weapon-meter-label');
  const equipped = typeof (player as any).getEquippedWeapon === 'function' ? (player as any).getEquippedWeapon() : undefined;
  if (meterWrap && meterFill && meterLabel) {
    if (equipped instanceof Gun && equipped.getName() === 'Gun') {
      const heat = equipped.getHeat();
      const overheated = equipped.isOverheated();
      if (overheated && !lastGunOverheated) {
        flashScreenVfx('overheat', 500);
      }
      lastGunOverheated = overheated;
      meterWrap.style.display = heat > 1 || overheated ? 'flex' : 'none';
      meterFill.style.width = `${Math.min(100, Math.max(0, heat)).toFixed(0)}%`;
      meterFill.classList.toggle('overheated', overheated);
      meterLabel.textContent = overheated ? 'OVERHEAT' : 'Heat';
    } else {
      meterWrap.style.display = 'none';
      lastGunOverheated = false;
    }
  }

  // Update Bow charge bar under crosshair
  const bowChargeEl = document.getElementById('hud-bow-charge');
  const bowChargeFill = document.getElementById('hud-bow-charge-fill');
  if (bowChargeEl && bowChargeFill) {
    const charging = typeof (player as any).isBowCharging === 'function' && (player as any).isBowCharging();
    if (charging) {
      const ratio = typeof (player as any).getBowChargeRatio === 'function' ? (player as any).getBowChargeRatio() : 0;
      bowChargeEl.classList.add('visible');
      bowChargeFill.style.width = `${Math.round(ratio * 100)}%`;
      bowChargeFill.classList.toggle('full', ratio >= 0.95);
      if (ratio >= 0.95 && !lastBowChargeFull) {
        flashScreenVfx('chargeFull', 220);
      }
      lastBowChargeFull = ratio >= 0.95;
    } else {
      lastBowChargeFull = false;
      bowChargeEl.classList.remove('visible');
      bowChargeFill.style.width = '0%';
      bowChargeFill.classList.remove('full');
    }
  }

  updateDebugOverlayContent({
    ...player.getDebugState(),
    remainingNpcs,
  });
}

/**
 * Update the subtle top-center enemy compass pointing toward the nearest
 * living hostile NPC so players never play hide-and-seek on large maps.
 */
export function updateEnemyCompass(playerEntity: Entity | null | undefined, npcs: npc[]): void {
  if (typeof document === 'undefined') return;
  const compass = document.getElementById('hud-enemy-compass');
  if (!compass) return;

  if (!playerEntity) {
    compass.style.display = 'none';
    return;
  }

  const pPos = playerEntity.getPosition();
  let nearest: npc | null = null;
  let nearestDist = Number.POSITIVE_INFINITY;

  for (const candidate of npcs) {
    if (!candidate || !candidate.isAlive() || candidate.getTeam() !== 'foe') continue;
    const pos = candidate.getEntity().getPosition();
    const d = Math.hypot(pos.x - pPos.x, pos.z - pPos.z);
    if (d < nearestDist) {
      nearestDist = d;
      nearest = candidate;
    }
  }

  if (!nearest) {
    compass.style.display = 'none';
    return;
  }

  const tPos = nearest.getEntity().getPosition();
  const dx = tPos.x - pPos.x;
  const dz = tPos.z - pPos.z;
  const len = Math.max(0.0001, Math.hypot(dx, dz));
  const fwd = playerEntity.forward;
  const right = playerEntity.right;
  const fwdLen = Math.hypot(fwd.x, fwd.z);
  const fwdX = fwdLen > 0.0001 ? fwd.x / fwdLen : fwd.x;
  const fwdZ = fwdLen > 0.0001 ? fwd.z / fwdLen : fwd.z;
  const rightLen = Math.hypot(right.x, right.z);
  const rightX = rightLen > 0.0001 ? right.x / rightLen : right.x;
  const rightZ = rightLen > 0.0001 ? right.z / rightLen : right.z;
  const fwdDot = (dx / len) * fwdX + (dz / len) * fwdZ;
  const rightDot = (dx / len) * rightX + (dz / len) * rightZ;
  const angleDeg = (Math.atan2(rightDot, fwdDot) * 180) / Math.PI;

  const arrowEl = document.getElementById('hud-compass-arrow');
  const distEl = document.getElementById('hud-compass-dist');
  compass.style.display = 'flex';
  if (arrowEl) {
    arrowEl.style.transform = `rotate(${angleDeg.toFixed(1)}deg)`;
  }
  if (distEl) {
    distEl.textContent = `${Math.round(nearestDist)}m`;
  }
}
