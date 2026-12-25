import { describe, it, expect, vi } from 'vitest';
import { Entity } from 'playcanvas';
import { RussianSoldier } from '../../../src/world/npc/troops/russianSoldier';
import { ItalianSoldier } from '../../../src/world/npc/troops/italianSoldier';
import { KoreanSoldier } from '../../../src/world/npc/troops/koreanSoldier';
import { FrenchSoldier } from '../../../src/world/npc/troops/frenchSoldier';
import { HuntingRifleDude } from '../../../src/world/npc/troops/huntingRifleDude';
import { Templar } from '../../../src/world/npc/troops/templars';
import { Mamluk } from '../../../src/world/npc/troops/Mamluk';
import { PolishHussar } from '../../../src/world/npc/troops/polishHussar';
import { TROOP_WEAPON_STATS } from '../../../src/world/npc/troops/troopWeaponStats';

// Expose the protected combat profile for assertion.
class ProfileProbe<T extends { getCombatProfile(): unknown }> {
  static profileOf(instance: T): Record<string, number> {
    return (instance as unknown as { getCombatProfile(): Record<string, number> }).getCombatProfile();
  }
}

describe('ranged troops (RangedTroop configs)', () => {
  it('RussianSoldier keeps its original tuning', () => {
    const soldier = new RussianSoldier(1, new Entity('test'));
    expect(soldier.getAttackDamage()).toBe(18);
    expect(ProfileProbe.profileOf(soldier)).toEqual({
      attackDamage: 18,
      attackRange: 2.3,
      attackCooldown: 5,
      detectionRange: Number.MAX_VALUE,
    });
  });

  it('ItalianSoldier keeps its distinct tuning', () => {
    const soldier = new ItalianSoldier(2, new Entity('test'));
    expect(ProfileProbe.profileOf(soldier)).toEqual({
      attackDamage: 16,
      attackRange: 2.3,
      attackCooldown: 4.5,
      detectionRange: 40,
    });
  });

  it('KoreanSoldier keeps balanced melee tuning and unbounded detection', () => {
    const soldier = new KoreanSoldier(3, new Entity('test'));
    expect(ProfileProbe.profileOf(soldier)).toEqual({
      attackDamage: 12,
      attackRange: 2.3,
      attackCooldown: 1.8,
      detectionRange: Number.MAX_VALUE,
    });
  });

  it('FrenchSoldier and HuntingRifleDude use their detection ranges', () => {
    expect(ProfileProbe.profileOf(new FrenchSoldier(4, new Entity('test'))).detectionRange).toBe(200);
    expect(ProfileProbe.profileOf(new HuntingRifleDude(5, new Entity('test'))).detectionRange).toBe(200);
  });

  it('defaults the entity name from config when no model entity is supplied', () => {
    expect(new RussianSoldier(6).getEntity().name).toBe('russian soldier');
    expect(new FrenchSoldier(7).getEntity().name).toBe('french soldier');
  });
});

describe('sword troops (SwordTroop configs)', () => {
  it('Templar keeps its balanced heavy sword stats and profile cooldown', () => {
    const templar = new Templar(1, new Entity('test'));
    expect(templar.getAttackDamage()).toBe(14);
    expect(ProfileProbe.profileOf(templar)).toEqual({
      attackDamage: 14,
      attackRange: 4,
      attackCooldown: 1.2,
      detectionRange: Number.MAX_VALUE,
    });
  });

  it('Mamluk keeps its balanced lighter sword and faster profile cooldown', () => {
    const mamluk = new Mamluk(2, new Entity('test'));
    expect(ProfileProbe.profileOf(mamluk)).toEqual({
      attackDamage: 9,
      attackRange: 4,
      attackCooldown: 1.1,
      detectionRange: Number.MAX_VALUE,
    });
  });
});

