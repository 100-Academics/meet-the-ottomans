import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Entity, StandardMaterial, Vec3 } from 'playcanvas';
import { Player } from '@/player/player';
import { Bow } from '@/player/weapon/bow';
import { Gun } from '@/player/weapon/gun';
import { Weapon, isHeadshotPoint } from '@/player/weapon/weapon';
import { DEFAULT_WEAPON_STATS, getWeaponSpecialInfo } from '@/player/weapon/weaponLoadout';
import { getWeaponEraVariant, WEAPON_ERA_VARIANTS, type WeaponEraId } from '@/player/weapon/weaponEras';
import { getWeaponViewmodelSvg } from '@/player/weapon/weaponViewmodels';
import { npc } from '@/world/npc/npc';
import { createBattleHUD, removeBattleHUD, updateBattleHUD } from '@/util/battleHUD';
import { wireBattleAttackAndPause } from '@/util/battleSceneSetup';
import { applyNpcBurn, flashCrosshairHit, spawnFloatingCombatText } from '@/util/combatFeedback';
import {
  applyProceduralBuildingMaterials,
  BUILDING_PALETTES,
  getBuildingPaletteForModel,
  isBuildingNodeName,
  resolveBuildingPaletteKey,
} from '@/util/buildingMaterials';
import { playHeadshot, setSfxMuted } from '@/util/soundEffects';
import { spawnProjectile } from '@/util/projectile';

function makeFakeApp() {
  return {
    root: new Entity('root'),
    systems: {},
    graphicsDevice: { canvas: { clientWidth: 1280, clientHeight: 720 } },
    mouse: { enablePointerLock: vi.fn(), on: vi.fn(), off: vi.fn() },
  } as any;
}

function makeNpcWithBounds(id: number, pos: Vec3, minY: number, maxY: number, maxHp = 200): npc {
  const e = new Entity(`npc-${id}`);
  e.setPosition(pos);
  const aabb = {
    getMin: () => new Vec3(pos.x - 0.5, minY, pos.z - 0.5),
    getMax: () => new Vec3(pos.x + 0.5, maxY, pos.z + 0.5),
  };
  (e as any).render = { meshInstances: [{ aabb }] };
  return new npc(id, 'foe', maxHp, e);
}

describe('Headshot detection', () => {
  it('detects hits in the upper head zone of an NPC bounding box and rejects body/leg hits', () => {
    const unit = makeNpcWithBounds(1, new Vec3(0, 1, -5), 0, 2);

    // Legs & chest -> body shot
    expect(isHeadshotPoint(unit, new Vec3(0, 0.4, -5))).toBe(false);
    expect(isHeadshotPoint(unit, new Vec3(0, 1.2, -5))).toBe(false);
    // Just below threshold (0.66 * 2 = 1.32)
    expect(isHeadshotPoint(unit, new Vec3(0, 1.28, -5))).toBe(false);
    // Head / helmet area -> headshot
    expect(isHeadshotPoint(unit, new Vec3(0, 1.4, -5))).toBe(true);
    expect(isHeadshotPoint(unit, new Vec3(0, 1.98, -5))).toBe(true);
    // Far above model -> not a valid headshot
    expect(isHeadshotPoint(unit, new Vec3(0, 5.0, -5))).toBe(false);
    // Null/missing hit point -> false
    expect(isHeadshotPoint(unit, null)).toBe(false);
  });

  it('scales properly for taller boss bounding boxes and returns headshot metadata from Weapon.getClickedNpcHitInRange', () => {
    const boss = makeNpcWithBounds(10, new Vec3(0, 0, -10), 0, 10, 1000);
    // For a 10m boss, torso at y=5 is body; head at y=8.2 is headshot.
    expect(isHeadshotPoint(boss, new Vec3(0, 5.0, -10))).toBe(false);
    expect(isHeadshotPoint(boss, new Vec3(0, 8.2, -10))).toBe(true);

    const cam = new Entity('cam');
    cam.setPosition(0, 2, 0);
    (cam as any).camera = {
      nearClip: 0.1,
      farClip: 1000,
      screenToWorld: (x: number, y: number, z: number) => new Vec3(x, y, z),
    };
    const app = {
      systems: {
        rigidbody: {
          raycastFirst: () => ({ entity: boss.getEntity(), point: new Vec3(0, 8.5, -10) }),
        },
      },
    } as any;

    const hit = Weapon.getClickedNpcHitInRange(app, cam, 640, 360, [boss], 100);
    expect(hit).not.toBeNull();
    expect(hit?.npc).toBe(boss);
    expect(hit?.isHeadshot).toBe(true);
    expect(hit?.point?.y).toBeCloseTo(8.5);
    expect(Weapon.getClickedNpcInRange(app, cam, 640, 360, [boss], 100)).toBe(boss);
  });

  it('applies headshot feedback DOM state and headless SFX safely', () => {
    createBattleHUD();
    flashCrosshairHit(false, true);
    expect(document.getElementById('battle-crosshair')?.classList.contains('hit-headshot')).toBe(true);

    spawnFloatingCombatText('HEADSHOT -100!', 'headshot');
    expect(document.querySelector('.floating-combat-text--headshot')).not.toBeNull();

    setSfxMuted(true);
    expect(() => playHeadshot()).not.toThrow();
    setSfxMuted(false);
    removeBattleHUD();
  });
});

