/**
 * Centralized, zero-asset procedural VFX engine for Meet the Ottomans.
 *
 * Design rules:
 *   - Single per-app update loop registered through `bindSceneListener` +
 *     `registerSceneCleanup` so effects pause cleanly on death/pause screens
 *     and never leak entities, timers, or materials across scene changes.
 *   - Procedural CanvasTextures (soft radial glow, organic smoke puff, ring)
 *     cached per graphicsDevice so tracers, muzzle flashes, slashes, impacts,
 *     smoke, and death bursts look lush without external asset files.
 *   - Strictly headless-safe: every texture/material/DOM access checks for
 *     availability so Vitest/happy-dom tests run cleanly without WebGL.
 */
import {
  AppBase,
  BLEND_ADDITIVE,
  BLEND_NORMAL,
  Color,
  CULLFACE_NONE,
  Entity,
  StandardMaterial,
  Texture,
  Vec3,
} from 'playcanvas';
import { isGameplayPaused } from './pointerLock';
import { bindSceneListener, registerSceneCleanup } from './sceneCleanup';

/** Cycle-safe pause/death check (never statically import `deathScreen.ts` from util/vfx). */
function isVfxPaused(): boolean {
  if (isGameplayPaused()) return true;
  if (typeof (globalThis as any).__isDeathScreenVisible === 'function') {
    try {
      if ((globalThis as any).__isDeathScreenVisible()) return true;
    } catch {
      // fall through
    }
  }
  if (typeof document !== 'undefined' && document.getElementById('death-screen') !== null) {
    return true;
  }
  return false;
}

export type ScreenVfxKind =
  | 'heal'
  | 'dash'
  | 'slide'
  | 'doubleJump'
  | 'overheat'
  | 'chargeFull'
  | 'weaponSwap'
  | 'bossSpawn'
  | 'bossKill';

interface ActiveVfxEntry {
  elapsed: number;
  duration: number;
  update: (t: number, dt: number) => void;
  cleanup: () => void;
}

interface AppVfxRuntime {
  entries: ActiveVfxEntry[];
  detachUpdate: (() => void) | null;
}

const appRuntimes = new WeakMap<AppBase, AppVfxRuntime>();
const deviceGlowTextures = new WeakMap<object, Texture>();
const deviceSmokeTextures = new WeakMap<object, Texture>();
const deviceRingTextures = new WeakMap<object, Texture>();

/** Maximum concurrent active 3D VFX entries per app to guard FPS in huge fights. */
const MAX_ACTIVE_VFX = 120;

function hasUsableGraphicsDevice(app: AppBase | undefined): boolean {
  const dev = app?.graphicsDevice as unknown as { isWebgl2?: unknown; gl?: unknown; canvas?: unknown } | undefined;
  return Boolean(dev && (dev.gl || dev.canvas));
}

function getOrCreateRuntime(app: AppBase): AppVfxRuntime {
  let rt = appRuntimes.get(app);
  if (rt) return rt;

  rt = { entries: [], detachUpdate: null };
  appRuntimes.set(app, rt);

  const clearAll = () => {
    const active = appRuntimes.get(app);
    if (!active) return;
    const toClean = active.entries.splice(0, active.entries.length);
    for (const entry of toClean) {
      try {
        entry.cleanup();
      } catch {
        // Best-effort teardown.
      }
    }
    if (active.detachUpdate) {
      try {
        active.detachUpdate();
      } catch {
        // Ignore.
      }
      active.detachUpdate = null;
    }
    appRuntimes.delete(app);
  };

  try {
    registerSceneCleanup(app, clearAll);
  } catch {
    // Headless mock app without cleanup hooks.
  }

  return rt;
}

function scheduleVfx(app: AppBase, durationSeconds: number, update: (t: number, dt: number) => void, cleanup: () => void): void {
  const duration = Math.max(0.05, durationSeconds);

  // Headless / minimal test app fallback without an update loop.
  if (typeof app.on !== 'function') {
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        try {
          cleanup();
        } catch {
          // ignore
        }
      }, Math.round(duration * 1000));
    } else {
      cleanup();
    }
    return;
  }

  const rt = getOrCreateRuntime(app);

  // Evict oldest effect when hitting cap.
  if (rt.entries.length >= MAX_ACTIVE_VFX) {
    const oldest = rt.entries.shift();
    try {
      oldest?.cleanup();
    } catch {
      // ignore
    }
  }

  rt.entries.push({ elapsed: 0, duration, update, cleanup });

  if (!rt.detachUpdate) {
    rt.detachUpdate = bindSceneListener(app, 'update', (rawDt: number) => {
      if (isVfxPaused()) return;
      const dt = Math.max(0, Math.min(rawDt, 0.05));
      for (let i = rt.entries.length - 1; i >= 0; i--) {
        const entry = rt.entries[i];
        entry.elapsed += dt;
        const t = Math.min(1, entry.elapsed / entry.duration);
        try {
          entry.update(t, dt);
        } catch {
          // Destroyed entity — drop entry safely.
          rt.entries.splice(i, 1);
          try {
            entry.cleanup();
          } catch {
            // ignore
          }
          continue;
        }
        if (t >= 1) {
          rt.entries.splice(i, 1);
          try {
            entry.cleanup();
          } catch {
            // ignore
          }
        }
      }
    });
  }
}

