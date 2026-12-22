import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Color, Entity, StandardMaterial, Vec3 } from 'playcanvas';
import { Weapon } from '@/player/weapon/weapon';
import { Gun } from '@/player/weapon/gun';
import { Bow } from '@/player/weapon/bow';
import { npc } from '@/world/npc/npc';
import {
  applyNpcKnockback,
  computeAttackerDirectionDeg,
  flashCrosshairHit,
  flashNpcHit,
  flashPlayerDamage,
  pushMaterialEmissiveOverride,
  spawnFloatingCombatText,
} from '@/util/combatFeedback';
import { createBattleHUD, removeBattleHUD, updateEnemyCompass } from '@/util/battleHUD';
import { showPauseMenu, hidePauseMenu, togglePauseMenu } from '@/util/pauseMenu';
import { isGameplayPaused, isPauseMenuVisible } from '@/util/pointerLock';
import { isSfxMuted, setSfxMuted, playSwordSwing, playGunShot, playBossSpawn } from '@/util/soundEffects';

vi.spyOn(Entity.prototype, 'addComponent').mockImplementation(function () {
  return undefined as any;
});

function makeFakeApp() {
  return { root: new Entity('root'), systems: {}, mouse: { enablePointerLock: vi.fn() } } as any;
}

describe('Weapon.getMeleeCleaveTargets', () => {
  it('hits all living foes in front cone and ignores behind, out-of-range, and friends', () => {
    const cam = new Entity('cam');
    cam.setPosition(0, 2, 0);
    // Default forward in PlayCanvas is (0, 0, -1).

    const makeUnit = (id: number, team: 'foe' | 'friend', x: number, z: number) => {
      const e = new Entity(`u-${id}`);
      e.setPosition(x, 2, z);
      return new npc(id, team, 100, e);
    };

    const frontCenter = makeUnit(1, 'foe', 0, -4);
    const frontLeft = makeUnit(2, 'foe', -1.5, -4);
    const behind = makeUnit(3, 'foe', 0, 4);
    const far = makeUnit(4, 'foe', 0, -20);
    const ally = makeUnit(5, 'friend', 0, -3);
    const pointBlankSide = makeUnit(6, 'foe', 1.2, 0);

    const hits = Weapon.getMeleeCleaveTargets(
      cam,
      [frontCenter, frontLeft, behind, far, ally, pointBlankSide],
      5.5,
    );

    expect(hits).toContain(frontCenter);
    expect(hits).toContain(frontLeft);
    expect(hits).toContain(pointBlankSide);
    expect(hits).not.toContain(behind);
    expect(hits).not.toContain(far);
    expect(hits).not.toContain(ally);
  });
});

describe('Gun heat & overheat', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('accumulates heat on Gun shots and triggers overheat lockout at 100%', () => {
    const app = makeFakeApp();
    const gun = new Gun(50, 1000, 6, 'Gun', 0.25);

    // 6 consecutive rapid shots (18 heat each, ~8.75 decay per 250ms -> net ~9.25/shot)
    // Fire fast with a low-cooldown gun to hit 100 heat cleanly
    const fastGun = new Gun(50, 1000, 6, 'Gun', 0.01);
    for (let i = 0; i < 6; i++) {
      expect(fastGun.shoot(app, new Vec3(0, 0, 0), new Vec3(0, 0, -1))).toBe(true);
      vi.advanceTimersByTime(15);
    }
    expect(fastGun.isOverheated()).toBe(true);
    expect(fastGun.shoot(app, new Vec3(0, 0, 0), new Vec3(0, 0, -1))).toBe(false);

    vi.advanceTimersByTime(1250);
    expect(fastGun.isOverheated()).toBe(false);
    expect(fastGun.shoot(app, new Vec3(0, 0, 0), new Vec3(0, 0, -1))).toBe(true);

    // Also verify heat decays over time on standard Gun
    expect(gun.shoot(app, new Vec3(0, 0, 0), new Vec3(0, 0, -1))).toBe(true);
    expect(gun.getHeat()).toBeGreaterThan(0);
    vi.advanceTimersByTime(1000);
    expect(gun.getHeat()).toBe(0);
  });

  it('does not accumulate heat on Musket', () => {
    const app = makeFakeApp();
    const musket = new Gun(65, 90, 6, 'Musket', 1.2);
    expect(musket.shoot(app, new Vec3(0, 0, 0), new Vec3(0, 0, -1))).toBe(true);
    expect(musket.getHeat()).toBe(0);
    expect(musket.isOverheated()).toBe(false);
  });
});

