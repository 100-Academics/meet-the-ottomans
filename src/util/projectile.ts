import { AppBase, Entity, StandardMaterial, Vec3 } from 'playcanvas';
import { measureEntityVerticalMetrics } from '../world/npc/npcProceduralAnim';
import { registerSceneCleanup } from './sceneCleanup';
import { createVfxMaterial, spawnImpactBurst, spawnMuzzleFlash } from './vfx';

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

export interface ProjectileHitControls {
  /** Expand the projectile's remaining hit budget mid-flight (e.g. headshot pierce). */
  setMinMaxHits: (minTotalHits: number) => void;
  /** Increase the projectile's current speed along its flight direction (units/sec). */
  addSpeed: (deltaSpeed: number) => void;
  /** Read the projectile's current speed (units/sec). */
  getSpeed: () => number;
}

export interface ProjectileTarget {
  entity: Entity;
  /** NPC hitbox radius; defaults to 1.0 when omitted. */
  hitRadius?: number;
  /** Called (once per target) when the projectile hits; receives world impact point and hit controls. */
  onHit?: (hitPoint: Vec3, controls: ProjectileHitControls) => void;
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
  /** Maximum distinct targets the projectile can strike before despawning (default 1; >1 pierces). */
  maxHits?: number;
  /** Entities the occlusion raycast must ignore (e.g. the shooter). */
  ignoreEntities?: Entity[];
  /** Tracer render type: 'cylinder' for arrows, 'box' for bullets. */
  tracerType?: 'cylinder' | 'box';
  tracerScale?: [number, number, number];
  /** Glowing emissive RGB color for the projectile tracer (0..1). */
  color?: [number, number, number];
  /** Emissive intensity for the projectile tracer. */
  emissiveIntensity?: number;
  /** Spawn a crisp muzzle flash burst at `origin` when the projectile fires. */
  muzzleFlash?: boolean;
  /** Color of impact sparks on hit/wall collision. */
  impactColor?: [number, number, number];
  /** Optional arrow fletching / glow tip for arrows. */
  arrowFletching?: boolean;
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

  const isArrow = (opts.tracerType ?? 'box') === 'cylinder';
  const tracerColor = opts.color ?? (isArrow ? [1.0, 0.84, 0.42] : [1.0, 0.58, 0.18]);
  const tracerMat: StandardMaterial | undefined = (() => {
    try {
      return createVfxMaterial(tracerColor, {
        emissiveIntensity: opts.emissiveIntensity ?? (isArrow ? 2.6 : 4.2),
        opacity: 0.96,
      });
    } catch {
      return undefined;
    }
  })();

  const tracer = new Entity(`${opts.name} tracer`);
  tracer.addComponent('render', { type: opts.tracerType ?? 'box', ...(tracerMat ? { material: tracerMat } : {}) } as any);
  tracer.setLocalScale(tx, ty, tz);
  projectile.addChild(tracer);

  let tipMat: StandardMaterial | undefined;
  if (isArrow || opts.arrowFletching) {
    try {
      tipMat = createVfxMaterial([1.0, 0.95, 0.72], { emissiveIntensity: 3.4, opacity: 0.95 });
      const head = new Entity(`${opts.name} head`);
      head.addComponent('render', { type: 'cone', material: tipMat } as any);
      head.setLocalPosition(0, 0, -tz * 0.55);
      head.setLocalEulerAngles(-90, 0, 0);
      head.setLocalScale(tx * 2.8, tz * 0.25, ty * 2.8);
      projectile.addChild(head);

      const fletch = new Entity(`${opts.name} fletch`);
      fletch.addComponent('render', { type: 'box', material: tracerMat ?? tipMat } as any);
      fletch.setLocalPosition(0, 0, tz * 0.45);
      fletch.setLocalScale(tx * 5.2, ty * 0.7, tz * 0.22);
      projectile.addChild(fletch);
    } catch {
      // Headless mock safe.
    }
  }

  app.root.addChild(projectile);

  if (opts.muzzleFlash) {
    spawnMuzzleFlash(app, opts.origin, velocity, {
      color: tracerColor,
      scale: isArrow ? 0.55 : 0.75,
      smokeCount: isArrow ? 1 : 2,
      durationSeconds: isArrow ? 0.16 : 0.22,
    });
  }

