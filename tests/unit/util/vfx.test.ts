import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Entity, Vec3 } from 'playcanvas';
import {
  clearScreenVfxOverlays,
  flashScreenVfx,
  spawnBeamStrike,
  spawnBossArrivalVfx,
  spawnDeathBurst,
  spawnDustRing,
  spawnImpactBurst,
  spawnMuzzleFlash,
  spawnSwordSlashArc,
} from '@/util/vfx';
import { bumpSceneGeneration, runSceneCleanupHandlers } from '@/util/sceneCleanup';
import { Boss } from '@/world/npc/bosses/boss';

function makeFakeApp() {
  const root = new Entity('root');
  const listeners = new Map<string, Set<(...args: any[]) => void>>();
  return {
    root,
    systems: {},
    graphicsDevice: {},
    on(event: string, handler: (...args: any[]) => void) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event)!.add(handler);
    },
    off(event: string, handler: (...args: any[]) => void) {
      listeners.get(event)?.delete(handler);
    },
    fire(event: string, ...args: any[]) {
      for (const h of [...(listeners.get(event) ?? [])]) h(...args);
    },
  } as any;
}

describe('Central VFX engine', () => {
  beforeEach(() => {
    vi.spyOn(Entity.prototype, 'addComponent').mockImplementation(function () {
      return undefined as any;
    });
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    clearScreenVfxOverlays();
    vi.restoreAllMocks();
  });

  it('spawns and cleans up every 3D VFX type through the shared update loop', () => {
    const app = makeFakeApp();
    spawnImpactBurst(app, new Vec3(0, 1, 0), { sparkCount: 5, durationSeconds: 0.2 });
    spawnSwordSlashArc(app, new Vec3(0, 1, 0), new Vec3(0, 0, -1), { durationSeconds: 0.2 });
    spawnMuzzleFlash(app, new Vec3(0, 1, 0), new Vec3(0, 0, -1), { durationSeconds: 0.2 });
    spawnDeathBurst(app, new Vec3(0, 1, 0), { isBoss: false });
    spawnBossArrivalVfx(app, new Vec3(0, 0, 0));
    spawnDustRing(app, new Vec3(0, 0, 0), { durationSeconds: 0.2 });
    spawnBeamStrike(app, new Vec3(0, 1, 0), new Vec3(0, 1, -10), { durationSeconds: 0.2 });

    expect(app.root.children.length).toBe(7);

    // Advance in clamped steps beyond the longest effect (1.15s).
    for (let i = 0; i < 30; i++) {
      app.fire('update', 0.05);
    }
    expect(app.root.children.length).toBe(0);
  });

  it('tears down active VFX cleanly on scene cleanup', () => {
    const app = makeFakeApp();
    spawnImpactBurst(app, new Vec3(0, 1, 0), { durationSeconds: 2.0 });
    spawnDeathBurst(app, new Vec3(0, 1, 0), { isBoss: true });
    expect(app.root.children.length).toBe(2);

    runSceneCleanupHandlers(app);
    bumpSceneGeneration();
    expect(app.root.children.length).toBe(0);
  });

  it('triggers and clears full-screen CSS VFX overlays', () => {
    flashScreenVfx('heal', 200);
    flashScreenVfx('dash', 200);
    flashScreenVfx('overheat', 200);
    flashScreenVfx('bossKill', 200);

    expect(document.getElementById('vfx-screen-heal')?.classList.contains('active')).toBe(true);
    expect(document.getElementById('vfx-screen-dash')?.classList.contains('active')).toBe(true);
    expect(document.getElementById('vfx-screen-overheat')?.classList.contains('active')).toBe(true);
    expect(document.getElementById('vfx-screen-bossKill')?.classList.contains('active')).toBe(true);

    clearScreenVfxOverlays();
    expect(document.querySelectorAll('.vfx-screen-overlay').length).toBe(0);
  });

  it('triggers boss arrival VFX once and boss death burst on kill', () => {
    const app = makeFakeApp();
    const bossEntity = new Entity('test-boss');
    (bossEntity as any).app = app;
    const boss = new Boss(99, 100, bossEntity, 'Test Boss');

    boss.drawHealthBar();
    boss.drawHealthBar(); // second call must not re-spawn arrival pillar
    expect(app.root.children.filter((c: Entity) => c.name === 'vfx-boss-arrival').length).toBe(1);

    boss.takeDamage(100);
    expect(app.root.children.filter((c: Entity) => c.name === 'vfx-boss-death').length).toBe(1);
    boss.removeHealthBar();
    runSceneCleanupHandlers(app);
  });
});
