import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Entity, StandardMaterial, Vec3 } from 'playcanvas';
import { Player } from '@/player/player';
import { Bow } from '@/player/weapon/bow';
import { Gun } from '@/player/weapon/gun';
import { Weapon, isHeadshotPoint } from '@/player/weapon/weapon';
import { DEFAULT_WEAPON_STATS, getWeaponSpecialInfo } from '@/player/weapon/weaponLoadout';
import { npc } from '@/world/npc/npc';
import { createBattleHUD, removeBattleHUD, updateBattleHUD } from '@/util/battleHUD';
import { applyNpcBurn, flashCrosshairHit, spawnFloatingCombatText } from '@/util/combatFeedback';
import {
  applyProceduralBuildingMaterials,
  BUILDING_PALETTES,
  getBuildingPaletteForModel,
  isBuildingNodeName,
  resolveBuildingPaletteKey,
} from '@/util/buildingMaterials';
import { playHeadshot, setSfxMuted } from '@/util/soundEffects';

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
    // Just below threshold (0.74 * 2 = 1.48)
    expect(isHeadshotPoint(unit, new Vec3(0, 1.45, -5))).toBe(false);
    // Head / helmet area -> headshot
    expect(isHeadshotPoint(unit, new Vec3(0, 1.55, -5))).toBe(true);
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
    expect(getWeaponSpecialInfo('Gun').label).toBe('Ricochet');
    expect(getWeaponSpecialInfo('Bow').label).toBe('Fire Pierce');
    expect(getWeaponSpecialInfo('Musket').label).toBe('Shrapnel Blast');

    const app = makeFakeApp();
    const player = new Player(app, new Vec3(0, 2, 0));
    createBattleHUD();
    updateBattleHUD(player);
    expect(document.getElementById('hud-weapon-special')?.textContent).toContain('Lifesteal');

    player.equipWeapon(2);
    updateBattleHUD(player);
    expect(document.getElementById('hud-weapon-special')?.textContent).toContain('Ricochet');

    player.equipWeapon(3);
    updateBattleHUD(player);
    expect(document.getElementById('hud-weapon-special')?.textContent).toContain('Fire Pierce');

    player.equipWeapon(4);
    updateBattleHUD(player);
    expect(document.getElementById('hud-weapon-special')?.textContent).toContain('Shrapnel Blast');
  });

  it('Gun ricochets to a nearby foe, deals 2x on headshots, and vents barrel heat on kill/headshot', () => {
    const app = makeFakeApp();
    const player = new Player(app, new Vec3(0, 2, 0));
    player.equipWeapon(2);
    const gun = player.getEquippedWeapon() as Gun;

    const primary = makeNpcWithBounds(1, new Vec3(0, 0, -10), 0, 2, 200);
    const nearby = makeNpcWithBounds(2, new Vec3(5, 0, -10), 0, 2, 200);
    const far = makeNpcWithBounds(3, new Vec3(40, 0, -10), 0, 2, 200);
    app.root.addChild(primary.getEntity());
    app.root.addChild(nearby.getEntity());
    app.root.addChild(far.getEntity());

    // Aimed headshot at y=1.8 -> 50 * 2 = 100 damage, vents headshot heat, ricochets 45% (45 dmg) to nearby.
    player.attack(primary, [primary, nearby, far], new Vec3(0, 1.8, -10));
    expect(primary.getHealth()).toBe(100);
    expect(nearby.getHealth()).toBe(155);
    expect(far.getHealth()).toBe(200);
    // Shot added heatPerShot (15), headshot vented headshotHeatVent (12) -> 3 remaining.
    expect(gun.getHeat()).toBeCloseTo(
      Math.max(0, DEFAULT_WEAPON_STATS.gun.heatPerShot - DEFAULT_WEAPON_STATS.gun.headshotHeatVent),
      1,
    );

    // Wait out cooldown and finish primary with two body shots (or one headshot) -> vents kill heat (25 -> 0).
    vi.advanceTimersByTime(300);
    player.attack(primary, [primary, nearby, far], new Vec3(0, 0.8, -10));
    expect(primary.getHealth()).toBe(50);
    vi.advanceTimersByTime(300);
    player.attack(primary, [primary, nearby, far], new Vec3(0, 0.8, -10));
    expect(primary.isAlive()).toBe(false);
    expect(gun.getHeat()).toBe(0);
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

  it('Musket triggers shrapnel splash damage and knockback to foes within blastRadius', () => {
    const app = makeFakeApp();
    const player = new Player(app, new Vec3(0, 2, 0));
    player.equipWeapon(4);

    const primary = makeNpcWithBounds(1, new Vec3(0, 0, -15), 0, 2, 300);
    const splashed = makeNpcWithBounds(2, new Vec3(4, 0, -15), 0, 2, 300);
    const outside = makeNpcWithBounds(3, new Vec3(20, 0, -15), 0, 2, 300);
    app.root.addChild(primary.getEntity());
    app.root.addChild(splashed.getEntity());
    app.root.addChild(outside.getEntity());

    player.attack(primary, [primary, splashed, outside], new Vec3(0, 1.0, -15));
    expect(primary.getHealth()).toBe(300 - DEFAULT_WEAPON_STATS.musket.damage);
    const expectedSplash = Math.round(
      DEFAULT_WEAPON_STATS.musket.damage * DEFAULT_WEAPON_STATS.musket.blastDamageMultiplier,
    );
    expect(splashed.getHealth()).toBe(300 - expectedSplash);
    expect(splashed.getEntity().getPosition().x).toBeGreaterThan(4);
    expect(outside.getHealth()).toBe(300);
  });

  it('Bow fully charged Fire Pierce arrow pierces multiple foes and applies burn DoT', () => {
    const app = makeFakeApp();
    const foeA = makeNpcWithBounds(1, new Vec3(0, 0, -3), 0, 2, 300);
    const foeB = makeNpcWithBounds(2, new Vec3(0, 0, -7), 0, 2, 300);
    const foeC = makeNpcWithBounds(3, new Vec3(0, 0, -11), 0, 2, 300);
    const foeD = makeNpcWithBounds(4, new Vec3(0, 0, -15), 0, 2, 300);
    for (const f of [foeA, foeB, foeC, foeD]) app.root.addChild(f.getEntity());

    const hitIndices: number[] = [];
    const bow = new Bow(55, 200, 20, 250, {
      maxChargeMs: 650,
      minChargeMultiplier: 0.4,
      maxChargeMultiplier: 1.9,
      gravity: 0,
    });
    expect(bow.startDraw(1000)).toBe(true);
    expect(bow.releaseDraw(
      app,
      () => ({ origin: new Vec3(0, 0.8, 0), direction: new Vec3(0, 0, -1) }),
      [foeA, foeB, foeC, foeD],
      null,
      2000, // full charge >= 0.85
      {
        fireChargeThreshold: 0.85,
        maxPierceTargets: 2,
        pierceDamageMultiplier: 0.8,
        onHitNpc: (_hit, _dmg, _killed, details) => {
          hitIndices.push(details.hitIndex);
        },
      },
    )).toBe(true);

    vi.advanceTimersByTime(600);
    // Primary + 2 pierced foes hit (3 total); 4th foe untouched.
    expect(hitIndices).toEqual([0, 1, 2]);
    expect(foeA.getHealth()).toBeLessThan(300);
    expect(foeB.getHealth()).toBeLessThan(300);
    expect(foeC.getHealth()).toBeLessThan(300);
    expect(foeD.getHealth()).toBe(300);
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

  it('Sword keeps Lifesteal heal-on-kill and awards 2x headshot on aimed strike', () => {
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

  it('Headshots grant instant reload on Musket/Gun/Sword and instant full charge on Bow', () => {
    const app = makeFakeApp();
    const player = new Player(app, new Vec3(0, 2, 0));

    // Musket: headshot immediately resets the 1.2s reload cooldown.
    player.equipWeapon(4);
    const foeA = makeNpcWithBounds(1, new Vec3(0, 0, -10), 0, 2, 600);
    app.root.addChild(foeA.getEntity());
    player.attack(foeA, [foeA], new Vec3(0, 1.8, -10));
    expect(foeA.getHealth()).toBe(600 - DEFAULT_WEAPON_STATS.musket.damage * 2);
    // Fire again with 0ms elapsed -> succeeds immediately because headshot reset cooldown!
    player.attack(foeA, [foeA], new Vec3(0, 0.8, -10));
    expect(foeA.getHealth()).toBe(600 - DEFAULT_WEAPON_STATS.musket.damage * 3);

    // Body shot does NOT reset cooldown -> immediate third shot is blocked.
    player.attack(foeA, [foeA], new Vec3(0, 0.8, -10));
    expect(foeA.getHealth()).toBe(600 - DEFAULT_WEAPON_STATS.musket.damage * 3);

    // Gun: headshot resets 0.25s cooldown for immediate follow-up shot.
    player.equipWeapon(2);
    const foeB = makeNpcWithBounds(2, new Vec3(0, 0, -10), 0, 2, 300);
    app.root.addChild(foeB.getEntity());
    player.attack(foeB, [foeB], new Vec3(0, 1.8, -10));
    expect(foeB.getHealth()).toBe(200);
    player.attack(foeB, [foeB], new Vec3(0, 0.8, -10));
    expect(foeB.getHealth()).toBe(150);

    // Bow: grantInstantCharge bypasses nock cooldown and gives instant 100% charge on next draw.
    player.equipWeapon(3);
    const bow = player.getEquippedWeapon() as Bow;
    expect(bow.startDraw(1000)).toBe(true);
    expect(bow.releaseDraw(app, () => ({ origin: new Vec3(0, 0.8, 0), direction: new Vec3(0, 0, -1) }), [], null, 1100)).toBe(true);
    // Inside 300ms nock cooldown -> blocked normally.
    expect(bow.startDraw(1150)).toBe(false);
    // Headshot reward clears nock cooldown and charges next draw instantly to 1.0.
    bow.grantInstantCharge();
    expect(player.isBowInstantChargeReady()).toBe(true);
    expect(bow.startDraw(1150)).toBe(true);
    expect(bow.getChargeRatio(1150)).toBe(1);
    expect(bow.releaseDraw(app, () => ({ origin: new Vec3(0, 0.8, 0), direction: new Vec3(0, 0, -1) }), [], null, 1150)).toBe(true);
    // Flag is consumed after firing.
    expect(player.isBowInstantChargeReady()).toBe(false);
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
    expect(resolveBuildingPaletteKey('/world/battlefields/Orleans.glb')).toBe('medieval');
    expect(resolveBuildingPaletteKey('/world/battlefields/Gettysburg.glb')).toBe('colonial');
    expect(resolveBuildingPaletteKey('/world/battlefields/Austerlitz.glb')).toBe('colonial');
    expect(resolveBuildingPaletteKey('/world/battlefields/Stalingrad.glb')).toBe('concrete');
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