  const rigidbodySystem = (app.systems as any)?.rigidbody as {
    raycastFirst?: (start: Vec3, end: Vec3) => { entity?: Entity | null; point?: Vec3 } | null;
  } | undefined;

  let maxHits = Math.max(1, Math.floor(opts.maxHits ?? 1));
  const hitControls: ProjectileHitControls = {
    setMinMaxHits: (minTotalHits: number) => {
      if (Number.isFinite(minTotalHits) && minTotalHits > maxHits) {
        maxHits = Math.floor(minTotalHits);
      }
    },
    addSpeed: (deltaSpeed: number) => {
      if (!Number.isFinite(deltaSpeed) || deltaSpeed <= 0) return;
      const currentSpeed = velocity.length();
      if (currentSpeed > 0.0001) {
        velocity.mulScalar((currentSpeed + deltaSpeed) / currentSpeed);
      }
    },
    getSpeed: () => velocity.length(),
  };
  const hitEntities = new Set<Entity>();
  let hitCount = 0;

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
    try {
      tracerMat?.destroy?.();
      tipMat?.destroy?.();
    } catch {
      // Already destroyed.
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
        const hitPos = (hit.point ?? newPos).clone();
        const target = findTargetForHit(hit.entity, opts.targets);
        if (target && !hitEntities.has(target.entity)) {
          hitEntities.add(target.entity);
          hitCount += 1;
          spawnImpactBurst(app, hitPos, {
            color: opts.impactColor ?? tracerColor,
            scale: isArrow ? 0.85 : 0.75,
            sparkCount: 6,
          });
          target.onHit?.(hitPos, hitControls);
          if (hitCount >= maxHits) {
            destroy();
            return;
          }
        } else if (!target) {
          const ignored = (opts.ignoreEntities ?? []).some((e) => isEntityOrDescendantOf(hit.entity ?? null, e));
          if (!ignored) {
            spawnImpactBurst(app, hitPos, {
              color: [0.95, 0.88, 0.72],
              secondaryColor: [0.7, 0.65, 0.58],
              scale: 0.55,
              sparkCount: 4,
              durationSeconds: 0.24,
            });
            destroy();
            return;
          }
        }
      }
    }

    // Vertical-cylinder radius fallback using segment-to-point distance so
    // accelerated piercing arrows do not tunnel past targets between ticks.
    const segDx = newPos.x - prevPos.x;
    const segDz = newPos.z - prevPos.z;
    const segLenSq = segDx * segDx + segDz * segDz;
    for (const target of opts.targets) {
      if (!target.entity.parent || hitEntities.has(target.entity)) continue;
      const targetPos = target.entity.getPosition();
      const t = segLenSq > 0.000001
        ? Math.max(0, Math.min(1, ((targetPos.x - prevPos.x) * segDx + (targetPos.z - prevPos.z) * segDz) / segLenSq))
        : 1;
      const closestX = prevPos.x + segDx * t;
      const closestY = prevPos.y + (newPos.y - prevPos.y) * t;
      const closestZ = prevPos.z + segDz * t;
      const dx = targetPos.x - closestX;
      const dz = targetPos.z - closestZ;
      const radius = Math.max(1.0, target.hitRadius ?? 1.0);
      if (Math.hypot(dx, dz) > radius) continue;

      const controller = (target.entity as any)?.script?.FirstPersonCamera
        ?? (target.entity as any)?.script?.firstPersonCamera;
      let minY: number;
      let maxY: number;
      if (controller) {
        const playerHeight = Number.isFinite(controller.playerHeight) && controller.playerHeight > 0
          ? controller.playerHeight
          : 2.0;
        minY = targetPos.y - playerHeight - 0.35;
        maxY = targetPos.y + 0.35;
      } else {
        const metrics = measureEntityVerticalMetrics(target.entity, 2.0);
        minY = targetPos.y - metrics.pivotToFeetY - 0.35;
        maxY = targetPos.y - metrics.pivotToFeetY + metrics.height + 0.35;
      }
      if (closestY < minY || closestY > maxY) continue;

      const impactPos = new Vec3(closestX, closestY, closestZ);
      hitEntities.add(target.entity);
      hitCount += 1;
      spawnImpactBurst(app, impactPos, {
        color: opts.impactColor ?? tracerColor,
        scale: isArrow ? 0.85 : 0.75,
        sparkCount: 6,
      });
      target.onHit?.(impactPos, hitControls);
      if (hitCount >= maxHits) {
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