describe('Weapon specials', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(Entity.prototype, 'addComponent').mockImplementation(function () {
      return undefined as any;
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    removeBattleHUD();
  });

  it('exposes special metadata for all 4 weapons and displays it on the Battle HUD', () => {
    expect(getWeaponSpecialInfo('Sword').label).toBe('Lifesteal');
    expect(getWeaponSpecialInfo('Gun').label).toBe('Headshot Chain');
    expect(getWeaponSpecialInfo('Bow').label).toBe('Piercing');
    expect(getWeaponSpecialInfo('Musket').label).toBe('Shrapnel');

    const app = makeFakeApp();
    const player = new Player(app, new Vec3(0, 2, 0));
    createBattleHUD();
    updateBattleHUD(player);
    expect(document.getElementById('hud-weapon-special')?.textContent).toContain('Lifesteal');

    player.equipWeapon(2);
    updateBattleHUD(player);
    expect(document.getElementById('hud-weapon-special')?.textContent).toContain('Headshot Chain');

    player.equipWeapon(3);
    updateBattleHUD(player);
    expect(document.getElementById('hud-weapon-special')?.textContent).toContain('Piercing');

    player.equipWeapon(4);
    updateBattleHUD(player);
    expect(document.getElementById('hud-weapon-special')?.textContent).toContain('Shrapnel');
  });

  it('only grants alt fires to rapid-fire guns (Burst Fire) and long rifles (Scope)', () => {
    const app = makeFakeApp();
    const player = new Player(app, new Vec3(0, 2, 0));
    createBattleHUD();

    // Sword, Bow, Musket, Flintlock have no alt fire and never trigger fake effects or cooldowns.
    for (const slot of [1, 3, 4, 9] as const) {
      player.equipWeapon(slot);
      expect(player.getAltFireLabel()).toBeNull();
      const target = makeNpcWithBounds(10 + slot, new Vec3(0, 0, -10), 0, 2, 300);
      const nearby = makeNpcWithBounds(20 + slot, new Vec3(10, 0, -10), 0, 2, 300);
      player.attack(target, [target, nearby], new Vec3(0, 0.8, -10), true);
      expect(target.getHealth()).toBe(300);
      expect(nearby.getHealth()).toBe(300);
      expect(player.getAltCooldown()).toBe(0);
      updateBattleHUD(player);
      expect(document.getElementById('hud-alt')?.style.display).toBe('none');
    }

    // Gun (slot 2) alt fire is a 3-round Burst Fire costing 3x heat on a 3s cooldown.
    player.equipWeapon(2);
    expect(player.getAltFireLabel()).toBe('Burst Fire');
    const gun = player.getEquippedWeapon() as Gun;
    const burstTarget = makeNpcWithBounds(1, new Vec3(0, 0, -10), 0, 2, 300);
    app.root.addChild(burstTarget.getEntity());
    player.attack(burstTarget, [burstTarget], new Vec3(0, 0.8, -10), true);
    expect(burstTarget.getHealth()).toBe(300 - DEFAULT_WEAPON_STATS.gun.damage * 3);
    expect(gun.getHeat()).toBeCloseTo(DEFAULT_WEAPON_STATS.gun.heatPerShot * 3, 1);
    expect(player.getAltCooldown()).toBeGreaterThan(2);
    updateBattleHUD(player);
    expect(document.getElementById('hud-alt')?.textContent).toContain('Burst Fire');

    // Gun alt cooldown does not block Long Rifle scoping.
    player.equipWeapon(0);
    expect(player.getAltFireLabel()).toBe('Scope');
    expect(player.getAltCooldown()).toBe(0);
    const cam = player.getCameraEntity() as any;
    cam.camera = { fov: 90 };
    player.setScoped(true);
    expect(player.isScoped()).toBe(true);
    expect(cam.camera.fov).toBeLessThan(90);
    updateBattleHUD(player);
    expect(document.getElementById('hud-scope-overlay')?.classList.contains('active')).toBe(true);
    expect(document.getElementById('hud-alt')?.textContent).toContain('Hold RMB | Scope');

    // Swapping off slot 0 cleanly exits scope and restores FOV.
    player.equipWeapon(1);
    expect(player.isScoped()).toBe(false);
    expect(cam.camera.fov).toBe(90);
  });

  it('gives Long Rifle doubled damage (170) with no ricochet on primary or alt fire', () => {
    const player = new Player(makeFakeApp(), new Vec3(0, 2, 0));
    player.equipWeapon(0);
    const cam = player.getCameraEntity() as any;
    cam.camera = { fov: 90 };
    const target = makeNpcWithBounds(1, new Vec3(0, 0, -10), 0, 2, 600);
    const other = makeNpcWithBounds(2, new Vec3(5, 0, -10), 0, 2, 300);

    // Headshot deals 170 * 2 = 340 and never ricochets.
    player.attack(target, [target, other], new Vec3(0, 1.8, -10));
    expect(target.getHealth()).toBe(260);
    expect(other.getHealth()).toBe(300);

    // Alt attack scopes instead of firing a ricochet shot.
    player.getEquippedWeapon().resetCooldown();
    player.attack(target, [target, other], new Vec3(0, 0.8, -10), true);
    expect(player.isScoped()).toBe(true);
    expect(target.getHealth()).toBe(260);
    expect(other.getHealth()).toBe(300);
  });

  it('updates weapon names, designs, heat meter, and slot availability by battle timeline', () => {
    const app = makeFakeApp();
    const player = new Player(app, new Vec3(0, 2, 0));
    createBattleHUD();

    // Medieval (1241): no Flintlock or Long Rifle, bronze Hand Cannon instead of Musket.
    player.setWeaponEra(1, 1241);
    expect(player.isWeaponSlotAvailable(9)).toBe(false);
    expect(player.isWeaponSlotAvailable(0)).toBe(false);
    player.equipWeapon(4);
    expect(player.getEquippedWeaponName()).toBe('Hand Cannon');
    player.equipWeapon(9);
    expect(player.getEquippedWeaponName()).toBe('Hand Cannon'); // blocked
    updateBattleHUD(player);
    expect(document.getElementById('hud-sidearm-hint')?.style.display).toBe('none');
    expect(document.getElementById('hud-weapon-special')?.textContent).toContain('Shrapnel');

    // Late medieval (1415): Longbow.
    player.setWeaponEra(2, 1415);
    player.equipWeapon(3);
    expect(player.getEquippedWeaponName()).toBe('Longbow');

    // Civil War / Percussion (1863): Revolver + Sharps Rifle + Lever Repeater + Coach Gun.
    player.setWeaponEra(4, 1863);
    expect(player.getWeaponSlotName(9)).toBe('Revolver');
    expect(player.getWeaponSlotName(0)).toBe('Sharps Rifle');
    expect(player.getWeaponSlotName(2)).toBe('Lever Repeater');
    expect(player.getWeaponSlotName(4)).toBe('Coach Gun');

    // Modern (2023): no flintlocks — Tactical Pistol, Sniper Rifle, Modern Carbine, Grenade Launcher.
    player.setWeaponEra(7, 2023);
    expect(player.isWeaponSlotAvailable(9)).toBe(true);
    expect(player.isWeaponSlotAvailable(0)).toBe(true);
    expect(player.getWeaponSlotName(9)).toBe('Tactical Pistol');
    expect(player.getWeaponSlotName(0)).toBe('Sniper Rifle');
    player.equipWeapon(2);
    expect(player.getEquippedWeaponName()).toBe('Modern Carbine');
    const carbine = player.getEquippedWeapon() as Gun;
    carbine.shoot(app, new Vec3(0, 2, 0), new Vec3(0, 0, -1));
    updateBattleHUD(player);
    expect(document.getElementById('hud-sidearm-hint')?.textContent).toBe('[9] Tactical Pistol | [0] Sniper Rifle');
    expect(document.getElementById('hud-weapon-special')?.textContent).toContain('Headshot Chain');
    expect(document.getElementById('hud-weapon-meter-wrap')?.style.display).toBe('flex');

    // Upgraded weapon concepts have distinct SVG viewmodel designs.
    expect(getWeaponViewmodelSvg('tacticalPistol')).not.toBe(getWeaponViewmodelSvg('flintlockPistol'));
    expect(getWeaponViewmodelSvg('sniperRifle')).not.toBe(getWeaponViewmodelSvg('longRifle'));
    expect(getWeaponViewmodelSvg('handCannon')).not.toBe(getWeaponViewmodelSvg('musket'));
    expect(getWeaponViewmodelSvg('grenadeLauncherModern')).not.toBe(getWeaponViewmodelSvg('musket'));
    expect(getWeaponViewmodelSvg('compoundBowModern')).not.toBe(getWeaponViewmodelSvg('recurveBow'));
    expect(getWeaponViewmodelSvg('tacticalKnife')).not.toBe(getWeaponViewmodelSvg('kilij'));

    for (const era of Object.keys(WEAPON_ERA_VARIANTS) as WeaponEraId[]) {
      for (const slot of [1, 2, 3, 4, 9, 0] as const) {
        const variant = getWeaponEraVariant(slot, era);
        expect(getWeaponViewmodelSvg(variant.viewmodelId)).toContain('<svg');
      }
    }
  });

  it('Gun/SMG deals low rapid damage, never vents heat or instant-reloads, and keeps ricochet', () => {
    const app = makeFakeApp();
    const player = new Player(app, new Vec3(0, 2, 0));
    player.equipWeapon(2);
    const gun = player.getEquippedWeapon() as Gun;
    expect(gun.getDamage()).toBe(12);
    expect(gun.getCooldownSeconds()).toBe(0.06);

    const primary = makeNpcWithBounds(1, new Vec3(0, 0, -10), 0, 2, 300);
    const nearby = makeNpcWithBounds(2, new Vec3(5, 0, -10), 0, 2, 200);
    const far = makeNpcWithBounds(3, new Vec3(40, 0, -10), 0, 2, 200);
    app.root.addChild(primary.getEntity());
    app.root.addChild(nearby.getEntity());
    app.root.addChild(far.getEntity());

    // Aimed headshot at y=1.8 -> 12 * 2 = 24 dmg, adds full heat (no vent!), boosted ricochet 50% (12 dmg) to nearby.
    player.attack(primary, [primary, nearby, far], new Vec3(0, 1.8, -10));
    expect(primary.getHealth()).toBe(276);
    expect(nearby.getHealth()).toBe(188);
    expect(far.getHealth()).toBe(200);
    expect(gun.getHeat()).toBeCloseTo(DEFAULT_WEAPON_STATS.gun.heatPerShot, 3);
    // Without holding fire, headshot does NOT start a chain or grant instant next bullet.
    expect(gun.getHeadshotChain()).toBe(0);
    player.attack(primary, [primary, nearby, far], new Vec3(0, 0.8, -10));
    expect(primary.getHealth()).toBe(276);

    // Waiting out cooldown and killing a foe on headshot still adds heat (no kill/headshot vent).
    vi.advanceTimersByTime(60);
    const weak = makeNpcWithBounds(4, new Vec3(0, 0, -10), 0, 2, 20);
    app.root.addChild(weak.getEntity());
    const heatBefore = gun.getHeat();
    player.attack(weak, [weak], new Vec3(0, 1.8, -10));
    expect(weak.isAlive()).toBe(false);
    expect(gun.getHeat()).toBeGreaterThan(heatBefore);

    // Burst fire (RMB) also never vents heat or resets cooldown.
    vi.advanceTimersByTime(60);
    const burstHeatBefore = gun.getHeat();
    player.attack(primary, [primary], new Vec3(0, 1.8, -10), true);
    expect(gun.getHeat()).toBeGreaterThan(burstHeatBefore);
    player.attack(primary, [primary], new Vec3(0, 0.8, -10));
    expect(primary.getHealth()).toBe(276 - DEFAULT_WEAPON_STATS.gun.damage * 2 * 3);
  });

  it('Gun/SMG hold-to-fire headshot chain ramps damage & fire rate, breaks on release/miss/body, and overheats', () => {
    const app = makeFakeApp();
    const player = new Player(app, new Vec3(0, 2, 0));
    player.equipWeapon(2);
    const gun = player.getEquippedWeapon() as Gun;
    const target = makeNpcWithBounds(1, new Vec3(0, 0, -10), 0, 2, 5000);
    app.root.addChild(target.getEntity());

    // Begin holding fire -> chain starts at 0.
    expect(player.beginGunAutoFire()).toBe(true);
    // HS #1: 12 * 2 * 1.00 = 24 dmg, chain -> 1, cooldown shrinks below 60ms (~53.6ms).
    player.attack(target, [target], new Vec3(0, 1.8, -10));
    expect(target.getHealth()).toBe(4976);
    expect(gun.getHeadshotChain()).toBe(1);
    expect(gun.getEffectiveCooldownSeconds()).toBeLessThan(0.06);

    // Advance 54ms (< base 60ms!) -> HS #2 fires because ROF sped up! 12 * 2 * 1.15 = 28 dmg, chain -> 2.
    vi.advanceTimersByTime(54);
    player.attack(target, [target], new Vec3(0, 1.8, -10));
    expect(target.getHealth()).toBe(4976 - 28);
    expect(gun.getHeadshotChain()).toBe(2);

    // Body shot breaks the chain and deals base 1x body damage (12).
    vi.advanceTimersByTime(60);
    const hpBeforeBody = target.getHealth();
    player.attack(target, [target], new Vec3(0, 0.8, -10));
    expect(target.getHealth()).toBe(hpBeforeBody - 12);
    expect(gun.getHeadshotChain()).toBe(0);
    expect(gun.getEffectiveCooldownSeconds()).toBe(0.06);

    // Rebuild chain, then miss -> breaks the chain.
    vi.advanceTimersByTime(60);
    player.attack(target, [target], new Vec3(0, 1.8, -10));
    expect(gun.getHeadshotChain()).toBe(1);
    vi.advanceTimersByTime(60);
    player.attack(null, [target], null);
    expect(gun.getHeadshotChain()).toBe(0);

    // Rebuild chain, then release button -> breaks the chain.
    vi.advanceTimersByTime(60);
    player.attack(target, [target], new Vec3(0, 1.8, -10));
    expect(gun.getHeadshotChain()).toBe(1);
    player.endGunAutoFire();
    expect(gun.getHeadshotChain()).toBe(0);
    expect(player.isGunAutoFiring()).toBe(false);

    // Pure 100% headshots while holding fire are GUARANTEED to overheat and break the chain!
    vi.advanceTimersByTime(2000); // cool completely
    expect(gun.getHeat()).toBe(0);
    player.beginGunAutoFire();
    let sawOverheat = false;
    for (let i = 0; i < 40; i++) {
      player.attack(target, [target], new Vec3(0, 1.8, -10));
      if (gun.isOverheated()) {
        sawOverheat = true;
        break;
      }
      vi.advanceTimersByTime(Math.ceil(gun.getEffectiveCooldownSeconds() * 1000));
    }
    expect(sawOverheat).toBe(true);
    expect(gun.getHeadshotChain()).toBe(0);
    player.endGunAutoFire();
  });

  it('wireBattleAttackAndPause supports hold-to-fire for SMG and resets chain on mouseup', () => {
    const handlers: Record<string, Array<(...args: any[]) => void>> = {};
    const makeEmitter = () => ({
      on: vi.fn((event: string, fn: (...args: any[]) => void) => {
        (handlers[event] ??= []).push(fn);
      }),
      off: vi.fn(),
      disableContextMenu: vi.fn(),
      enableContextMenu: vi.fn(),
    });
    const app = {
      root: new Entity('root'),
      systems: {},
      graphicsDevice: { canvas: { clientWidth: 1280, clientHeight: 720 } },
      mouse: makeEmitter(),
      keyboard: makeEmitter(),
      on: vi.fn((event: string, fn: (...args: any[]) => void) => {
        (handlers[`app:${event}`] ??= []).push(fn);
      }),
      off: vi.fn(),
    } as any;

    const player = new Player(app, new Vec3(0, 2, 0));
    player.equipWeapon(2);
    const target = makeNpcWithBounds(1, new Vec3(0, 0, -10), 0, 2, 500);
    app.root.addChild(target.getEntity());
    const camCtrl = {
      getClickedNpcHitInRange: () => ({ npc: target, point: new Vec3(0, 1.8, -10), isHeadshot: true }),
      getClickedNpcInRange: () => target,
    };
    vi.spyOn(player, 'getCameraController').mockReturnValue(camCtrl as any);

    createBattleHUD();
    wireBattleAttackAndPause(app, player, [target]);

    // Press and hold left mouse -> fires shot 1 immediately.
    handlers.mousedown.forEach((fn) => fn({ x: 640, y: 360, button: 0 }));
    expect(player.isGunAutoFiring()).toBe(true);
    expect(target.getHealth()).toBe(476); // 500 - 24
    const gun = player.getEquippedWeapon() as Gun;
    expect(gun.getHeadshotChain()).toBe(1);

    // Hold through cooldown -> update loop automatically fires shot 2 with chain multiplier (28 dmg)!
    vi.advanceTimersByTime(55);
    handlers['app:update'].forEach((fn) => fn(0.055));
    expect(target.getHealth()).toBe(448); // 476 - 28
    expect(gun.getHeadshotChain()).toBe(2);
    expect(document.getElementById('hud-weapon-meter-label')?.textContent).toContain('x1.30 (2)');

    // Release mouse -> stops auto-fire and breaks chain.
    handlers.mouseup.forEach((fn) => fn({ x: 640, y: 360, button: 0 }));
    expect(player.isGunAutoFiring()).toBe(false);
    expect(gun.getHeadshotChain()).toBe(0);
    vi.advanceTimersByTime(200);
    handlers['app:update'].forEach((fn) => fn(0.05));
    expect(target.getHealth()).toBe(448);
  });

  it('Gun.coolHeat clears overheat lockout when heat drops below 100', () => {
    const app = makeFakeApp();
    const gun = new Gun(50, 1000, 6, 'Gun', 0.01);
    for (let i = 0; i < 6; i++) {
      gun.shoot(app, new Vec3(0, 0, 0), new Vec3(0, 0, -1));
      vi.advanceTimersByTime(15);
    }
    expect(gun.isOverheated()).toBe(true);
    gun.coolHeat(25);
    expect(gun.isOverheated()).toBe(false);
    expect(gun.getHeat()).toBeLessThan(100);
  });

  it('Musket deals normal splash damage on body shot and LARGE splash blast on headshot', () => {
    const app = makeFakeApp();
    const player = new Player(app, new Vec3(0, 2, 0));
    player.equipWeapon(4);

    // Body shot: 6m radius, 35% splash.
    const primary = makeNpcWithBounds(1, new Vec3(0, 0, -15), 0, 2, 1000);
    const close = makeNpcWithBounds(2, new Vec3(4, 0, -15), 0, 2, 400);
    const mid = makeNpcWithBounds(3, new Vec3(10, 0, -15), 0, 2, 400);
    const outside = makeNpcWithBounds(4, new Vec3(20, 0, -15), 0, 2, 400);
    for (const f of [primary, close, mid, outside]) app.root.addChild(f.getEntity());

    player.attack(primary, [primary, close, mid, outside], new Vec3(0, 0.8, -15));
    expect(primary.getHealth()).toBe(1000 - DEFAULT_WEAPON_STATS.musket.damage);
    const baseSplash = Math.round(
      DEFAULT_WEAPON_STATS.musket.damage * DEFAULT_WEAPON_STATS.musket.blastDamageMultiplier,
    );
    expect(close.getHealth()).toBe(400 - baseSplash);
    expect(mid.getHealth()).toBe(400); // outside 6m base radius
    expect(outside.getHealth()).toBe(400);

    // Wait out 1.2s reload (body shot did NOT instant reload).
    player.attack(primary, [primary, close, mid, outside], new Vec3(0, 0.8, -15));
    expect(primary.getHealth()).toBe(1000 - DEFAULT_WEAPON_STATS.musket.damage);
    vi.advanceTimersByTime(1250);

    // Headshot: 14m radius, 80% of headshot dmg (280 * 0.8 = 224) — hits `close` AND `mid`, NOT `outside`!
    player.attack(primary, [primary, close, mid, outside], new Vec3(0, 1.8, -15));
    const hsDmg = DEFAULT_WEAPON_STATS.musket.damage * 2;
    const megaSplash = Math.round(hsDmg * DEFAULT_WEAPON_STATS.musket.headshotBlastDamageMultiplier);
    expect(primary.getHealth()).toBe(1000 - DEFAULT_WEAPON_STATS.musket.damage - hsDmg);
    expect(mid.getHealth()).toBe(400 - megaSplash);
    expect(outside.getHealth()).toBe(400);
    // Musket headshot triggers mega splash, NOT instant reload.
    player.attack(primary, [primary, close, mid, outside], new Vec3(0, 0.8, -15));
    expect(primary.getHealth()).toBe(1000 - DEFAULT_WEAPON_STATS.musket.damage - hsDmg);
  });

  it('Bow headshot dynamically expands pierce mid-flight through 4 extra foes', () => {
    const app = makeFakeApp();
    const foes = [
      makeNpcWithBounds(1, new Vec3(0, 0, -3), 0, 2, 400),
      makeNpcWithBounds(2, new Vec3(0, 0, -6), 0, 2, 400),
      makeNpcWithBounds(3, new Vec3(0, 0, -9), 0, 2, 400),
      makeNpcWithBounds(4, new Vec3(0, 0, -12), 0, 2, 400),
      makeNpcWithBounds(5, new Vec3(0, 0, -15), 0, 2, 400),
      makeNpcWithBounds(6, new Vec3(0, 0, -18), 0, 2, 400),
    ];
    for (const f of foes) app.root.addChild(f.getEntity());

    const hitIndices: number[] = [];
    const bow = new Bow(55, 200, 20, 250, {
      maxChargeMs: 650,
      minChargeMultiplier: 0.4,
      maxChargeMultiplier: 1.9,
      gravity: 0,
    });
    expect(bow.startDraw(1000)).toBe(true);
    // Partial draw shot aimed at head height (y=1.7) -> headshot boosts maxHits from 1 -> 5!
    expect(bow.releaseDraw(
      app,
      () => ({ origin: new Vec3(0, 1.7, 0), direction: new Vec3(0, 0, -1) }),
      foes,
      null,
      1100,
      {
        fireChargeThreshold: 0.85,
        maxPierceTargets: 1,
        pierceDamageMultiplier: 0.7,
        headshotExtraPierceTargets: 4,
        headshotPierceDamageMultiplier: 0.9,
        onHitNpc: (_hit, _dmg, _killed, details) => {
          hitIndices.push(details.hitIndex);
        },
      },
    )).toBe(true);

    vi.advanceTimersByTime(800);
    // Primary + 4 extra pierced foes (5 total); 6th foe untouched.
    expect(hitIndices).toEqual([0, 1, 2, 3, 4]);
    expect(foes[5].getHealth()).toBe(400);
  });

  it('Bow arrow gains projectile velocity per headshot and does not gain speed on body shots', () => {
    const app = makeFakeApp();
    const headFoes = [
      makeNpcWithBounds(1, new Vec3(0, 0, -4), 0, 2, 400),
      makeNpcWithBounds(2, new Vec3(0, 0, -8), 0, 2, 400),
      makeNpcWithBounds(3, new Vec3(0, 0, -12), 0, 2, 400),
    ];
    for (const f of headFoes) app.root.addChild(f.getEntity());

    const speeds: number[] = [];
    const bow = new Bow(55, 200, 20, 250, {
      maxChargeMs: 650,
      minChargeMultiplier: 0.4,
      maxChargeMultiplier: 1.9,
      minArrowSpeed: 28,
      maxArrowSpeed: 65,
      gravity: 0,
    });
    expect(bow.startDraw(1000)).toBe(true);
    expect(bow.releaseDraw(
      app,
      () => ({ origin: new Vec3(0, 1.7, 0), direction: new Vec3(0, 0, -1) }),
      headFoes,
      null,
      1650, // full charge -> base speed 65
      {
        fireChargeThreshold: 0.85,
        maxPierceTargets: 1,
        pierceDamageMultiplier: 0.7,
        headshotExtraPierceTargets: 4,
        headshotPierceDamageMultiplier: 0.9,
        headshotSpeedBonus: DEFAULT_WEAPON_STATS.bow.headshotSpeedBonus,
        onHitNpc: (_hit, _dmg, _killed, details) => {
          speeds.push(details.arrowSpeed);
        },
      },
    )).toBe(true);

    vi.advanceTimersByTime(600);
    const bonus = DEFAULT_WEAPON_STATS.bow.headshotSpeedBonus;
    expect(speeds.length).toBe(3);
    expect(speeds[0]).toBeCloseTo(65 + bonus, 3);
    expect(speeds[1]).toBeCloseTo(65 + bonus * 2, 3);
    expect(speeds[2]).toBeCloseTo(65 + bonus * 3, 3);

    // Body shot does not increase arrow speed.
    const bodyFoes = [
      makeNpcWithBounds(10, new Vec3(0, 0, -4), 0, 2, 400),
      makeNpcWithBounds(11, new Vec3(0, 0, -8), 0, 2, 400),
    ];
    for (const f of bodyFoes) app.root.addChild(f.getEntity());
    const bodySpeeds: number[] = [];
    const bodyBow = new Bow(55, 200, 20, 250, {
      maxChargeMs: 650,
      minChargeMultiplier: 0.4,
      maxChargeMultiplier: 1.9,
      minArrowSpeed: 28,
      maxArrowSpeed: 65,
      gravity: 0,
    });
    expect(bodyBow.startDraw(2000)).toBe(true);
    expect(bodyBow.releaseDraw(
      app,
      () => ({ origin: new Vec3(0, 0.8, 0), direction: new Vec3(0, 0, -1) }),
      bodyFoes,
      null,
      2650,
      {
        fireChargeThreshold: 0.85,
        maxPierceTargets: 1,
        headshotSpeedBonus: bonus,
        onHitNpc: (_hit, _dmg, _killed, details) => {
          bodySpeeds.push(details.arrowSpeed);
        },
      },
    )).toBe(true);
    vi.advanceTimersByTime(600);
    expect(bodySpeeds.length).toBe(2);
    expect(bodySpeeds[0]).toBeCloseTo(65, 3);
    expect(bodySpeeds[1]).toBeCloseTo(65, 3);
  });

  it('spawnProjectile uses FirstPersonCamera downward bounds instead of above-head box', () => {
    const app = makeFakeApp();
    const playerEntity = new Entity('player-camera');
    playerEntity.setPosition(0, 2.0, -4); // eyeY = 2.0, feetY = 0.0
    (playerEntity as any).script = { FirstPersonCamera: { playerHeight: 2.0 } };
    app.root.addChild(playerEntity);

    const onHitHigh = vi.fn();
    spawnProjectile(app, {
      name: 'bullet-high',
      origin: new Vec3(0, 3.5, 0), // 1.5m above player's head
      direction: new Vec3(0, 0, -1),
      speed: 40,
      maxRange: 10,
      gravity: 0,
      targets: [{ entity: playerEntity, hitRadius: 1.2, onHit: onHitHigh }],
    });

    const onHitBody = vi.fn();
    spawnProjectile(app, {
      name: 'bullet-body',
      origin: new Vec3(0, 1.0, 0), // torso height (between feet 0 and eye 2)
      direction: new Vec3(0, 0, -1),
      speed: 40,
      maxRange: 10,
      gravity: 0,
      targets: [{ entity: playerEntity, hitRadius: 1.2, onHit: onHitBody }],
    });

    vi.advanceTimersByTime(300);
    expect(onHitHigh).not.toHaveBeenCalled();
    expect(onHitBody).toHaveBeenCalledTimes(1);
  });

  it('applyNpcBurn deals timed ticks without stacking duplicate intervals', () => {
    const app = makeFakeApp();
    const target = makeNpcWithBounds(1, new Vec3(0, 0, -5), 0, 2, 100);
    app.root.addChild(target.getEntity());

    applyNpcBurn(app, target, { tickDamage: 8, ticks: 3, intervalMs: 500 });
    // Re-applying immediately must replace (not double-stack) the burn timer.
    applyNpcBurn(app, target, { tickDamage: 8, ticks: 3, intervalMs: 500 });

    vi.advanceTimersByTime(1600);
    expect(target.getHealth()).toBe(100 - 24);
  });

  it('Sword keeps Lifesteal heal-on-kill and awards 2x headshot without altering cooldown rules', () => {
    const app = makeFakeApp();
    const player = new Player(app, new Vec3(0, 2, 0));
    player.takeDamage(40);
    expect(player.getHealth()).toBe(60);

    const target = makeNpcWithBounds(1, new Vec3(0, 0, -3), 0, 2, 60);
    app.root.addChild(target.getEntity());

    // Aimed headshot with Sword: 30 * 2 = 60 -> kills 60 HP foe in 1 swing and heals +15 HP.
    player.attack(target, [target], new Vec3(0, 1.85, -3));
    expect(target.isAlive()).toBe(false);
    expect(player.getHealth()).toBe(60 + DEFAULT_WEAPON_STATS.sword.killHealAmount);
  });
});

