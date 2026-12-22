/**
 * Visual & physical combat feedback helpers:
 *   - Crosshair hit flash (gold/red pulse for ~110ms)
 *   - NPC emissive hit flash (brief white/red material flash)
 *   - Floating damage / heal numbers near center screen
 *   - Horizontal knockback impulse on hit NPCs
 *   - Player damage red vignette + directional attacker indicator
 */
import { Color, Entity, StandardMaterial, Vec3 } from 'playcanvas';
import type { npc } from '../world/npc/npc';

let crosshairTimer: number | undefined;
let vignetteTimer: number | undefined;
let directionTimer: number | undefined;

/** Flash the battle crosshair gold (hit) or crimson (kill/bonus) for ~110ms. */
export function flashCrosshairHit(isSpecial = false): void {
  if (typeof document === 'undefined') return;
  const crosshair = document.getElementById('battle-crosshair');
  if (!crosshair) return;

  crosshair.classList.remove('hit-flash', 'hit-kill');
  // Force reflow so rapid hits restart the pulse cleanly.
  void crosshair.offsetWidth;
  crosshair.classList.add(isSpecial ? 'hit-kill' : 'hit-flash');

  if (crosshairTimer !== undefined) {
    window.clearTimeout(crosshairTimer);
  }
  crosshairTimer = window.setTimeout(() => {
    crosshair.classList.remove('hit-flash', 'hit-kill');
    crosshairTimer = undefined;
  }, 115);
}

/** Briefly tint an NPC entity's StandardMaterials emissive red/white on hit. */
export function flashNpcHit(entity: Entity | null | undefined, durationMs = 110): void {
  if (!entity) return;

  const saved: Array<{ mat: StandardMaterial; prev: Color; prevIntensity: number }> = [];
  const visit = (node: Entity) => {
    const renderComp = (node as unknown as { render?: { meshInstances?: Array<{ material?: unknown }> } }).render;
    const meshInstances = renderComp?.meshInstances;
    if (Array.isArray(meshInstances)) {
      for (const mi of meshInstances) {
        const mat = mi?.material;
        if (mat && mat instanceof StandardMaterial) {
          saved.push({
            mat,
            prev: mat.emissive.clone(),
            prevIntensity: mat.emissiveIntensity,
          });
          mat.emissive.set(1, 0.25, 0.2);
          mat.emissiveIntensity = Math.max(mat.emissiveIntensity, 1.4);
          mat.update();
        }
      }
    }
    for (const child of (node.children as Entity[]) ?? []) {
      visit(child);
    }
  };

  try {
    visit(entity);
  } catch {
    return;
  }

  if (saved.length === 0) return;
  if (typeof window === 'undefined') return;

  window.setTimeout(() => {
    for (const entry of saved) {
      try {
        entry.mat.emissive.copy(entry.prev);
        entry.mat.emissiveIntensity = entry.prevIntensity;
        entry.mat.update();
      } catch {
        // Material or entity may already be destroyed.
      }
    }
  }, durationMs);
}

/** Spawn a lightweight floating damage or heal indicator near screen center. */
export function spawnFloatingCombatText(
  text: string,
  kind: 'damage' | 'bonus' | 'heal' = 'damage',
): void {
  if (typeof document === 'undefined' || !document.body) return;

  const el = document.createElement('div');
  el.className = `floating-combat-text floating-combat-text--${kind}`;
  el.textContent = text;

  // Slight horizontal jitter so multi-hit cleaves stay readable.
  const jitterX = (Math.random() - 0.5) * 64;
  const jitterY = (Math.random() - 0.5) * 20;
  el.style.setProperty('--fc-jitter-x', `${jitterX.toFixed(1)}px`);
  el.style.setProperty('--fc-jitter-y', `${jitterY.toFixed(1)}px`);

  document.body.appendChild(el);
  window.setTimeout(() => {
    el.remove();
  }, 650);
}

/** Push a living NPC horizontally away from an attacker position. */
export function applyNpcKnockback(target: npc, fromPos: Vec3, distance = 2.0): void {
  if (!target.isAlive() || !Number.isFinite(distance) || distance <= 0) return;
  const entity = target.getEntity();
  const pos = entity.getPosition();
  const dx = pos.x - fromPos.x;
  const dz = pos.z - fromPos.z;
  const len = Math.hypot(dx, dz);
  if (len <= 0.0001) return;

  entity.setPosition(
    pos.x + (dx / len) * distance,
    pos.y,
    pos.z + (dz / len) * distance,
  );
}

/**
 * Compute clockwise angle in degrees (0 = straight ahead, 90 = right, 180 = behind,
 * -90 = left) from the player's facing direction to a world-space attacker position.
 */
export function computeAttackerDirectionDeg(
  playerPos: Vec3,
  playerForward: Vec3,
  playerRight: Vec3,
  attackerPos: Vec3,
): number {
  const dx = attackerPos.x - playerPos.x;
  const dz = attackerPos.z - playerPos.z;
  const len = Math.hypot(dx, dz);
  if (len <= 0.0001) return 0;

  const nx = dx / len;
  const nz = dz / len;
  const fwdDot = nx * playerForward.x + nz * playerForward.z;
  const rightDot = nx * playerRight.x + nz * playerRight.z;
  return (Math.atan2(rightDot, fwdDot) * 180) / Math.PI;
}

/** Flash a red screen-edge vignette and optional directional hit indicator. */
export function flashPlayerDamage(directionDeg?: number): void {
  if (typeof document === 'undefined' || !document.body) return;

  let vignette = document.getElementById('damage-vignette');
  if (!vignette) {
    vignette = document.createElement('div');
    vignette.id = 'damage-vignette';
    document.body.appendChild(vignette);
  }
  vignette.classList.remove('active');
  void vignette.offsetWidth;
  vignette.classList.add('active');

  if (vignetteTimer !== undefined) {
    window.clearTimeout(vignetteTimer);
  }
  vignetteTimer = window.setTimeout(() => {
    vignette?.classList.remove('active');
    vignetteTimer = undefined;
  }, 280);

  if (typeof directionDeg === 'number' && Number.isFinite(directionDeg)) {
    let indicator = document.getElementById('damage-direction-indicator');
    if (!indicator) {
      indicator = document.createElement('div');
      indicator.id = 'damage-direction-indicator';
      document.body.appendChild(indicator);
    }
    indicator.style.transform = `translate(-50%, -50%) rotate(${directionDeg.toFixed(1)}deg)`;
    indicator.classList.remove('active');
    void indicator.offsetWidth;
    indicator.classList.add('active');

    if (directionTimer !== undefined) {
      window.clearTimeout(directionTimer);
    }
    directionTimer = window.setTimeout(() => {
      indicator?.classList.remove('active');
      directionTimer = undefined;
    }, 550);
  }
}

/** Trigger a brief CSS swing/recoil animation on the 2D HUD weapon viewmodel. */
export function triggerWeaponViewmodelAction(action: 'swing' | 'recoil' | 'release'): void {
  if (typeof document === 'undefined') return;
  const el = document.getElementById('hud-weapon-viewmodel');
  if (!el) return;
  el.classList.remove('weapon-anim-swing', 'weapon-anim-recoil', 'weapon-anim-release');
  void el.offsetWidth;
  el.classList.add(`weapon-anim-${action}`);
}

/** Remove transient combat feedback overlays (called on HUD teardown). */
export function clearCombatFeedbackOverlays(): void {
  if (typeof document === 'undefined') return;
  document.getElementById('damage-vignette')?.remove();
  document.getElementById('damage-direction-indicator')?.remove();
}