describe('PolishHussar charge hit detection', () => {
  it('hits playerEntity once per charge and resets on the next charge', () => {
    const hussarEntity = new Entity('hussar');
    hussarEntity.setPosition(0, 0, 0);
    const hussar = new PolishHussar(1, hussarEntity);
    const playerEntity = new Entity('player');
    playerEntity.setPosition(1, 0, 0);
    const onPlayerAttack = vi.fn();

    // Frame 0 starts the charge (within chargeRange 15).
    hussar.updateCombatAI(0.016, 0, [], undefined, playerEntity, onPlayerAttack);
    // Two consecutive frames inside chargeHitRadius (2.5) must deal damage exactly once.
    hussar.updateCombatAI(0.016, 0.016, [], undefined, playerEntity, onPlayerAttack);
    hussar.updateCombatAI(0.016, 0.032, [], undefined, playerEntity, onPlayerAttack);
    expect(onPlayerAttack).toHaveBeenCalledTimes(1);
    expect(onPlayerAttack).toHaveBeenCalledWith(hussar, TROOP_WEAPON_STATS.polishHussar.chargeDamage);

    // Finish first charge duration, then wait past cooldown for a second charge.
    hussar.updateCombatAI(0.016, TROOP_WEAPON_STATS.polishHussar.chargeDurationSeconds + 0.1, [], undefined, playerEntity, onPlayerAttack);
    playerEntity.setPosition(hussarEntity.getPosition().x + 1, 0, hussarEntity.getPosition().z);
    const secondChargeStart = TROOP_WEAPON_STATS.polishHussar.chargeCooldownSeconds + 0.1;
    hussar.updateCombatAI(0.016, secondChargeStart, [], undefined, playerEntity, onPlayerAttack);
    hussar.updateCombatAI(0.016, secondChargeStart + 0.016, [], undefined, playerEntity, onPlayerAttack);
    expect(onPlayerAttack).toHaveBeenCalledTimes(2);
  });

  it('does not deal charge damage when playerEntity stays outside chargeHitRadius', () => {
    const hussarEntity = new Entity('hussar');
    hussarEntity.setPosition(0, 0, 0);
    const hussar = new PolishHussar(2, hussarEntity);
    const playerEntity = new Entity('player');
    playerEntity.setPosition(12, 0, 0);
    const onPlayerAttack = vi.fn();

    hussar.updateCombatAI(0.016, 0, [], undefined, playerEntity, onPlayerAttack);
    hussar.updateCombatAI(0.016, 0.016, [], undefined, playerEntity, onPlayerAttack);
    expect(onPlayerAttack).not.toHaveBeenCalled();
  });

  it('does not deal charge or melee damage when player jumps overhead', () => {
    const hussarEntity = new Entity('hussar');
    hussarEntity.setPosition(0, 0, 0);
    const hussar = new PolishHussar(3, hussarEntity);
    const playerEntity = new Entity('player');
    playerEntity.setPosition(1, 6, 0); // eyeY 6 -> feet at 4, clear above ground hussar
    (playerEntity as any).script = { FirstPersonCamera: { playerHeight: 2 } };
    const onPlayerAttack = vi.fn();

    hussar.updateCombatAI(0.016, 0, [], undefined, playerEntity, onPlayerAttack);
    hussar.updateCombatAI(0.016, 0.016, [], undefined, playerEntity, onPlayerAttack);
    expect(onPlayerAttack).not.toHaveBeenCalled();

    // After charge ends and melee cooldown is ready, still must not hit while overhead.
    const afterCharge = TROOP_WEAPON_STATS.polishHussar.chargeDurationSeconds + 0.2;
    hussar.updateCombatAI(0.016, afterCharge, [], undefined, playerEntity, onPlayerAttack);
    expect(onPlayerAttack).not.toHaveBeenCalled();
  });
});

describe('RangedTroop melee windup vertical check', () => {
  it('whiffs delayed melee hit if player jumps overhead during windup', () => {
    vi.useFakeTimers();
    try {
      const soldierEntity = new Entity('soldier');
      soldierEntity.setPosition(0, 0, 0);
      const soldier = new RussianSoldier(10, soldierEntity);
      const playerEntity = new Entity('player');
      playerEntity.setPosition(1, 2, 0); // feet at 0
      (playerEntity as any).script = { FirstPersonCamera: { playerHeight: 2 } };
      const onPlayerAttack = vi.fn();

      soldier.updateCombatAI(0.016, 0, [], undefined, playerEntity, onPlayerAttack);
      // Player jumps straight up before the 0.5s melee timeout fires.
      playerEntity.setPosition(0.5, 7, 0); // feet at 5
      vi.advanceTimersByTime(600);
      expect(onPlayerAttack).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