function safeDestroyEntity(entity: Entity | null | undefined): void {
  if (!entity) return;
  try {
    if (entity.parent) entity.parent.removeChild(entity);
    entity.destroy();
  } catch {
    // Already destroyed.
  }
}

function safeDestroyMaterial(mat: StandardMaterial | null | undefined): void {
  if (!mat) return;
  try {
    if (typeof mat.destroy === 'function') mat.destroy();
  } catch {
    // Already destroyed.
  }
}

/** Procedural soft radial glow texture (white core → transparent edge). */
export function getSoftGlowTexture(device: AppBase['graphicsDevice'] | undefined): Texture | undefined {
  if (!device || typeof document === 'undefined') return undefined;
  const cached = deviceGlowTextures.get(device);
  if (cached) return cached;

  try {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    grad.addColorStop(0.25, 'rgba(255, 245, 220, 0.85)');
    grad.addColorStop(0.55, 'rgba(255, 210, 150, 0.32)');
    grad.addColorStop(1.0, 'rgba(255, 180, 100, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const tex = new Texture(device, { mipmaps: true, name: 'vfx-soft-glow' });
    tex.setSource(canvas);
    deviceGlowTextures.set(device, tex);
    return tex;
  } catch {
    return undefined;
  }
}

/** Procedural feathered ring texture for shockwaves & telegraphs. */
export function getSoftRingTexture(device: AppBase['graphicsDevice'] | undefined): Texture | undefined {
  if (!device || typeof document === 'undefined') return undefined;
  const cached = deviceRingTextures.get(device);
  if (cached) return cached;

  try {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const c = size / 2;
    const grad = ctx.createRadialGradient(c, c, c * 0.56, c, c, c * 0.98);
    grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
    grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.92)');
    grad.addColorStop(0.55, 'rgba(255, 255, 255, 1.0)');
    grad.addColorStop(0.8, 'rgba(255, 255, 255, 0.35)');
    grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const tex = new Texture(device, { mipmaps: true, name: 'vfx-soft-ring' });
    tex.setSource(canvas);
    deviceRingTextures.set(device, tex);
    return tex;
  } catch {
    return undefined;
  }
}