describe('Procedural building materials', () => {
  it('detects BlenderGIS Areas:building node names and ignores terrain/tree nodes', () => {
    expect(isBuildingNodeName('Areas:building')).toBe(true);
    expect(isBuildingNodeName('Areas:building.001')).toBe(true);
    expect(isBuildingNodeName('areas:building.006')).toBe(true);
    expect(isBuildingNodeName('EXPORT_GOOGLE_SAT_WM')).toBe(false);
    expect(isBuildingNodeName('leaves')).toBe(false);
    expect(isBuildingNodeName('tree')).toBe(false);
    expect(isBuildingNodeName(undefined)).toBe(false);
  });

  it('selects era-appropriate building palettes for all 9 battlefields with houses', () => {
    expect(resolveBuildingPaletteKey('/world/battlefields/Constantinople.glb')).toBe('constantinople');
    expect(resolveBuildingPaletteKey('/world/battlefields/Vienna.glb')).toBe('vienna');
    expect(resolveBuildingPaletteKey('/world/battlefields/Agincourt.glb')).toBe('medieval');
    expect(resolveBuildingPaletteKey('/world/battlefields/Orleans.glb')).toBe('orleans');
    expect(resolveBuildingPaletteKey('/world/battlefields/Gettysburg.glb')).toBe('colonial');
    expect(resolveBuildingPaletteKey('/world/battlefields/Austerlitz.glb')).toBe('austerlitz');
    expect(resolveBuildingPaletteKey('/world/battlefields/Stalingrad.glb')).toBe('stalingrad');
    expect(resolveBuildingPaletteKey('/world/battlefields/Kyiv.glb')).toBe('concrete');
    expect(resolveBuildingPaletteKey('/world/battlefields/Saigon.glb')).toBe('tropical');

    for (const key of Object.keys(BUILDING_PALETTES)) {
      const p = getBuildingPaletteForModel(`/world/battlefields/${key}.glb`);
      expect(p.wallTileMeters).toBeGreaterThan(0);
      expect(p.roofTileMeters).toBeGreaterThan(0);
    }
  });

  it('safely no-ops in headless test environments without a WebGL graphics device', () => {
    const root = new Entity('ground');
    const bldg = new Entity('Areas:building');
    (bldg as any).render = { meshInstances: [{ material: new StandardMaterial() }] };
    root.addChild(bldg);
    expect(applyProceduralBuildingMaterials(root, '/world/battlefields/Vienna.glb', undefined)).toBe(0);
  });
});