describe('Bow hold-to-charge', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('scales arrow damage based on charge hold duration', () => {
    const app = makeFakeApp();
    const foeEntity = new Entity('foe');
    foeEntity.setPosition(0, 0, -3);
    app.root.addChild(foeEntity);
    const foe = new npc(1, 'foe', 200, foeEntity);

    const bow = new Bow(50, 100, 20, 250);
    expect(bow.startDraw(1000)).toBe(true);
    expect(bow.isCharging()).toBe(true);
    expect(bow.getChargeRatio(1350)).toBeCloseTo(0.5);
    expect(bow.getChargeRatio(2000)).toBe(1);

    // Release at full charge -> 50 * 1.7 = 85 damage
    const released = bow.releaseDraw(
      app,
      () => ({ origin: new Vec3(0, 0, 0), direction: new Vec3(0, 0, -1) }),
      [foe],
      null,
      2000,
    );
    expect(released).toBe(true);
    expect(bow.isCharging()).toBe(false);
    vi.advanceTimersByTime(200);
    expect(foe.getHealth()).toBe(200 - 85);
  });
});

describe('NPC telegraphed melee windup', () => {
  const windupProfile = {
    attackDamage: 12,
    attackRange: 2,
    attackCooldown: 1.1,
    detectionRange: 14,
    attackWindupSeconds: 0.4,
  };

  it('delays damage during windup and hits when target remains in range', () => {
    const e = new Entity('foe');
    e.setPosition(0, 0, 0);
    const foe = new npc(1, 'foe', 100, e);
    const target = new Entity('player');
    target.setPosition(1, 0, 0);
    const onAttack = vi.fn();

    // First frame enters windup — no instant hit
    foe.updateAI(0.05, target, 1.0, onAttack, windupProfile);
    expect(foe.isWindingUp()).toBe(true);
    expect(onAttack).not.toHaveBeenCalled();

    // Advance through 0.4s windup in 0.05s steps
    for (let i = 1; i <= 8; i++) {
      foe.updateAI(0.05, target, 1.0 + i * 0.05, onAttack, windupProfile);
    }
    expect(foe.isWindingUp()).toBe(false);
    expect(onAttack).toHaveBeenCalledTimes(1);
  });

  it('whiffs when the player dodges out of melee range before windup completes', () => {
    const e = new Entity('foe');
    e.setPosition(0, 0, 0);
    const foe = new npc(1, 'foe', 100, e);
    const target = new Entity('player');
    target.setPosition(1, 0, 0);
    const onAttack = vi.fn();

    foe.updateAI(0.05, target, 1.0, onAttack, windupProfile);
    expect(foe.isWindingUp()).toBe(true);

    // Player dashes away to distance 8
    target.setPosition(8, 0, 0);
    for (let i = 1; i <= 8; i++) {
      foe.updateAI(0.05, target, 1.0 + i * 0.05, onAttack, windupProfile);
    }
    expect(foe.isWindingUp()).toBe(false);
    expect(onAttack).not.toHaveBeenCalled();
  });
});

