import { AppBase, Entity, Vec3 } from 'playcanvas';
import { registerSceneCleanup } from './sceneCleanup';

/**
 * Shared straight/gravity-arced projectile flight for the player bow and
 * enemy ranged troops.
 *
 * Replaces the per-troop `window.setInterval` copies that:
 *   - flew in a straight line from a stale, click-time origin,
 *   - only checked distance to one pre-selected target,
 *   - never raycast against terrain/walls (shots through cover), and
 *   - kept running during the death quiz / after scene changes.
 *
 * Flight rules:
 *   - Velocity integrates gravity each tick; travelled distance is the
 *     accumulated path length, not a projection from the origin.
 *   - Each tick raycasts the segment just travelled against the rigidbody
 *     system. A hit on anything that is not a target (or an ignored
 *     entity such as the shooter) blocks the projectile — no wall shots.
 *     If no rigidbody raycast is available, falls back to a hit-radius
 *     distance check against the supplied targets.
 *   - While an endgame screen (death/victory/end-game) is visible the
 *     projectile freezes in place instead of flying/damaging.
 *   - All timers are cleared on expiry, on hit, and via scene cleanup.
 */

export interface ProjectileTarget {
  entity: Entity;
  /** NPC hitbox radius; defaults to 1.0 when omitted. */
  hitRadius?: number;
  /** Called (once) when the projectile hits this target; close over damage. */
  onHit?: () => void;
}

export interface SpawnProjectileOptions {
  name: string;
  origin: Vec3;
  direction: Vec3;
  speed: number;
  maxRange: number;
  /** Units/sec^2 of downward acceleration. 0 = flat flight. */
  gravity?: number;
  targets: ProjectileTarget[];
  /** Entities the occlusion raycast must ignore (e.g. the shooter). */
  ignoreEntities?: Entity[];
  /** Tracer render type: 'cylinder' for arrows, 'box' for bullets. */
  tracerType?: 'cylinder' | 'box';
  tracerScale?: [number, number, number];
  tickMs?: number;
}

export function isEndGameScreenUp(): boolean {
  if (typeof (globalThis as any).__isDeathScreenVisible === 'function') {
    try {
      if ((globalThis as any).__isDeathScreenVisible()) return true;
    } catch {
      // fall through to the DOM check
    }
  }
  if (typeof document !== 'undefined') {
    return ['death-screen', 'victory-screen', 'end-game-screen', 'pause-menu'].some(
      (id) => document.getElementById(id) !== null,
    );
  }
  return false;
}

function isEntityOrDescendantOf(entity: Entity | null | undefined, root: Entity): boolean {
  let current: Entity | null = entity ?? null;
  while (current) {
    if (current === root) return true;
    current = (current.parent as Entity | null) ?? null;
  }
  return false;
}

function findTargetForHit(hitEntity: Entity | null | undefined, targets: ProjectileTarget[]): ProjectileTarget | undefined {
  if (!hitEntity) return undefined;
  return targets.find((t) => isEntityOrDescendantOf(hitEntity, t.entity));
}

export function spawnProjectile(app: AppBase, opts: SpawnProjectileOptions): { entity: Entity; destroy: () => void } | null {
  if (!app?.root) return null;

  const velocity = opts.direction.clone();
  if (velocity.lengthSq() <= 0.0001) velocity.set(0, 0, -1);
  velocity.normalize().mulScalar(Math.max(0.001, opts.speed));
  const gravity = opts.gravity ?? 0;
  const maxRange = Math.max(1, opts.maxRange);
  const tickMs = Math.max(1, opts.tickMs ?? 16);
  const [tx, ty, tz] = opts.tracerScale ?? (opts.tracerType === 'cylinder' ? [0.03, 0.03, 0.9] : [0.06, 0.06, 0.6]);

  const projectile = new Entity(opts.name);
  projectile.setPosition(opts.origin.clone());
  projectile.lookAt(opts.origin.clone().add(velocity));

  const tracer = new Entity(`${opts.name} tracer`);
  tracer.addComponent('render', { type: opts.tracerType ?? 'box' } as any);
  tracer.setLocalScale(tx, ty, tz);
  projectile.addChild(tracer);
  app.root.addChild(projectile);

  const rigidbodySystem = (app.systems as any)?.rigidbody as {
    raycastFirst?: (start: Vec3, end: Vec3) => { entity?: Entity | null; point?: Vec3 } | null;
  } | undefined;

  let travelled = 0;
  let finished = false;
  let intervalId: number | undefined;
  let timeoutId: number | undefined;

  const destroy = () => {
    if (finished) return;
    finished = true;
    if (intervalId !== undefined) window.clearInterval(intervalId);
    if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    try {
      projectile.destroy();
    } catch {
      // Already destroyed by scene teardown.
    }
  };

  // Scene changes must not leave a live interval over destroyed entities.
  try {
    registerSceneCleanup(app, destroy);
  } catch {
    // registerSceneCleanup is best-effort; the max-life timeout still ends flight.
  }

  intervalId = window.setInterval(() => {
    if (finished) return;
    if (!projectile.parent) {
      destroy();
      return;
    }
    // Pause (don't advance, don't expire) while an endgame screen is up.
    if (isEndGameScreenUp()) return;

    const dt = tickMs / 1000;
    velocity.y -= gravity * dt;
    const prevPos = projectile.getPosition().clone();
    const step = velocity.clone().mulScalar(dt);
    const newPos = prevPos.clone().add(step);
    travelled += step.length();
    projectile.setPosition(newPos);
    if (velocity.lengthSq() > 0.0001) {
      projectile.lookAt(newPos.clone().add(velocity));
    }

    // Occlusion: raycast the segment just travelled. A non-target hit
    // (terrain, wall, prop, shooter) blocks the projectile.
    if (rigidbodySystem && typeof rigidbodySystem.raycastFirst === 'function') {
      const hit = rigidbodySystem.raycastFirst(prevPos, newPos);
      if (hit?.entity) {
        const target = findTargetForHit(hit.entity, opts.targets);
        if (target) {
          target.onHit?.();
          destroy();
          return;
        }
        const ignored = (opts.ignoreEntities ?? []).some((e) => isEntityOrDescendantOf(hit.entity ?? null, e));
        if (!ignored) {
          destroy();
          return;
        }
      }
    }

    // Radius fallback (also used when no raycast hit the target's body).
    for (const target of opts.targets) {
      if (!target.entity.parent) continue;
      const targetPos = target.entity.getPosition();
      const dx = targetPos.x - newPos.x;
      const dy = targetPos.y - newPos.y;
      const dz = targetPos.z - newPos.z;
      if (Math.sqrt(dx * dx + dy * dy + dz * dz) <= Math.max(1.0, target.hitRadius ?? 1.0)) {
        target.onHit?.();
        destroy();
        return;
      }
    }

    if (travelled >= maxRange) {
      destroy();
    }
  }, tickMs);

  const maxLifeMs = Math.max(2, maxRange / Math.max(0.001, opts.speed) + 0.5) * 1000;
  timeoutId = window.setTimeout(destroy, maxLifeMs);

  return { entity: projectile, destroy };
}