/** Procedural layered organic smoke puff texture (billowy, soft edge). */
export function getSmokePuffTexture(device: AppBase['graphicsDevice'] | undefined): Texture | undefined {
  if (!device || typeof document === 'undefined') return undefined;
  const cached = deviceSmokeTextures.get(device);
  if (cached) return cached;

  try {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const lobes = [
      { x: 64, y: 64, r: 46, a: 0.42 },
      { x: 46, y: 58, r: 34, a: 0.36 },
      { x: 82, y: 56, r: 32, a: 0.35 },
      { x: 56, y: 80, r: 30, a: 0.28 },
      { x: 76, y: 76, r: 28, a: 0.30 },
      { x: 62, y: 46, r: 26, a: 0.26 },
    ];
    for (const lobe of lobes) {
      const grad = ctx.createRadialGradient(lobe.x, lobe.y, 0, lobe.x, lobe.y, lobe.r);
      grad.addColorStop(0.0, `rgba(255, 255, 255, ${lobe.a})`);
      grad.addColorStop(0.55, `rgba(220, 220, 220, ${lobe.a * 0.5})`);
      grad.addColorStop(1.0, 'rgba(200, 200, 200, 0.0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(lobe.x, lobe.y, lobe.r, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new Texture(device, { mipmaps: true, name: 'vfx-smoke-puff' });
    tex.setSource(canvas);
    deviceSmokeTextures.set(device, tex);
    return tex;
  } catch {
    return undefined;
  }
}

export function createVfxMaterial(
  rgb: [number, number, number],
  options: {
    emissiveIntensity?: number;
    opacity?: number;
    additive?: boolean;
    texture?: Texture;
  } = {},
): StandardMaterial {
  const mat = new StandardMaterial();
  const [r, g, b] = rgb;
  mat.useLighting = false;
  mat.diffuse = new Color(r, g, b);
  mat.emissive = new Color(r, g, b);
  mat.emissiveIntensity = options.emissiveIntensity ?? 2.2;
  mat.opacity = options.opacity ?? 0.9;
  mat.blendType = (options.additive ?? true) ? BLEND_ADDITIVE : BLEND_NORMAL;
  mat.depthWrite = false;
  mat.cull = CULLFACE_NONE;
  if (options.texture) {
    mat.opacityMap = options.texture;
    mat.opacityMapChannel = 'a';
  }
  mat.update();
  return mat;
}

export interface ImpactBurstOptions {
  color?: [number, number, number];
  secondaryColor?: [number, number, number];
  scale?: number;
  sparkCount?: number;
  durationSeconds?: number;
}

/** Radiant flash + shock ring + ballistic sparks on weapon/projectile hits. */
export function spawnImpactBurst(app: AppBase | undefined, position: Vec3, opts: ImpactBurstOptions = {}): void {
  if (!app?.root) return;
  const color = opts.color ?? [1, 0.78, 0.28];
  const secondary = opts.secondaryColor ?? [1, 0.35, 0.1];
  const scale = opts.scale ?? 1;
  const sparkCount = opts.sparkCount ?? 7;
  const duration = opts.durationSeconds ?? 0.34;

  const useTex = hasUsableGraphicsDevice(app);
  const ringTex = useTex ? getSoftRingTexture(app.graphicsDevice) : undefined;

  const root = new Entity('vfx-impact-burst');
  root.setPosition(position.clone());
  app.root.addChild(root);

  const coreMat = createVfxMaterial(color, { emissiveIntensity: 3.4, opacity: 0.95 });
  const sparkMat = createVfxMaterial(secondary, { emissiveIntensity: 2.8, opacity: 0.92 });
  const ringMat = createVfxMaterial(color, { emissiveIntensity: 2.4, opacity: 0.85, texture: ringTex });

  const core = new Entity('vfx-impact-core');
  core.addComponent('render', { type: 'sphere', material: coreMat } as any);
  core.setLocalScale(0.32 * scale, 0.32 * scale, 0.32 * scale);
  root.addChild(core);

  const ring = new Entity('vfx-impact-ring');
  ring.addComponent('render', { type: ringTex ? 'plane' : 'torus', material: ringMat } as any);
  ring.setLocalScale(0.35 * scale, ringTex ? 1 : 0.12 * scale, 0.35 * scale);
  root.addChild(ring);

  const sparks: Array<{ entity: Entity; vel: Vec3 }> = [];
  for (let i = 0; i < sparkCount; i++) {
    const angle = (i / Math.max(1, sparkCount)) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
    const speed = (5.5 + Math.random() * 6.5) * scale;
    const spark = new Entity(`vfx-impact-spark-${i}`);
    spark.addComponent('render', { type: 'box', material: sparkMat } as any);
    spark.setLocalScale(0.06 * scale, 0.06 * scale, 0.32 * scale);
    const vel = new Vec3(
      Math.cos(angle) * speed,
      (2.5 + Math.random() * 4.5) * scale,
      Math.sin(angle) * speed,
    );
    spark.lookAt(root.getPosition().clone().add(vel));
    root.addChild(spark);
    sparks.push({ entity: spark, vel });
  }

  scheduleVfx(
    app,
    duration,
    (t, dt) => {
      const easeOut = 1 - (1 - t) * (1 - t);
      const coreSize = (0.32 + easeOut * 0.9) * scale * (1 - t * 0.65);
      core.setLocalScale(coreSize, coreSize, coreSize);
      coreMat.opacity = 0.95 * (1 - t);
      coreMat.update();

      const ringSize = (0.35 + easeOut * 2.4) * scale;
      ring.setLocalScale(ringSize, ringTex ? 1 : 0.1 * scale * (1 - t * 0.7), ringSize);
      ringMat.opacity = 0.85 * (1 - t);
      ringMat.update();

      for (const s of sparks) {
        s.vel.y -= 16 * dt;
        const p = s.entity.getLocalPosition();
        s.entity.setLocalPosition(p.x + s.vel.x * dt, p.y + s.vel.y * dt, p.z + s.vel.z * dt);
        const sScale = Math.max(0.01, (1 - t) * scale);
        s.entity.setLocalScale(0.06 * sScale, 0.06 * sScale, 0.34 * sScale);
      }
      sparkMat.opacity = 0.92 * (1 - t);
      sparkMat.update();
    },
    () => {
      safeDestroyEntity(root);
      safeDestroyMaterial(coreMat);
      safeDestroyMaterial(sparkMat);
      safeDestroyMaterial(ringMat);
    },
  );
}

export interface SwordSlashArcOptions {
  color?: [number, number, number];
  accentColor?: [number, number, number];
  arcDegrees?: number;
  durationSeconds?: number;
  radius?: number;
  heavy?: boolean;
  heightOffset?: number;
}

/** Sweeping crescent blade arc VFX for player and melee NPC sword swings. */
export function spawnSwordSlashArc(
  app: AppBase | undefined,
  origin: Vec3,
  forward: Vec3,
  opts: SwordSlashArcOptions = {},
): void {
  if (!app?.root) return;
  const color = opts.color ?? [1, 0.92, 0.72];
  const accent = opts.accentColor ?? [1, 0.45, 0.14];
  const radius = Math.max(0.8, opts.radius ?? 4.2);
  const arcDeg = opts.arcDegrees ?? 110;
  const heavy = opts.heavy ?? false;
  const duration = opts.durationSeconds ?? (heavy ? 0.32 : 0.24);
  const heightOffset = opts.heightOffset ?? -0.15;

  const dir = new Vec3(forward.x, 0, forward.z);
  if (dir.lengthSq() <= 0.0001) dir.set(0, 0, -1);
  dir.normalize();
  const baseYaw = Math.atan2(dir.x, dir.z);
  const halfArc = ((arcDeg * Math.PI) / 180) * 0.5;

  const root = new Entity('vfx-sword-slash');
  root.setPosition(origin.x, origin.y + heightOffset, origin.z);
  app.root.addChild(root);

  const bladeMat = createVfxMaterial(color, { emissiveIntensity: heavy ? 4.0 : 3.0, opacity: 0.92 });
  const trailMat = createVfxMaterial(accent, { emissiveIntensity: heavy ? 3.2 : 2.2, opacity: 0.65 });

  const segCount = heavy ? 14 : 10;
  const segments: Array<{ blade: Entity; trail: Entity; baseT: number }> = [];
  for (let i = 0; i < segCount; i++) {
    const t = segCount <= 1 ? 0.5 : i / (segCount - 1);
    const angle = baseYaw - halfArc + t * halfArc * 2;
    const tilt = heavy ? -0.22 + t * 0.44 : -0.15 + t * 0.3;
    const lx = Math.sin(angle) * radius * 0.85;
    const lz = Math.cos(angle) * radius * 0.85;

    const blade = new Entity(`vfx-slash-seg-${i}`);
    blade.addComponent('render', { type: 'box', material: bladeMat } as any);
    const width = (heavy ? 0.42 : 0.26) * Math.sin(Math.PI * (0.12 + t * 0.76));
    blade.setLocalPosition(lx, tilt, lz);
    blade.setLocalEulerAngles(0, (angle * 180) / Math.PI, heavy ? -14 : -10);
    blade.setLocalScale(Math.max(0.18, radius * 0.22), Math.max(0.05, width * 0.45), Math.max(0.12, width * 1.4));
    root.addChild(blade);

    const trail = new Entity(`vfx-slash-trail-${i}`);
    trail.addComponent('render', { type: 'box', material: trailMat } as any);
    trail.setLocalPosition(lx * 0.84, tilt - 0.04, lz * 0.84);
    trail.setLocalEulerAngles(0, (angle * 180) / Math.PI, heavy ? -14 : -10);
    trail.setLocalScale(Math.max(0.16, radius * 0.2), Math.max(0.03, width * 0.25), Math.max(0.2, width * 1.9));
    root.addChild(trail);

    segments.push({ blade, trail, baseT: t });
  }

  scheduleVfx(
    app,
    duration,
    (t) => {
      const fade = Math.max(0, 1 - t * t);
      const expand = 1 + t * (heavy ? 0.28 : 0.16);
      root.setLocalScale(expand, 1, expand);

      // Sweep bright tip across segments left-to-right.
      for (const seg of segments) {
        const distBehindHead = t * 1.35 - seg.baseT;
        const vis = distBehindHead >= -0.2 && distBehindHead <= 1.05 ? fade : fade * 0.2;
        const sy = Math.max(0.02, vis);
        const bs = seg.blade.getLocalScale();
        seg.blade.setLocalScale(bs.x, Math.max(0.03, (heavy ? 0.16 : 0.1) * sy), bs.z);
      }

      bladeMat.opacity = 0.92 * fade;
      trailMat.opacity = 0.65 * fade * (1 - t * 0.5);
      bladeMat.update();
      trailMat.update();
    },
    () => {
      safeDestroyEntity(root);
      safeDestroyMaterial(bladeMat);
      safeDestroyMaterial(trailMat);
    },
  );
}

export interface MuzzleFlashOptions {
  color?: [number, number, number];
  scale?: number;
  smokeCount?: number;
  durationSeconds?: number;
}

/** Crisp muzzle flash + black-powder smoke puffs at a ranged weapon barrel. */
export function spawnMuzzleFlash(
  app: AppBase | undefined,
  origin: Vec3,
  direction: Vec3,
  opts: MuzzleFlashOptions = {},
): void {
  if (!app?.root) return;
  const color = opts.color ?? [1, 0.78, 0.3];
  const scale = opts.scale ?? 1;
  const smokeCount = opts.smokeCount ?? 2;
  const duration = opts.durationSeconds ?? 0.26;
  const dir = direction.clone();
  if (dir.lengthSq() <= 0.0001) dir.set(0, 0, -1);
  dir.normalize();

  const useTex = hasUsableGraphicsDevice(app);
  const smokeTex = useTex ? getSmokePuffTexture(app.graphicsDevice) : undefined;

  const muzzlePos = origin.clone().add(dir.clone().mulScalar(0.85));
  const root = new Entity('vfx-muzzle-flash');
  root.setPosition(muzzlePos);
  root.lookAt(muzzlePos.clone().add(dir));
  app.root.addChild(root);

  const flashMat = createVfxMaterial(color, { emissiveIntensity: 4.5, opacity: 0.95 });
  const core = new Entity('vfx-muzzle-core');
  core.addComponent('render', { type: 'sphere', material: flashMat } as any);
  core.setLocalScale(0.28 * scale, 0.28 * scale, 0.55 * scale);
  root.addChild(core);

  const crossH = new Entity('vfx-muzzle-star-h');
  crossH.addComponent('render', { type: 'box', material: flashMat } as any);
  crossH.setLocalScale(0.68 * scale, 0.06 * scale, 0.1 * scale);
  root.addChild(crossH);

  const crossV = new Entity('vfx-muzzle-star-v');
  crossV.addComponent('render', { type: 'box', material: flashMat } as any);
  crossV.setLocalScale(0.06 * scale, 0.68 * scale, 0.1 * scale);
  root.addChild(crossV);

  const smokeMat = createVfxMaterial([0.75, 0.72, 0.68], {
    emissiveIntensity: 0.6,
    opacity: 0.45,
    additive: false,
    texture: smokeTex,
  });
  const puffs: Array<{ entity: Entity; vel: Vec3 }> = [];
  for (let i = 0; i < smokeCount; i++) {
    const puff = new Entity(`vfx-muzzle-smoke-${i}`);
    puff.addComponent('render', { type: 'sphere', material: smokeMat } as any);
    const sz = (0.24 + Math.random() * 0.18) * scale;
    puff.setLocalScale(sz, sz, sz);
    root.addChild(puff);
    puffs.push({
      entity: puff,
      vel: new Vec3(
        (Math.random() - 0.5) * 1.4 * scale,
        (0.9 + Math.random() * 1.1) * scale,
        (-1.2 - Math.random() * 1.6) * scale,
      ),
    });
  }

  scheduleVfx(
    app,
    duration,
    (t, dt) => {
      const flashFade = Math.max(0, 1 - t * 3.0);
      flashMat.opacity = 0.95 * flashFade;
      flashMat.update();
      core.setLocalScale(0.28 * scale * flashFade, 0.28 * scale * flashFade, 0.6 * scale * flashFade);
      crossH.setLocalScale(0.75 * scale * (0.6 + t), 0.05 * scale * flashFade, 0.08 * scale);
      crossV.setLocalScale(0.05 * scale * flashFade, 0.75 * scale * (0.6 + t), 0.08 * scale);

      for (const p of puffs) {
        const pos = p.entity.getLocalPosition();
        p.entity.setLocalPosition(pos.x + p.vel.x * dt, pos.y + p.vel.y * dt, pos.z + p.vel.z * dt);
        const s = (0.24 + t * 0.65) * scale;
        p.entity.setLocalScale(s, s, s);
      }
      smokeMat.opacity = 0.45 * (1 - t);
      smokeMat.update();
    },
    () => {
      safeDestroyEntity(root);
      safeDestroyMaterial(flashMat);
      safeDestroyMaterial(smokeMat);
    },
  );
}

export interface DeathBurstOptions {
  isBoss?: boolean;
  color?: [number, number, number];
}

/** Death explosion: compact ember burst for troops, towering multi-ring blast for bosses. */
export function spawnDeathBurst(app: AppBase | undefined, position: Vec3, opts: DeathBurstOptions = {}): void {
  if (!app?.root) return;
  const isBoss = opts.isBoss ?? false;
  const color = opts.color ?? (isBoss ? [1, 0.75, 0.2] : [1, 0.38, 0.16]);
  const accent: [number, number, number] = isBoss ? [1, 0.22, 0.16] : [0.95, 0.65, 0.25];
  const duration = isBoss ? 1.1 : 0.55;
  const scale = isBoss ? 3.2 : 1.0;

  const useTex = hasUsableGraphicsDevice(app);
  const ringTex = useTex ? getSoftRingTexture(app.graphicsDevice) : undefined;

  const root = new Entity(isBoss ? 'vfx-boss-death' : 'vfx-npc-death');
  root.setPosition(position.clone());
  app.root.addChild(root);

  const coreMat = createVfxMaterial(color, { emissiveIntensity: isBoss ? 4.8 : 3.0, opacity: 0.92 });
  const ringMat = createVfxMaterial(accent, { emissiveIntensity: 3.0, opacity: 0.9, texture: ringTex });
  const moteMat = createVfxMaterial(color, { emissiveIntensity: 3.4, opacity: 0.95 });

  const core = new Entity('vfx-death-core');
  core.addComponent('render', { type: 'sphere', material: coreMat } as any);
  core.setLocalScale(0.6 * scale, 0.6 * scale, 0.6 * scale);
  root.addChild(core);

  const ring = new Entity('vfx-death-ring');
  ring.addComponent('render', { type: ringTex ? 'plane' : 'torus', material: ringMat } as any);
  ring.setLocalScale(0.8 * scale, ringTex ? 1 : 0.18 * scale, 0.8 * scale);
  root.addChild(ring);

  let pillar: Entity | null = null;
  let outerRing: Entity | null = null;
  if (isBoss) {
    pillar = new Entity('vfx-death-pillar');
    pillar.addComponent('render', { type: 'cylinder', material: coreMat } as any);
    pillar.setLocalPosition(0, 12, 0);
    pillar.setLocalScale(2.8, 24, 2.8);
    root.addChild(pillar);

    outerRing = new Entity('vfx-death-outer-ring');
    outerRing.addComponent('render', { type: ringTex ? 'plane' : 'torus', material: ringMat } as any);
    outerRing.setLocalScale(1.8, ringTex ? 1 : 0.35, 1.8);
    root.addChild(outerRing);
  }

  const moteCount = isBoss ? 18 : 8;
  const motes: Array<{ entity: Entity; vel: Vec3 }> = [];
  for (let i = 0; i < moteCount; i++) {
    const angle = (i / moteCount) * Math.PI * 2 + Math.random() * 0.3;
    const speed = (isBoss ? 8 + Math.random() * 14 : 2.5 + Math.random() * 4.5);
    const mote = new Entity(`vfx-death-mote-${i}`);
    mote.addComponent('render', { type: 'sphere', material: moteMat } as any);
    const ms = isBoss ? 0.38 : 0.16;
    mote.setLocalScale(ms, ms, ms);
    root.addChild(mote);
    motes.push({
      entity: mote,
      vel: new Vec3(
        Math.cos(angle) * speed,
        (isBoss ? 9 + Math.random() * 13 : 3.5 + Math.random() * 4.0),
        Math.sin(angle) * speed,
      ),
    });
  }

  scheduleVfx(
    app,
    duration,
    (t, dt) => {
      const easeOut = 1 - (1 - t) * (1 - t);
      const fade = 1 - t;

      const cs = (0.6 + easeOut * 1.8) * scale;
      core.setLocalScale(cs, cs, cs);
      coreMat.opacity = 0.92 * fade;
      coreMat.update();

      const rs = (0.8 + easeOut * (isBoss ? 9.5 : 3.2)) * scale;
      ring.setLocalScale(rs, ringTex ? 1 : 0.16 * scale * fade, rs);
      ringMat.opacity = 0.9 * fade;
      ringMat.update();

      if (pillar) {
        pillar.setLocalScale(Math.max(0.1, 3.2 * (1 - t * 0.7)), 24 + easeOut * 18, Math.max(0.1, 3.2 * (1 - t * 0.7)));
      }
      if (outerRing) {
        const ors = 2.0 + easeOut * 42;
        outerRing.setLocalScale(ors, ringTex ? 1 : 0.25 * fade, ors);
      }

      for (const m of motes) {
        m.vel.y -= (isBoss ? 14 : 11) * dt;
        const p = m.entity.getLocalPosition();
        m.entity.setLocalPosition(p.x + m.vel.x * dt, p.y + m.vel.y * dt, p.z + m.vel.z * dt);
        const ms = Math.max(0.02, (isBoss ? 0.42 : 0.18) * fade);
        m.entity.setLocalScale(ms, ms, ms);
      }
      moteMat.opacity = 0.95 * fade;
      moteMat.update();
    },
    () => {
      safeDestroyEntity(root);
      safeDestroyMaterial(coreMat);
      safeDestroyMaterial(ringMat);
      safeDestroyMaterial(moteMat);
    },
  );
}

/** Towering sky pillar + expanding rings when a Boss enters the battlefield. */
export function spawnBossArrivalVfx(app: AppBase | undefined, position: Vec3): void {
  if (!app?.root) return;
  const useTex = hasUsableGraphicsDevice(app);
  const ringTex = useTex ? getSoftRingTexture(app.graphicsDevice) : undefined;

  const root = new Entity('vfx-boss-arrival');
  root.setPosition(position.clone());
  app.root.addChild(root);

  const pillarMat = createVfxMaterial([1, 0.28, 0.2], { emissiveIntensity: 3.8, opacity: 0.78 });
  const ringMat = createVfxMaterial([1, 0.82, 0.3], { emissiveIntensity: 3.2, opacity: 0.9, texture: ringTex });

  const pillar = new Entity('vfx-arrival-pillar');
  pillar.addComponent('render', { type: 'cylinder', material: pillarMat } as any);
  pillar.setLocalPosition(0, 28, 0);
  pillar.setLocalScale(4.5, 56, 4.5);
  root.addChild(pillar);

  const ringA = new Entity('vfx-arrival-ring-a');
  ringA.addComponent('render', { type: ringTex ? 'plane' : 'torus', material: ringMat } as any);
  ringA.setLocalPosition(0, 0.4, 0);
  ringA.setLocalScale(2, ringTex ? 1 : 0.3, 2);
  root.addChild(ringA);

  const ringB = new Entity('vfx-arrival-ring-b');
  ringB.addComponent('render', { type: ringTex ? 'plane' : 'torus', material: ringMat } as any);
  ringB.setLocalPosition(0, 2.2, 0);
  ringB.setLocalScale(1.5, ringTex ? 1 : 0.25, 1.5);
  root.addChild(ringB);

  scheduleVfx(
    app,
    1.15,
    (t) => {
      const easeOut = 1 - (1 - t) * (1 - t);
      const fade = 1 - t;
      pillar.setLocalScale(Math.max(0.1, 4.8 * (1 - t * 0.85)), 56, Math.max(0.1, 4.8 * (1 - t * 0.85)));
      pillarMat.opacity = 0.78 * fade;
      pillarMat.update();

      const ra = 2 + easeOut * 34;
      ringA.setLocalScale(ra, ringTex ? 1 : 0.28 * fade, ra);
      const rb = 1.5 + easeOut * 22;
      ringB.setLocalScale(rb, ringTex ? 1 : 0.22 * fade, rb);
      ringB.setLocalPosition(0, 2.2 + easeOut * 9, 0);
      ringMat.opacity = 0.9 * fade;
      ringMat.update();
    },
    () => {
      safeDestroyEntity(root);
      safeDestroyMaterial(pillarMat);
      safeDestroyMaterial(ringMat);
    },
  );
}

export interface DustRingOptions {
  color?: [number, number, number];
  scale?: number;
  durationSeconds?: number;
}

/** Subtle expanding dust/air ring for dashes, double-jumps, slides, and landings. */
export function spawnDustRing(app: AppBase | undefined, position: Vec3, opts: DustRingOptions = {}): void {
  if (!app?.root) return;
  const color = opts.color ?? [0.85, 0.88, 0.92];
  const scale = opts.scale ?? 1;
  const duration = opts.durationSeconds ?? 0.32;

  const useTex = hasUsableGraphicsDevice(app);
  const ringTex = useTex ? getSoftRingTexture(app.graphicsDevice) : undefined;

  const root = new Entity('vfx-dust-ring');
  root.setPosition(position.clone());
  app.root.addChild(root);

  const ringMat = createVfxMaterial(color, {
    emissiveIntensity: 1.5,
    opacity: 0.65,
    additive: color[0] < 0.7 || color[2] > 0.9,
    texture: ringTex,
  });
  const ring = new Entity('vfx-dust-ring-mesh');
  ring.addComponent('render', { type: ringTex ? 'plane' : 'torus', material: ringMat } as any);
  ring.setLocalScale(0.6 * scale, ringTex ? 1 : 0.1 * scale, 0.6 * scale);
  root.addChild(ring);

  scheduleVfx(
    app,
    duration,
    (t) => {
      const easeOut = 1 - (1 - t) * (1 - t);
      const rs = (0.6 + easeOut * 3.6) * scale;
      ring.setLocalScale(rs, ringTex ? 1 : 0.08 * scale * (1 - t), rs);
      ringMat.opacity = 0.65 * (1 - t);
      ringMat.update();
    },
    () => {
      safeDestroyEntity(root);
      safeDestroyMaterial(ringMat);
    },
  );
}

/** Independent glowing beam strike (safe for overlapping simultaneous beams). */
export function spawnBeamStrike(
  app: AppBase | undefined,
  from: Vec3,
  to: Vec3,
  opts: { color?: [number, number, number]; width?: number; durationSeconds?: number } = {},
): void {
  if (!app?.root) return;
  const delta = to.clone().sub(from);
  const length = delta.length();
  if (length <= 0.01) return;

  const color = opts.color ?? [0.25, 0.68, 1.0];
  const width = opts.width ?? 0.28;
  const duration = opts.durationSeconds ?? 0.38;

  const root = new Entity('vfx-beam-strike');
  const mid = from.clone().add(delta.clone().mulScalar(0.5));
  root.setPosition(mid);
  root.lookAt(to);
  app.root.addChild(root);

  const coreMat = createVfxMaterial([1, 1, 1], { emissiveIntensity: 5.0, opacity: 0.95 });
  const haloMat = createVfxMaterial(color, { emissiveIntensity: 3.4, opacity: 0.65 });

  const core = new Entity('vfx-beam-core');
  core.addComponent('render', { type: 'box', material: coreMat } as any);
  core.setLocalScale(width * 0.42, width * 0.42, length);
  root.addChild(core);

  const halo = new Entity('vfx-beam-halo');
  halo.addComponent('render', { type: 'box', material: haloMat } as any);
  halo.setLocalScale(width * 1.4, width * 1.4, length);
  root.addChild(halo);

  scheduleVfx(
    app,
    duration,
    (t) => {
      const fade = 1 - t;
      coreMat.opacity = 0.95 * fade;
      haloMat.opacity = 0.65 * fade * fade;
      coreMat.update();
      haloMat.update();
      const hw = width * (1.4 + t * 1.2);
      halo.setLocalScale(hw, hw, length);
    },
    () => {
      safeDestroyEntity(root);
      safeDestroyMaterial(coreMat);
      safeDestroyMaterial(haloMat);
    },
  );
}

const screenVfxTimers = new Map<ScreenVfxKind, number>();

/** Trigger a transient full-screen CSS visual feedback pulse. */
export function flashScreenVfx(kind: ScreenVfxKind, durationMs = 280): void {
  if (typeof document === 'undefined' || !document.body) return;

  const id = `vfx-screen-${kind}`;
  let el = document.getElementById(id);
  if (!el) {
    el = document.createElement('div');
    el.id = id;
    el.className = `vfx-screen-overlay vfx-screen-${kind}`;
    document.body.appendChild(el);
  }
  el.classList.remove('active');
  void el.offsetWidth;
  el.classList.add('active');

  const prev = screenVfxTimers.get(kind);
  if (prev !== undefined) window.clearTimeout(prev);

  screenVfxTimers.set(
    kind,
    window.setTimeout(() => {
      el?.classList.remove('active');
      screenVfxTimers.delete(kind);
    }, durationMs),
  );
}

/** Remove transient screen VFX overlays (called on HUD teardown). */
export function clearScreenVfxOverlays(): void {
  if (typeof document === 'undefined') return;
  for (const timer of screenVfxTimers.values()) {
    window.clearTimeout(timer);
  }
  screenVfxTimers.clear();
  document.querySelectorAll('.vfx-screen-overlay').forEach((el) => el.remove());
}
