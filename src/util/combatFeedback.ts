/**
 * Visual & physical combat feedback helpers:
 *   - Crosshair hit flash (gold/red pulse for ~110ms)
 *   - NPC emissive hit flash (brief white/red material flash)
 *   - Floating damage / heal numbers near center screen
 *   - Horizontal knockback impulse on hit NPCs
 *   - Player damage red vignette + directional attacker indicator
 */
import { AppBase, Color, Entity, StandardMaterial, Vec3 } from 'playcanvas';
import type { npc } from '../world/npc/npc';
import { isEndGameScreenUp } from './projectile';
import { registerSceneCleanup } from './sceneCleanup';
import { clearScreenVfxOverlays, spawnImpactBurst } from './vfx';

let crosshairTimer: number | undefined;
let vignetteTimer: number | undefined;
let directionTimer: number | undefined;
const activeBurnTimers = new WeakMap<npc, number>();

/** Flash the battle crosshair gold (hit), crimson (kill/bonus), or bright cyan-gold (headshot). */
export function flashCrosshairHit(isSpecial = false, isHeadshot = false): void {
  if (typeof document === 'undefined') return;
  const crosshair = document.getElementById('battle-crosshair');
  if (!crosshair) return;

  crosshair.classList.remove('hit-flash', 'hit-kill', 'hit-headshot');
  // Force reflow so rapid hits restart the pulse cleanly.
  void crosshair.offsetWidth;
  crosshair.classList.add(isHeadshot ? 'hit-headshot' : isSpecial ? 'hit-kill' : 'hit-flash');

  if (crosshairTimer !== undefined) {
    window.clearTimeout(crosshairTimer);
  }
  crosshairTimer = window.setTimeout(() => {
    crosshair.classList.remove('hit-flash', 'hit-kill', 'hit-headshot');
    crosshairTimer = undefined;
  }, isHeadshot ? 160 : 115);
}

interface MaterialEmissiveState {
  baseColor: Color;
  baseIntensity: number;
  stack: Array<{ token: object; color: [number, number, number]; intensity: number }>;
}

const materialEmissiveStates = new WeakMap<StandardMaterial, MaterialEmissiveState>();

/**
 * Push a temporary emissive override onto a StandardMaterial and return a
 * release function. Stacking via a WeakMap prevents overlapping hit-flashes
 * and NPC melee windup telegraphs from restoring each other's tint forever.
 */
export function pushMaterialEmissiveOverride(
  mat: StandardMaterial,
  rgb: [number, number, number],
  minIntensity: number,
): () => void {
  let state = materialEmissiveStates.get(mat);
  if (!state) {
    state = {
      baseColor: mat.emissive.clone(),
      baseIntensity: mat.emissiveIntensity,
      stack: [],
    };
    materialEmissiveStates.set(mat, state);
  }
  const intensity = Math.max(state.baseIntensity, minIntensity);
  const token = {};
  state.stack.push({ token, color: rgb, intensity });
  mat.emissive.set(rgb[0], rgb[1], rgb[2]);
  mat.emissiveIntensity = intensity;
  mat.update();

  let released = false;
  return () => {
    if (released) return;
    released = true;
    const current = materialEmissiveStates.get(mat);
    if (!current) return;
    const idx = current.stack.findIndex((entry) => entry.token === token);
    if (idx !== -1) {
      current.stack.splice(idx, 1);
    }
    try {
      if (current.stack.length === 0) {
        mat.emissive.copy(current.baseColor);
        mat.emissiveIntensity = current.baseIntensity;
        materialEmissiveStates.delete(mat);
      } else {
        const top = current.stack[current.stack.length - 1];
        mat.emissive.set(top.color[0], top.color[1], top.color[2]);
        mat.emissiveIntensity = top.intensity;
      }
      mat.update();
    } catch {
      // Material or entity may already be destroyed.
    }
  };
}

interface EntityMaterialCloneState {
  byOriginal: Map<StandardMaterial, StandardMaterial>;
  owned: Set<StandardMaterial>;
}

const entityMaterialClones = new WeakMap<Entity, EntityMaterialCloneState>();

/**
 * Return unique StandardMaterial instances belonging to `entity` (cloning any
 * shared GLB asset materials once per root entity). PlayCanvas container
 * instantiation shares one material instance across every copy of a model, so
 * mutating `mi.material` directly causes hitting or winding up one enemy to
 * light up every enemy sharing that GLB.
 */