describe('Combat feedback, SFX, pause menu, and enemy compass', () => {
  afterEach(() => {
    hidePauseMenu();
    removeBattleHUD();
    setSfxMuted(false);
  });

  it('computes directional hit angle and applies horizontal knockback', () => {
    const deg = computeAttackerDirectionDeg(
      new Vec3(0, 0, 0),
      new Vec3(0, 0, -1),
      new Vec3(1, 0, 0),
      new Vec3(5, 0, 0), // attacker to the right
    );
    expect(deg).toBeCloseTo(90, 1);

    const e = new Entity('foe');
    e.setPosition(0, 1, -4);
    const foe = new npc(1, 'foe', 100, e);
    applyNpcKnockback(foe, new Vec3(0, 1, 0), 2);
    expect(foe.getEntity().getPosition().z).toBeCloseTo(-6);
  });

  it('triggers DOM feedback overlays and headless SFX safely', () => {
    createBattleHUD();
    flashCrosshairHit(true);
    expect(document.getElementById('battle-crosshair')?.classList.contains('hit-kill')).toBe(true);

    flashPlayerDamage(45);
    expect(document.getElementById('damage-vignette')).not.toBeNull();
    expect(document.getElementById('damage-direction-indicator')).not.toBeNull();

    spawnFloatingCombatText('-50!', 'bonus');
    expect(document.querySelector('.floating-combat-text--bonus')).not.toBeNull();

    setSfxMuted(true);
    expect(isSfxMuted()).toBe(true);
    expect(() => {
      playSwordSwing();
      playGunShot();
      playBossSpawn();
    }).not.toThrow();
  });

  it('opens and closes pause menu and marks gameplay paused', () => {
    const app = makeFakeApp();
    const camCtrl = { lookSpeed: 0.2, setMouseSensitivity: vi.fn() };
    expect(isPauseMenuVisible()).toBe(false);
    expect(isGameplayPaused()).toBe(false);

    showPauseMenu({ app, getCameraController: () => camCtrl });
    expect(isPauseMenuVisible()).toBe(true);
    expect(isGameplayPaused()).toBe(true);

    togglePauseMenu({ app, getCameraController: () => camCtrl });
    expect(isPauseMenuVisible()).toBe(false);
    expect(isGameplayPaused()).toBe(false);
  });

  it('updates enemy compass distance and hides when no foes remain', () => {
    createBattleHUD();
    const playerEntity = new Entity('cam');
    playerEntity.setPosition(0, 2, 0);

    const foeEntity = new Entity('foe');
    foeEntity.setPosition(0, 2, -25);
    const foe = new npc(1, 'foe', 100, foeEntity);

    updateEnemyCompass(playerEntity, [foe]);
    expect(document.getElementById('hud-enemy-compass')?.style.display).toBe('flex');
    expect(document.getElementById('hud-compass-dist')?.textContent).toBe('25m');

    foe.takeDamage(100);
    updateEnemyCompass(playerEntity, [foe]);
    expect(document.getElementById('hud-enemy-compass')?.style.display).toBe('none');
  });

  it('stacks overlapping emissive overrides without leaving a stuck glow', () => {
    const mat = new StandardMaterial();
    mat.emissive = new Color(0.1, 0.2, 0.3);
    mat.emissiveIntensity = 0.5;
    mat.update = vi.fn();

    const releaseWindup = pushMaterialEmissiveOverride(mat, [1, 0.45, 0.08], 1.3);
    const releaseHit = pushMaterialEmissiveOverride(mat, [1, 0.25, 0.2], 1.4);

    // Windup finishes while hit-flash is still active -> hit-flash remains visible.
    releaseWindup();
    expect(mat.emissive.r).toBeCloseTo(1);
    expect(mat.emissive.g).toBeCloseTo(0.25);

    // Hit-flash finishes -> restores true original emissive, not orange windup.
    releaseHit();
    expect(mat.emissive.r).toBeCloseTo(0.1);
    expect(mat.emissive.g).toBeCloseTo(0.2);
    expect(mat.emissive.b).toBeCloseTo(0.3);
    expect(mat.emissiveIntensity).toBeCloseTo(0.5);
  });

  it('normalizes forward/right vectors horizontally when computing hit direction at steep pitch', () => {
    // Looking steeply downward so forward has small horizontal magnitude.
    const deg = computeAttackerDirectionDeg(
      new Vec3(0, 10, 0),
      new Vec3(0, -0.99, -0.14),
      new Vec3(1, 0, 0),
      new Vec3(5, 0, -5),
    );
    expect(deg).toBeCloseTo(45, 1);
  });

  it('clones shared GLB materials per entity so hitting or winding up one NPC never lights up others', () => {
    vi.useFakeTimers();
    try {
      const sharedMat = new StandardMaterial();
      sharedMat.emissive = new Color(0, 0, 0);
      sharedMat.emissiveIntensity = 1;
      sharedMat.update = vi.fn();
      const sharedDestroy = vi.spyOn(sharedMat, 'destroy');

      const makeNpcWithSharedMat = (id: number) => {
        const root = new Entity(`npc-${id}`);
        const child = new Entity('mesh');
        const mi = { material: sharedMat };
        (child as any).render = { meshInstances: [mi] };
        root.addChild(child);
        return { unit: new npc(id, 'foe', 100, root), mi };
      };

      const a = makeNpcWithSharedMat(1);
      const b = makeNpcWithSharedMat(2);

      // Hit flash on A must only glow A, never B or the shared GLB material.
      flashNpcHit(a.unit.getEntity(), 100);
      expect(a.mi.material).not.toBe(sharedMat);
      expect(b.mi.material).toBe(sharedMat);
      expect(a.mi.material.emissive.r).toBeCloseTo(1);
      expect(b.mi.material.emissive.r).toBeCloseTo(0);

      // Attack windup on B clones B's material independently from A and sharedMat.
      const target = new Entity('player');
      target.setPosition(1, 0, 0);
      b.unit.updateAI(0.05, target, 1.0, vi.fn(), {
        attackDamage: 12,
        attackRange: 2,
        attackCooldown: 1,
        detectionRange: 10,
        attackWindupSeconds: 0.4,
      });
      expect(b.mi.material).not.toBe(sharedMat);
      expect(b.mi.material).not.toBe(a.mi.material);
      expect(b.mi.material.emissive.g).toBeCloseTo(0.45);
      expect(a.mi.material.emissive.g).toBeCloseTo(0.25);
      expect(sharedMat.emissive.r).toBeCloseTo(0);

      // After hit flash expires, A restores cleanly to original black emissive.
      vi.advanceTimersByTime(120);
      expect(a.mi.material.emissive.r).toBeCloseTo(0);
      expect(a.mi.material.emissive.g).toBeCloseTo(0);

      // Destroying A cleans up A's clone without destroying sharedMat or B's clone.
      const aDestroy = vi.spyOn(a.mi.material, 'destroy');
      flashNpcHit(a.unit.getEntity(), 100);
      a.unit.getEntity().destroy();
      expect(aDestroy).toHaveBeenCalledTimes(1);
      expect(sharedDestroy).not.toHaveBeenCalled();

      // Late flash timer after destroy must not throw.
      expect(() => vi.advanceTimersByTime(150)).not.toThrow();
    } finally {
      vi.useRealTimers();
    }
  });
});
