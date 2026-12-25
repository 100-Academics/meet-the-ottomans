import { isDeathScreenVisible } from '../world/scenes/deathScreen';
import { isGameplayPaused } from './pointerLock';
import type { Entity } from 'playcanvas';
import { Player } from '../player/player';
import { Gun } from '../player/weapon/gun';
import { getWeaponSpecialInfo } from '../player/weapon/weaponLoadout';
import { getWeaponViewmodelSvg } from '../player/weapon/weaponViewmodels';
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
let lastViewmodelKey = '';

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

let activePlayer: Player | undefined;
function handleTrainingKey(event: KeyboardEvent) {
  const player = activePlayer;
  if (!player || event.repeat || event.ctrlKey || event.altKey || event.metaKey ||
      isGameplayPaused() || isDeathScreenVisible() || !player.isAlive() ||
      (event.target instanceof HTMLElement && event.target.matches('input, textarea, [contenteditable]'))) return;
  switch (event.key) {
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
      <div class="hud-special" id="hud-alt" style="display:none"></div>
      <div class="hud-special" id="hud-sidearm-hint">[9] Flintlock | [0] Long Rifle</div>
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
    vm.innerHTML = getWeaponViewmodelSvg('sword');
    lastViewmodelKey = 'sword';
    document.body.appendChild(vm);
  }

  if (!document.getElementById('hud-scope-overlay')) {
    const scope = document.createElement('div');
    scope.id = 'hud-scope-overlay';
    scope.setAttribute('aria-hidden', 'true');
    scope.innerHTML = `<div class="scope-ring"><span class="scope-line scope-line--h"></span><span class="scope-line scope-line--v"></span><span class="scope-dot"></span></div>`;
    document.body.appendChild(scope);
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
  document.getElementById('hud-scope-overlay')?.remove();
  lastViewmodelKey = '';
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
  const equipped = typeof (player as any).getEquippedWeapon === 'function' ? (player as any).getEquippedWeapon() : undefined;
  const weaponArchetype = typeof equipped?.getArchetype === 'function' ? equipped.getArchetype() : weaponName;
  const viewmodelKey = typeof equipped?.getViewmodelId === 'function' ? equipped.getViewmodelId() : weaponName;

  const alt = document.getElementById('hud-alt');
  if (alt) {
    const altLabel = typeof (player as any).getAltFireLabel === 'function' ? (player as any).getAltFireLabel() : null;
    if (altLabel) {
      const left = Math.ceil((player as any).getAltCooldown?.() ?? 0);
      alt.style.display = '';
      alt.textContent = altLabel === 'Scope'
        ? `Hold RMB | Scope${(player as any).isScoped?.() ? ' (ACTIVE)' : ''}`
        : `RMB | ${altLabel}${left ? ` (${left}s)` : ''}`;
    } else {
      alt.style.display = 'none';
      alt.textContent = '';
    }
  }

  const sidearmHint = document.getElementById('hud-sidearm-hint');
  if (sidearmHint) {
    const canCheckSlot = typeof (player as any).isWeaponSlotAvailable === 'function';
    const has9 = canCheckSlot ? (player as any).isWeaponSlotAvailable(9) : true;
    const has0 = canCheckSlot ? (player as any).isWeaponSlotAvailable(0) : true;
    const parts: string[] = [];
    if (has9) {
      const name9 = typeof (player as any).getWeaponSlotName === 'function' ? (player as any).getWeaponSlotName(9) : 'Flintlock';
      parts.push(`[9] ${name9}`);
    }
    if (has0) {
      const name0 = typeof (player as any).getWeaponSlotName === 'function' ? (player as any).getWeaponSlotName(0) : 'Long Rifle';
      parts.push(`[0] ${name0}`);
    }
    if (parts.length > 0) {
      sidearmHint.style.display = '';
      sidearmHint.textContent = parts.join(' | ');
    } else {
      sidearmHint.style.display = 'none';
      sidearmHint.textContent = '';
    }
  }

  if (weaponEl) {
    weaponEl.textContent = weaponName;
  }

  const specialEl = document.getElementById('hud-weapon-special');
  if (specialEl) {
    const info = getWeaponSpecialInfo(weaponArchetype);
    specialEl.textContent = `${info.label} \u00b7 ${info.description}`;
  }

  const vm = document.getElementById('hud-weapon-viewmodel');
  const isScoped = typeof (player as any).isScoped === 'function' && (player as any).isScoped();
  if (vm) {
    if (lastViewmodelKey !== viewmodelKey) {
      vm.innerHTML = getWeaponViewmodelSvg(viewmodelKey);
      lastViewmodelKey = viewmodelKey;
    }
    vm.style.opacity = isScoped ? '0' : '';
  }

  const scopeOverlay = document.getElementById('hud-scope-overlay');
  if (scopeOverlay) {
    scopeOverlay.classList.toggle('active', isScoped);
    const scopeStyle = typeof (player as any).getScopeStyle === 'function' ? (player as any).getScopeStyle() : 'iron';
    scopeOverlay.setAttribute('data-scope-style', scopeStyle);
  }
  const crosshairEl = document.getElementById('battle-crosshair');
  if (crosshairEl) {
    crosshairEl.style.opacity = isScoped ? '0' : '';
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
  if (meterWrap && meterFill && meterLabel) {
    if (equipped instanceof Gun && equipped.getHeatPerShot() > 0) {
      const heat = equipped.getHeat();
      const overheated = equipped.isOverheated();
      const chain = equipped.getHeadshotChain();
      const chainMult = equipped.getHeadshotChainDamageMultiplier();
      if (overheated && !lastGunOverheated) {
        flashScreenVfx('overheat', 500);
      }
      lastGunOverheated = overheated;
      meterWrap.style.display = heat > 1 || overheated || chain > 0 ? 'flex' : 'none';
      meterFill.style.width = `${Math.min(100, Math.max(0, heat)).toFixed(0)}%`;
      meterFill.classList.toggle('overheated', overheated);
      meterLabel.textContent = overheated
        ? 'OVERHEAT'
        : chain > 0
          ? `Heat \u00b7 x${chainMult.toFixed(2)} (${chain})`
          : 'Heat';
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