export function getOrCloneEntityStandardMaterials(entity: Entity | null | undefined): StandardMaterial[] {
  if (!entity) return [];

  let cloneState = entityMaterialClones.get(entity);
  if (!cloneState) {
    cloneState = {
      byOriginal: new Map(),
      owned: new Set(),
    };
    entityMaterialClones.set(entity, cloneState);

    if (typeof entity.once === 'function') {
      const stateRef = cloneState;
      entity.once('destroy', () => {
        for (const cloned of stateRef.owned) {
          materialEmissiveStates.delete(cloned);
          try {
            if (typeof cloned.destroy === 'function') {
              cloned.destroy();
            }
          } catch {
            // Material may already be destroyed by engine teardown.
          }
        }
        stateRef.owned.clear();
        stateRef.byOriginal.clear();
        entityMaterialClones.delete(entity);
      });
    }
  }

  const result = new Set<StandardMaterial>();
  const visit = (node: Entity) => {
    const renderLike = node as unknown as {
      render?: { meshInstances?: Array<{ material?: unknown }> };
      model?: { meshInstances?: Array<{ material?: unknown }> };
    };
    const meshInstances = renderLike.render?.meshInstances ?? renderLike.model?.meshInstances;
    if (Array.isArray(meshInstances)) {
      for (const mi of meshInstances) {
        const mat = mi?.material;
        if (!mat || !(mat instanceof StandardMaterial)) continue;

        if (cloneState.owned.has(mat)) {
          result.add(mat);
          continue;
        }

        let uniqueMat = cloneState.byOriginal.get(mat);
        if (!uniqueMat) {
          if (typeof mat.clone === 'function') {
            uniqueMat = mat.clone() as StandardMaterial;
            cloneState.byOriginal.set(mat, uniqueMat);
            cloneState.owned.add(uniqueMat);
          } else {
            uniqueMat = mat;
          }
        }
        if (mi.material !== uniqueMat) {
          mi.material = uniqueMat;
        }
        result.add(uniqueMat);
      }
    }
    for (const child of (node.children as Entity[]) ?? []) {
      visit(child);
    }
  };

  visit(entity);
  return Array.from(result);
}

/** Briefly tint an NPC entity's StandardMaterials emissive red/white on hit. */
export function flashNpcHit(entity: Entity | null | undefined, durationMs = 110): void {
  if (!entity) return;

  const releases: Array<() => void> = [];
  try {
    const materials = getOrCloneEntityStandardMaterials(entity);
    for (const mat of materials) {
      releases.push(pushMaterialEmissiveOverride(mat, [1, 0.25, 0.2], 1.4));
    }
  } catch {
    for (const release of releases) release();
    return;
  }

  if (releases.length === 0) return;
  if (typeof window === 'undefined') {
    for (const release of releases) release();
    return;
  }

  window.setTimeout(() => {
    for (const release of releases) release();
  }, durationMs);
}

/** Spawn a lightweight floating damage, headshot, burn, special, or heal indicator near screen center. */
export function spawnFloatingCombatText(
  text: string,
  kind: 'damage' | 'bonus' | 'headshot' | 'burn' | 'special' | 'heal' = 'damage',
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
  const fwdLen = Math.hypot(playerForward.x, playerForward.z);
  const fwdX = fwdLen > 0.0001 ? playerForward.x / fwdLen : playerForward.x;
  const fwdZ = fwdLen > 0.0001 ? playerForward.z / fwdLen : playerForward.z;
  const rightLen = Math.hypot(playerRight.x, playerRight.z);
  const rightX = rightLen > 0.0001 ? playerRight.x / rightLen : playerRight.x;
  const rightZ = rightLen > 0.0001 ? playerRight.z / rightLen : playerRight.z;
  const fwdDot = nx * fwdX + nz * fwdZ;
  const rightDot = nx * rightX + nz * rightZ;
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
  clearScreenVfxOverlays();
}

export interface NpcBurnOptions {
  tickDamage: number;
  ticks: number;
  intervalMs: number;
  onTick?: (target: npc, damage: number, killed: boolean) => void;
}

/**
 * Ignite an NPC with a non-stacking damage-over-time burn effect (used by the
 * Bow's charged Fire Pierce arrows). Re-applying refreshes the burn duration
 * rather than stacking overlapping intervals. Cleans up on kill or scene exit.
 */
export function applyNpcBurn(
  app: AppBase | undefined,
  target: npc | null | undefined,
  opts: NpcBurnOptions,
): void {
  if (!target || !target.isAlive() || typeof window === 'undefined') return;
  const tickDamage = Math.max(1, Math.round(opts.tickDamage));
  const totalTicks = Math.max(1, Math.floor(opts.ticks));
  const intervalMs = Math.max(50, opts.intervalMs);

  const prevTimer = activeBurnTimers.get(target);
  if (prevTimer !== undefined) {
    window.clearInterval(prevTimer);
    activeBurnTimers.delete(target);
  }

  let remainingTicks = totalTicks;
  let timerId = 0;

  const stop = () => {
    window.clearInterval(timerId);
    if (activeBurnTimers.get(target) === timerId) {
      activeBurnTimers.delete(target);
    }
  };

  timerId = window.setInterval(() => {
    if (!target.isAlive() || !target.getEntity()?.parent) {
      stop();
      return;
    }
    if (isEndGameScreenUp()) {
      return;
    }
    remainingTicks -= 1;
    const killed = target.takeDamage(tickDamage);
    try {
      if (app?.root) {
        const pos = target.getEntity().getPosition();
        spawnImpactBurst(app, new Vec3(pos.x, pos.y + 1.0, pos.z), {
          color: [1.0, 0.48, 0.12],
          secondaryColor: [1.0, 0.2, 0.05],
          scale: killed ? 1.15 : 0.65,
          sparkCount: killed ? 8 : 4,
          durationSeconds: 0.28,
        });
      }
    } catch {
      // Headless-safe.
    }
    spawnFloatingCombatText(`-${tickDamage}`, 'burn');
    opts.onTick?.(target, tickDamage, killed);
    if (killed || remainingTicks <= 0) {
      stop();
    }
  }, intervalMs);

  activeBurnTimers.set(target, timerId);
  if (app) {
    try {
      registerSceneCleanup(app, stop);
    } catch {
      // registerSceneCleanup is best-effort.
    }
  }
}
