import { describe, expect, it, vi } from 'vitest';
import { Entity } from 'playcanvas';
import { Bow } from '@/player/weapon/bow';
import { createWeaponForSlot } from '@/player/weapon/weaponLoadout';
import {
  evaluateAllWeaponBalance,
  evaluateBosses,
  evaluateEnemyTroops,
  evaluatePlayerWeapons,
  formatWeaponBalanceReport,
  suggestBattleHealthScale,
  suggestDamageForTargetDps,
} from '@/util/weaponBalance';
import { TROOP_WEAPON_STATS } from '@/world/npc/troops/troopWeaponStats';
import { BOSS_WEAPON_STATS } from '@/world/npc/bosses/bossWeaponStats';
import { HuntingRifleDude } from '@/world/npc/troops/huntingRifleDude';
import { Templar } from '@/world/npc/troops/templars';
import { Mamluk } from '@/world/npc/troops/Mamluk';
import { Mongol } from '@/world/npc/troops/mongol';
import { UncleSam } from '@/world/npc/bosses/uncleSam';
import { Stalin } from '@/world/npc/bosses/stalin';
import { GeorgeWashington } from '@/world/npc/bosses/georgeWashington';

describe('Weapon balance framework', () => {
  it('passes all player weapons, enemy troops, bosses, and battle KPIs', () => {
    const audit = evaluateAllWeaponBalance();
    expect(audit.issues, audit.issues.join('\n')).toEqual([]);
    expect(audit.passed).toBe(true);
    expect(audit.failCount).toBe(0);
  });

  it('makes the Musket viable: 1-shots 100 HP troops and beats Sword single-target DPS', () => {
    const weapons = evaluatePlayerWeapons();
    const sword = weapons.find((w) => w.name === 'Sword')!;
    const musket = weapons.find((w) => w.name === 'Musket')!;

    expect(musket.alphaStrike).toBeGreaterThanOrEqual(100);
    expect(musket.shotsToKillTroop).toBe(1);
    expect(musket.range).toBeGreaterThanOrEqual(200);
    expect(musket.sustainedDps).toBeGreaterThan(sword.sustainedDps);
    expect(musket.dominatedBy).toEqual([]);
  });

  it('enforces the Bow nock cooldown so rapid clicks cannot bypass charge pacing', () => {
    vi.useFakeTimers();
    const addCompSpy = vi.spyOn(Entity.prototype, 'addComponent').mockImplementation(function () {
      return undefined as any;
    });
    try {
      const bow = createWeaponForSlot(3) as Bow;
      const fakeApp = { root: new Entity('root'), systems: {} } as any;

      expect(bow.startDraw(1000)).toBe(true);
      expect(bow.releaseDraw(fakeApp, undefined, [], null, 1100)).toBe(true);
      // Immediate re-draw inside 300ms nock cooldown must be rejected.
      expect(bow.startDraw(1200)).toBe(false);
      expect(bow.startDraw(1400)).toBe(true);
      bow.cancelDraw();
      vi.advanceTimersByTime(500);
    } finally {
      addCompSpy.mockRestore();
      vi.useRealTimers();
    }
  });

  it('keeps runtime troop and boss stats synced with centralized config files', () => {
    const rifleman = new HuntingRifleDude(1, new Entity('rifleman')) as any;
    expect(rifleman.rangedDamage).toBe(TROOP_WEAPON_STATS.huntingRifleDude.rangedDamage);
    expect(rifleman.rangedCooldownSeconds).toBe(TROOP_WEAPON_STATS.huntingRifleDude.rangedCooldownSeconds);

    const templar = new Templar(2, new Entity('templar'));
    expect(templar.getAttackDamage()).toBe(TROOP_WEAPON_STATS.templar.swordDamage);

    const mamluk = new Mamluk(3, new Entity('mamluk'));
    expect(mamluk.getAttackDamage()).toBe(TROOP_WEAPON_STATS.mamluk.swordDamage);

    const mongol = new Mongol(4, new Entity('mongol')) as any;
    expect(mongol.rangedAttackDamage).toBe(TROOP_WEAPON_STATS.mongol.rangedAttackDamage);

    const sam = new UncleSam(5, 1000, new Entity('sam')) as any;
    expect(sam.dashDamage).toBe(BOSS_WEAPON_STATS.uncleSam.abilities.dash.damage);
    expect(sam.dashCooldownSeconds).toBe(BOSS_WEAPON_STATS.uncleSam.abilities.dash.cooldownSeconds);

    const stalin = new Stalin(6, 1000, new Entity('stalin')) as any;
    expect(stalin.surgeDamage).toBe(BOSS_WEAPON_STATS.stalin.abilities.surge.damage);

    const gw = new GeorgeWashington(7, 1000, new Entity('gw')) as any;
    expect(gw.cannonDamage).toBe(BOSS_WEAPON_STATS.georgeWashington.abilities.cannon.damage);
  });

  it('computes enemy troop and boss reports cleanly with deterministic tuning helpers', () => {
    const troops = evaluateEnemyTroops();
    const bosses = evaluateBosses();
    expect(troops.length).toBe(Object.keys(TROOP_WEAPON_STATS).length);
    expect(bosses.length).toBe(Object.keys(BOSS_WEAPON_STATS).length);

    expect(suggestDamageForTargetDps(10, 1.5)).toBe(15);
    expect(suggestDamageForTargetDps(116.7, 1.2)).toBe(140);
    expect(suggestBattleHealthScale(20, 10)).toBeCloseTo(0.5, 5);
  });

  it('formats a readable multi-section report', () => {
    const text = formatWeaponBalanceReport(evaluateAllWeaponBalance());
    expect(text).toContain('=== PLAYER WEAPONS ===');
    expect(text).toContain('=== ENEMY TROOPS');
    expect(text).toContain('=== BOSSES');
    expect(text).toContain('=== BATTLE KPIs ===');
    expect(text).toContain('RESULT: PASS');
  });
});
